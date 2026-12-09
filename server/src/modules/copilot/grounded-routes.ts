import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { AiProviderError, createAiProvider, getAiProviderStatus, type AiInputMessage, type AiUsage, type AiResponseFormat } from './provider.js';
import { groundedDeveloperInstruction, retrieveGroundedContext } from './grounding.js';

const router = Router();
router.use(requireAuth);
const limit = rateLimit({ windowMs: 60_000, limit: Math.max(1, Math.min(60, Number(process.env.COPILOT_REQUESTS_PER_MINUTE) || 10)), standardHeaders: true, legacyHeaders: false, keyGenerator: req => req.user?.id ?? ipKeyGenerator(req.ip ?? 'unknown') });
const structuredResponseFormat: AiResponseFormat = { name: 'grounded_answer', schema: { type: 'object', properties: { answer: { type: 'string' }, confidence: { type: 'string', enum: ['high', 'medium', 'low', 'unknown'] } }, required: ['answer', 'confidence'], additionalProperties: false }, strict: true };

function emit(res: any, event: string, data: unknown) {
  if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function recordUsage(userId: string, conversationId: string, usage: AiUsage | null, status: 'completed' | 'cancelled' | 'error', errorCode: string | null) {
  const model = getAiProviderStatus().model ?? process.env.AI_MODEL ?? 'unconfigured';
  const inputRate = Number(process.env.AI_INPUT_COST_PER_1K_USD) || 0;
  const outputRate = Number(process.env.AI_OUTPUT_COST_PER_1K_USD) || 0;
  const estimated = usage && (usage.inputTokens !== null || usage.outputTokens !== null) ? (Number(usage.inputTokens ?? 0) / 1000) * inputRate + (Number(usage.outputTokens ?? 0) / 1000) * outputRate : null;
  await query`INSERT INTO ai_usage_events(user_id,conversation_id,provider,model,input_tokens,output_tokens,total_tokens,estimated_cost_usd,status,error_code) VALUES(${userId},${conversationId},'openai',${model},${usage?.inputTokens ?? null},${usage?.outputTokens ?? null},${usage?.totalTokens ?? null},${estimated},${status},${errorCode})`;
}

router.post('/conversations/:id/messages/stream', requireCsrf, limit, asyncRoute(async (req, res) => {
  const conversationId = requireUuid(req.params.id);
  const parsed = z.object({ content: z.string().trim().min(1).max(8000) }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a message of up to 8,000 characters.');
  const owned = await query`SELECT id FROM conversations WHERE id=${conversationId} AND user_id=${req.user!.id}`;
  if (!owned.length) throw notFound('Conversation not found');
  const provider = createAiProvider();
  if (!provider) throw Object.assign(new Error('Live Copilot is not configured. Guided mode remains available.'), { status: 503, code: 'AI_NOT_CONFIGURED' });

  const grounded = await retrieveGroundedContext(parsed.data.content);
  const recent = await query<{ role: 'user' | 'assistant'; content: string }>`SELECT role,content FROM messages WHERE conversation_id=${conversationId} AND user_id=${req.user!.id} ORDER BY created_at DESC LIMIT 12`;
  const input: AiInputMessage[] = [{ role: 'developer', content: groundedDeveloperInstruction(grounded) }, ...recent.reverse(), { role: 'user', content: parsed.data.content }];
  await query`INSERT INTO messages(conversation_id,user_id,role,content) VALUES(${conversationId},${req.user!.id},'user',${parsed.data.content})`;

  const controller = new AbortController();
  let text = '';
  let usage: AiUsage | null = null;
  let disconnected = false;
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();
  res.once('close', () => { disconnected = true; if (!res.writableEnded) controller.abort(); });
  emit(res, 'response.citations', { citations: grounded.map(record => record.citation) });
  try {
    for await (const event of provider.stream(input, controller.signal)) {
      if (event.type === 'delta') { text += event.delta; emit(res, 'response.delta', { delta: event.delta }); }
      else { usage = event.usage; emit(res, 'response.usage', { usage }); }
    }
    if (!usage) throw new AiProviderError('The AI provider did not complete the response.', 502, 'AI_PROVIDER_INCOMPLETE');
    const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${text},${JSON.stringify(grounded.map(record => record.citation))}::jsonb) RETURNING id,role,content,citations,created_at`;
    await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
    await recordUsage(req.user!.id, conversationId, usage, 'completed', null);
    emit(res, 'response.completed', { message: reply[0], usage }); emit(res, 'done', {}); res.end();
  } catch (error) {
    const providerError = error instanceof AiProviderError ? error : new AiProviderError('Copilot could not complete this request.', 502, 'AI_PROVIDER_ERROR');
    await recordUsage(req.user!.id, conversationId, usage, providerError.code === 'AI_PROVIDER_CANCELLED' ? 'cancelled' : 'error', providerError.code);
    if (!res.headersSent) { res.status(providerError.status).json({ error: { code: providerError.code, message: providerError.message } }); return; }
    if (!disconnected) { emit(res, 'error', { code: providerError.code, message: providerError.message }); emit(res, 'done', {}); res.end(); }
  }
}));

router.post('/conversations/:id/messages/structured', requireCsrf, limit, asyncRoute(async (req, res) => {
  const conversationId = requireUuid(req.params.id);
  const parsed = z.object({ content: z.string().trim().min(1).max(8000) }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a message of up to 8,000 characters.');
  const owned = await query`SELECT id FROM conversations WHERE id=${conversationId} AND user_id=${req.user!.id}`;
  if (!owned.length) throw notFound('Conversation not found');
  const provider = createAiProvider();
  if (!provider) throw Object.assign(new Error('Live Copilot is not configured. Guided mode remains available.'), { status: 503, code: 'AI_NOT_CONFIGURED' });
  const grounded = await retrieveGroundedContext(parsed.data.content);
  const input: AiInputMessage[] = [{ role: 'developer', content: `${groundedDeveloperInstruction(grounded)} Return only the requested JSON object. Never invent citations; citations are attached by the application.` }, { role: 'user', content: parsed.data.content }];
  await query`INSERT INTO messages(conversation_id,user_id,role,content) VALUES(${conversationId},${req.user!.id},'user',${parsed.data.content})`;
  try {
    const result = await provider.complete(input, new AbortController().signal, structuredResponseFormat);
    let decoded: unknown;
    try { decoded = JSON.parse(result.text); } catch { throw new AiProviderError('The AI provider returned invalid structured output.', 502, 'AI_PROVIDER_INVALID_STRUCTURED_OUTPUT'); }
    const answer = z.object({ answer: z.string().trim().min(1).max(12_000), confidence: z.enum(['high', 'medium', 'low', 'unknown']) }).safeParse(decoded);
    if (!answer.success) throw new AiProviderError('The AI provider returned an unsafe structured response.', 502, 'AI_PROVIDER_INVALID_STRUCTURED_OUTPUT');
    const citations = grounded.map(record => record.citation);
    const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${answer.data.answer},${JSON.stringify(citations)}::jsonb) RETURNING id,role,content,citations,created_at`;
    await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
    await recordUsage(req.user!.id, conversationId, result.usage, 'completed', null);
    res.status(201).json({ message: reply[0], confidence: answer.data.confidence, citations, usage: result.usage });
  } catch (error) {
    const providerError = error instanceof AiProviderError ? error : new AiProviderError('Copilot could not complete this request.', 502, 'AI_PROVIDER_ERROR');
    await recordUsage(req.user!.id, conversationId, null, 'error', providerError.code);
    throw providerError;
  }
}));

export default router;
