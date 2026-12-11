import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { asyncRoute } from '../../lib.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { catalogueTools, executeCatalogueTool, isCatalogueToolName } from './catalogue-tools.js';

const router = Router();
router.use(requireAuth);
const CURRENT_PROTOCOL_VERSION = '2026-07-28';
const LEGACY_PROTOCOL_VERSION = '2025-11-25';
const serverInfo = { name: 'proofpath-catalogue', version: '1.0.0' };
const limit = rateLimit({
  windowMs: 60_000,
  limit: Math.max(1, Math.min(60, Number(process.env.MCP_REQUESTS_PER_MINUTE) || 20)),
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: req => req.user?.id ?? ipKeyGenerator(req.ip ?? 'unknown'),
  message: { error: { code: 'MCP_RATE_LIMITED', message: 'Too many catalogue tool requests. Please try again shortly.' } },
});

const rpcSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: z.union([z.string(), z.number()]).optional(),
  method: z.string().min(1).max(100),
  params: z.record(z.string(), z.unknown()).optional(),
}).strict();

function result(id: string | number | undefined, value: Record<string, unknown>, modern = false) {
  const wireResult = modern
    ? { ...value, resultType: 'complete', _meta: { ...(value._meta as Record<string, unknown> | undefined), 'io.modelcontextprotocol/serverInfo': serverInfo } }
    : value;
  return { jsonrpc: '2.0', ...(id === undefined ? {} : { id }), result: wireResult };
}

router.post('/', requireCsrf, limit, asyncRoute(async (req, res) => {
  const parsed = rpcSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'MCP_INVALID_REQUEST', message: 'Invalid JSON-RPC request.' } });
    return;
  }
  const { id, method, params = {} } = parsed.data;
  const metadata = params._meta && typeof params._meta === 'object' ? params._meta as Record<string, unknown> : {};
  const headerVersion = req.get('MCP-Protocol-Version');
  const metadataVersion = metadata['io.modelcontextprotocol/protocolVersion'];
  const modern = headerVersion === CURRENT_PROTOCOL_VERSION || metadataVersion === CURRENT_PROTOCOL_VERSION || method === 'server/discover';
  if (modern && (headerVersion !== CURRENT_PROTOCOL_VERSION || metadataVersion !== CURRENT_PROTOCOL_VERSION || req.get('Mcp-Method') !== method || (method === 'tools/call' && req.get('Mcp-Name') !== params.name))) {
    res.status(400).json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32000, message: 'MCP protocol version and routing headers must match the request metadata.' } });
    return;
  }
  if (headerVersion && headerVersion !== CURRENT_PROTOCOL_VERSION && headerVersion !== LEGACY_PROTOCOL_VERSION) {
    res.status(400).json({ jsonrpc: '2.0', id: id ?? null, error: { code: -32000, message: 'MCP protocol version is not supported.' } });
    return;
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.vary('Cookie');

  if (method === 'notifications/initialized' && id === undefined) {
    res.status(202).end();
    return;
  }
  if (id === undefined) {
    res.status(400).json({ error: { code: 'MCP_REQUEST_ID_REQUIRED', message: 'A JSON-RPC request id is required.' } });
    return;
  }
  if (method === 'initialize' && modern) {
    res.status(200).json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Modern MCP clients do not use the initialize handshake.' } });
    return;
  }
  if (method === 'initialize') {
    res.json(result(id, { protocolVersion: '2025-11-25', capabilities: { tools: {} }, serverInfo: { name: 'proofpath-catalogue', version: '1.0.0' } }));
    return;
  }
  if (method === 'server/discover') {
    res.json(result(id, { supportedVersions: [CURRENT_PROTOCOL_VERSION], capabilities: { tools: {} }, instructions: 'Read-only access to published ProofPath university, programme and scholarship catalogue records with permitted official source references.', ttlMs: 60_000, cacheScope: 'private' }, true));
    return;
  }
  if (method === 'ping' && !modern) {
    res.json(result(id, {}));
    return;
  }
  if (method === 'tools/list') {
    res.json(result(id, { tools: catalogueTools, ttlMs: 60_000, cacheScope: 'private' }, modern));
    return;
  }
  if (method !== 'tools/call') {
    res.status(200).json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not supported.' } });
    return;
  }

  const name = params.name;
  if (!isCatalogueToolName(name)) {
    res.status(200).json({ jsonrpc: '2.0', id, error: { code: -32602, message: 'Unknown read-only catalogue tool.' } });
    return;
  }
  try {
    const structuredContent = await executeCatalogueTool(name, params.arguments ?? {});
    res.json(result(id, { content: [{ type: 'text', text: JSON.stringify(structuredContent) }], structuredContent, isError: false }, modern));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Catalogue tool request failed.';
    const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 500;
    if (status >= 500) {
      res.status(200).json(result(id, { content: [{ type: 'text', text: 'Catalogue data is temporarily unavailable.' }], isError: true }, modern));
      return;
    }
    res.status(200).json(result(id, { content: [{ type: 'text', text: message }], isError: true }, modern));
  }
}));

export default router;
