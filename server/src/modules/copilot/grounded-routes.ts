import { Router } from 'express';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { z } from 'zod';
import { asyncRoute, badRequest, notFound, query, requireUuid } from '../../lib.js';
import { requireAuth, requireCsrf } from '../../auth.js';
import { AiProviderError, createAiProvider, getAiProviderStatus, resolveAiMaxOutputTokens, type AiInputMessage, type AiUsage, type AiResponseFormat, type AiToolDefinition } from './provider.js';
import { groundedDeveloperInstruction, hasNamedCatalogueTargetMatch, hasUnsupportedSensitiveClaim, retrieveGroundedContext } from './grounding.js';
import { isStudyPlanningRequest, loadStudentCopilotContext, profileSearchHints } from './student-context.js';
import { releaseCloudflareNeurons, reserveCloudflareNeurons, settleCloudflareNeurons, type AiNeuronReservation } from './neuron-quota.js';
import { catalogueTools, executeCatalogueTool, isCatalogueToolName } from '../mcp/catalogue-tools.js';

const router = Router();
router.use(requireAuth);
const limit = rateLimit({ windowMs: 60_000, limit: Math.max(1, Math.min(60, Number(process.env.COPILOT_REQUESTS_PER_MINUTE) || 10)), standardHeaders: true, legacyHeaders: false, keyGenerator: req => req.user?.id ?? ipKeyGenerator(req.ip ?? 'unknown') });
const structuredResponseFormat: AiResponseFormat = { name: 'grounded_answer', schema: { type: 'object', properties: { answer: { type: 'string' }, confidence: { type: 'string', enum: ['high', 'medium', 'low', 'unknown'] } }, required: ['answer', 'confidence'], additionalProperties: false }, strict: true };

function emit(res: any, event: string, data: unknown) {
  if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

async function recordUsage(userId: string, conversationId: string, usage: AiUsage | null, status: 'completed' | 'cancelled' | 'error', errorCode: string | null) {
  const provider = getAiProviderStatus();
  const model = usage?.model ?? provider.model ?? process.env.AI_MODEL ?? 'unconfigured';
  const inputRate = Number(process.env.AI_INPUT_COST_PER_1K_USD) || 0;
  const outputRate = Number(process.env.AI_OUTPUT_COST_PER_1K_USD) || 0;
  const estimated = provider.provider === 'openai' && usage && (usage.inputTokens !== null || usage.outputTokens !== null) ? (Number(usage.inputTokens ?? 0) / 1000) * inputRate + (Number(usage.outputTokens ?? 0) / 1000) * outputRate : null;
  await query`INSERT INTO ai_usage_events(user_id,conversation_id,provider,model,input_tokens,output_tokens,total_tokens,neurons_used,estimated_cost_usd,status,error_code) VALUES(${userId},${conversationId},${provider.provider},${model},${usage?.inputTokens ?? null},${usage?.outputTokens ?? null},${usage?.totalTokens ?? null},${usage?.neurons ?? null},${estimated},${status},${errorCode})`;
}

const noEvidenceAnswer = 'I could not find a matching published record with official evidence, so I cannot verify that information. I will not guess about fees, deadlines, admission requirements, eligibility, or funding.';
const localModelFallback = 'Local AI is unavailable. No matching verified catalogue evidence was available for this planning request. I cannot recommend a specific institution, programme, scholarship, fee, deadline, requirement, or visa pathway without current official evidence.';
const unsupportedClaimFallback = 'I could not verify those details from the published evidence. Please check the attached official source; I will not guess about amounts, deadlines, requirements, rankings, or probabilities.';

async function recordEvidenceGate(userId: string, conversationId: string) {
  await query`INSERT INTO ai_usage_events(user_id,conversation_id,provider,model,status) VALUES(${userId},${conversationId},'none','published-evidence-gate','completed')`;
}

function canUseLocalFallback(provider: { name: string }, error: unknown) {
  return provider.name === 'ollama' && error instanceof AiProviderError && ['AI_LOCAL_MODEL_UNAVAILABLE','AI_LOCAL_PROVIDER_UNAVAILABLE','AI_PROVIDER_TIMEOUT'].includes(error.code);
}

function recordCitations(records: Awaited<ReturnType<typeof retrieveGroundedContext>>) {
  return records.map(record => record.citation as Record<string, unknown>);
}

function providerDefinitelyDidNotRun(error: unknown): boolean {
  return error instanceof AiProviderError && ['AI_DAILY_QUOTA_EXHAUSTED','AI_PROVIDER_AUTH_FAILED','AI_MODEL_PLAN_REQUIRED','AI_PROVIDER_CAPACITY','AI_PROVIDER_RATE_LIMITED'].includes(error.code);
}

const catalogueFunctionTools: AiToolDefinition[] = catalogueTools.map(tool => ({ type: 'function', function: { name: tool.name, description: tool.description, parameters: tool.inputSchema as Record<string, unknown> } }));

function mergeUsage(current: AiUsage | null, next: AiUsage): AiUsage {
  if (!current) return next;
  const sum = (left: number | null, right: number | null) => left === null && right === null ? null : Number(left ?? 0) + Number(right ?? 0);
  return { inputTokens: sum(current.inputTokens, next.inputTokens), outputTokens: sum(current.outputTokens, next.outputTokens), totalTokens: sum(current.totalTokens, next.totalTokens), neurons: sum(current.neurons, next.neurons), responseId: next.responseId ?? current.responseId };
}

function citationsFromToolResult(result: Record<string, unknown>): Array<Record<string, unknown>> {
  const citations: Array<Record<string, unknown>> = [];
  const walk = (value: unknown, recordType: string) => {
    if (Array.isArray(value)) { for (const item of value) walk(item, recordType); return; }
    if (!value || typeof value !== 'object') return;
    const record = value as Record<string, unknown>;
    if (Array.isArray(record.sourceReferences)) {
      for (const item of record.sourceReferences) {
        if (!item || typeof item !== 'object') continue;
        const source = item as Record<string, unknown>;
        let url = '';
        try { const parsed = new URL(String(source.url ?? '')); if (parsed.protocol === 'https:' && !parsed.username && !parsed.password) url = parsed.toString(); } catch { /* omit unsafe source URLs */ }
        if (url) citations.push({ title: String(source.title ?? record.title ?? 'Official catalogue source'), url, recordId: record.id, recordType, checkedAt: source.checkedAt ?? null, freshnessStatus: source.freshnessStatus ?? 'unknown', retrieval: { method: source.retrievalMethod ?? 'postgresql_full_text', retrievedAt: source.retrievedAt ?? null, relevance: Number(source.relevance ?? 0) } });
      }
    }
    for (const [key, nested] of Object.entries(record)) {
      if (key === 'sourceReferences') continue;
      const type = key === 'universities' || key === 'university' ? 'university' : key === 'programmes' ? 'programme' : key === 'scholarships' ? 'scholarship' : recordType;
      walk(nested, type);
    }
  };
  walk(result, 'catalogue');
  return citations;
}

function compactToolResult(result: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, string[]> = {
    universities: ['id','name','countryCode','city','institutionType','websiteUrl','verificationStatus','sourceReferences'],
    programmes: ['id','title','university','countryCode','degreeLevel','subject','durationMonths','tuitionAmount','tuitionCurrency','tuitionPeriod','teachingLanguage','applicationUrl','entryYear','verificationStatus','sourceReferences'],
    scholarships: ['id','title','provider','countryCode','degreeLevel','subject','summary','fundingCoverage','awardAmount','awardCurrency','durationMonths','deadline','deadlineStatus','applicationUrl','entryYear','verificationStatus','sourceReferences'],
  };
  const compact = (value: unknown, key: string): unknown => {
    if (Array.isArray(value)) return value.slice(0, 5).map(item => compact(item, key));
    if (!value || typeof value !== 'object') return value;
    const row = value as Record<string, unknown>;
    const allowed = fields[key] ?? Object.keys(row).filter(name => name !== 'pagination');
    return Object.fromEntries(allowed.filter(name => Object.hasOwn(row, name)).map(name => [name, compact(row[name], name === 'sourceReferences' ? name : key)]));
  };
  return Object.fromEntries(Object.entries(result).map(([key, value]) => [key, fields[key] ? compact(value, key) : key === 'pagination' || key === 'retrieval' || key === 'comparison' ? value : compact(value, key)]));
}

router.post('/conversations/:id/messages/stream', requireCsrf, limit, asyncRoute(async (req, res) => {
  const conversationId = requireUuid(req.params.id);
  const parsed = z.object({ content: z.string().trim().min(1).max(8000) }).safeParse(req.body);
  if (!parsed.success) throw badRequest('Enter a message of up to 8,000 characters.');
  const owned = await query`SELECT id FROM conversations WHERE id=${conversationId} AND user_id=${req.user!.id}`;
  if (!owned.length) throw notFound('Conversation not found');
  const provider = createAiProvider();
  const studentContext = provider?.name === 'ollama' ? await loadStudentCopilotContext(req.user!.id) : null;
  const retrieved = await retrieveGroundedContext(parsed.data.content, 8, studentContext ? profileSearchHints(studentContext, parsed.data.content) : []);
  const grounded = hasNamedCatalogueTargetMatch(parsed.data.content, retrieved) ? retrieved : [];
  const planningOnly = !grounded.length && provider?.name === 'ollama' && isStudyPlanningRequest(parsed.data.content);
  if (!grounded.length && !planningOnly) {
    await query`INSERT INTO messages(conversation_id,user_id,role,content) VALUES(${conversationId},${req.user!.id},'user',${parsed.data.content})`;
    const answer = noEvidenceAnswer;
    const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${answer},'[]'::jsonb) RETURNING id,role,content,citations,created_at`;
    await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
    await recordEvidenceGate(req.user!.id, conversationId);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    emit(res, 'response.citations', { citations: [] });
    emit(res, 'response.delta', { delta: answer });
    emit(res, 'response.completed', { message: reply[0], usage: null, mode: 'deterministic_no_evidence' });
    emit(res, 'done', {});
    res.end();
    return;
  }
  if (!provider) throw Object.assign(new Error('Live Copilot is not configured. Guided mode remains available.'), { status: 503, code: 'AI_NOT_CONFIGURED' });

  const recent = await query<{ role: 'user' | 'assistant'; content: string }>`SELECT role,content FROM messages WHERE conversation_id=${conversationId} AND user_id=${req.user!.id} ORDER BY created_at DESC LIMIT 12`;
  const input: AiInputMessage[] = [{ role: 'developer', content: groundedDeveloperInstruction(grounded, { studentContext, planningOnly }) }, ...recent.reverse(), { role: 'user', content: parsed.data.content }];
  let neuronReservation: AiNeuronReservation | null = provider.name === 'cloudflare' ? await reserveCloudflareNeurons(input, resolveAiMaxOutputTokens(), getAiProviderStatus().model ?? '', 3) : null;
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
    let turnMessages = input;
    let citations: Array<Record<string, unknown>> = grounded.map(record => record.citation as Record<string, unknown>);
    let finished = false;
    for (let turn = 0; turn < 2 && !finished; turn += 1) {
      let turnText = '';
      let toolCalls: Array<{ id: string; type: 'function'; function: { name: string; arguments: string } }> = [];
      for await (const event of provider.stream(turnMessages, controller.signal, provider.name === 'cloudflare' && turn === 0 ? catalogueFunctionTools : undefined)) {
        if (event.type === 'delta') {
          turnText += event.delta;
        } else {
          usage = mergeUsage(usage, event.usage);
          toolCalls = event.toolCalls ?? [];
        }
      }
      if (!toolCalls.length) {
        text += turnText;
        finished = true;
        break;
      }
      if (provider.name !== 'cloudflare' || turn !== 0 || toolCalls.length > 3) throw new AiProviderError('The AI provider requested an unsupported catalogue tool call.', 502, 'AI_PROVIDER_INVALID_TOOL_CALL');
      turnMessages = [...turnMessages, { role: 'assistant', content: turnText || null, tool_calls: toolCalls }];
      for (const call of toolCalls) {
        if (!isCatalogueToolName(call.function.name)) throw new AiProviderError('The AI provider requested an unknown catalogue tool.', 502, 'AI_PROVIDER_INVALID_TOOL_CALL');
        let args: unknown;
        try { args = JSON.parse(call.function.arguments); } catch { throw new AiProviderError('The AI provider returned invalid catalogue tool arguments.', 502, 'AI_PROVIDER_INVALID_TOOL_CALL'); }
        if (!args || typeof args !== 'object' || Array.isArray(args)) throw new AiProviderError('The AI provider returned invalid catalogue tool arguments.', 502, 'AI_PROVIDER_INVALID_TOOL_CALL');
        const toolArgs = { ...(args as Record<string, unknown>) };
        if (typeof toolArgs.limit === 'number') toolArgs.limit = Math.min(5, Math.max(1, Math.floor(toolArgs.limit)));
        const result = await executeCatalogueTool(call.function.name, toolArgs);
        citations = [...new Map([...citations, ...citationsFromToolResult(result)].filter(citation => typeof citation.url === 'string').map(citation => [citation.url as string, citation])).values()];
        turnMessages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(compactToolResult(result)) });
      }
      emit(res, 'response.citations', { citations });
    }
    if (!finished) throw new AiProviderError('The AI provider exceeded the catalogue tool-call limit.', 502, 'AI_PROVIDER_TOOL_LIMIT');
    if (!usage) throw new AiProviderError('The AI provider did not complete the response.', 502, 'AI_PROVIDER_INCOMPLETE');
    if (neuronReservation) { await settleCloudflareNeurons(neuronReservation, usage.neurons); neuronReservation = null; }
    const rejectedForUnsupportedClaims = hasUnsupportedSensitiveClaim(text, grounded);
    if (rejectedForUnsupportedClaims) {
      await recordUsage(req.user!.id, conversationId, usage, 'error', 'AI_OUTPUT_UNGROUNDED_SENSITIVE_CLAIM');
      text = unsupportedClaimFallback;
    }
    const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${text},${JSON.stringify(citations)}::jsonb) RETURNING id,role,content,citations,created_at`;
    await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
    if (!rejectedForUnsupportedClaims) await recordUsage(req.user!.id, conversationId, usage, 'completed', null);
    emit(res, 'response.delta', { delta: text });
    emit(res, 'response.completed', { message: reply[0], usage }); emit(res, 'done', {}); res.end();
  } catch (error) {
    const providerError = error instanceof AiProviderError ? error : new AiProviderError('Copilot could not complete this request.', 502, 'AI_PROVIDER_ERROR');
    if (neuronReservation && providerDefinitelyDidNotRun(providerError)) { await releaseCloudflareNeurons(neuronReservation); neuronReservation = null; }
    if (canUseLocalFallback(provider, providerError) && !disconnected && !text) {
      await recordUsage(req.user!.id, conversationId, usage, 'error', providerError.code);
      const citations = recordCitations(grounded);
      const fallback = grounded.length ? 'Local AI is unavailable. Matching verified catalogue records and their official sources are attached; use those sources to confirm details.' : localModelFallback;
      const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${fallback},${JSON.stringify(citations)}::jsonb) RETURNING id,role,content,citations,created_at`;
      await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
      emit(res, 'response.fallback', { mode: 'deterministic_local_provider_unavailable' });
      emit(res, 'response.delta', { delta: fallback });
      emit(res, 'response.completed', { message: reply[0], usage: null, mode: 'deterministic_fallback' });
      emit(res, 'done', {});
      res.end();
      return;
    }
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
  const retrieved = await retrieveGroundedContext(parsed.data.content);
  const grounded = hasNamedCatalogueTargetMatch(parsed.data.content, retrieved) ? retrieved : [];
  if (!grounded.length) {
    await query`INSERT INTO messages(conversation_id,user_id,role,content) VALUES(${conversationId},${req.user!.id},'user',${parsed.data.content})`;
    const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${noEvidenceAnswer},'[]'::jsonb) RETURNING id,role,content,citations,created_at`;
    await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
    await recordEvidenceGate(req.user!.id, conversationId);
    res.status(201).json({ message: reply[0], confidence: 'unknown', citations: [], usage: null, mode: 'deterministic_no_evidence' });
    return;
  }
  const provider = createAiProvider();
  if (!provider) throw Object.assign(new Error('Live Copilot is not configured. Guided mode remains available.'), { status: 503, code: 'AI_NOT_CONFIGURED' });
  const input: AiInputMessage[] = [{ role: 'developer', content: `${groundedDeveloperInstruction(grounded)} Return only the requested JSON object. Never invent citations; citations are attached by the application.` }, { role: 'user', content: parsed.data.content }];
  let neuronReservation: AiNeuronReservation | null = provider.name === 'cloudflare' ? await reserveCloudflareNeurons(input, resolveAiMaxOutputTokens(), getAiProviderStatus().model ?? '') : null;
  await query`INSERT INTO messages(conversation_id,user_id,role,content) VALUES(${conversationId},${req.user!.id},'user',${parsed.data.content})`;
  let usage: AiUsage | null = null;
  try {
    const result = await provider.complete(input, new AbortController().signal, structuredResponseFormat);
    usage = result.usage;
    if (neuronReservation) { await settleCloudflareNeurons(neuronReservation, result.usage.neurons); neuronReservation = null; }
    let decoded: unknown;
    try { decoded = JSON.parse(result.text); } catch { throw new AiProviderError('The AI provider returned invalid structured output.', 502, 'AI_PROVIDER_INVALID_STRUCTURED_OUTPUT'); }
    const answer = z.object({ answer: z.string().trim().min(1).max(12_000), confidence: z.enum(['high', 'medium', 'low', 'unknown']) }).safeParse(decoded);
    if (!answer.success) throw new AiProviderError('The AI provider returned an unsafe structured response.', 502, 'AI_PROVIDER_INVALID_STRUCTURED_OUTPUT');
    const citations = grounded.map(record => record.citation);
    const rejectedForUnsupportedClaims = hasUnsupportedSensitiveClaim(answer.data.answer, grounded);
    const responseText = rejectedForUnsupportedClaims ? unsupportedClaimFallback : answer.data.answer;
    const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${responseText},${JSON.stringify(citations)}::jsonb) RETURNING id,role,content,citations,created_at`;
    await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
    await recordUsage(req.user!.id, conversationId, result.usage, rejectedForUnsupportedClaims ? 'error' : 'completed', rejectedForUnsupportedClaims ? 'AI_OUTPUT_UNGROUNDED_SENSITIVE_CLAIM' : null);
    const confidence = grounded.length && !rejectedForUnsupportedClaims ? answer.data.confidence : 'unknown';
    res.status(201).json({ message: reply[0], confidence, citations, usage: result.usage, ...(rejectedForUnsupportedClaims ? { mode: 'deterministic_grounding_fallback' } : {}) });
  } catch (error) {
    const providerError = error instanceof AiProviderError ? error : new AiProviderError('Copilot could not complete this request.', 502, 'AI_PROVIDER_ERROR');
    if (neuronReservation && providerDefinitelyDidNotRun(providerError)) { await releaseCloudflareNeurons(neuronReservation); neuronReservation = null; }
    if (canUseLocalFallback(provider, providerError)) {
      await recordUsage(req.user!.id, conversationId, usage, 'error', providerError.code);
      const citations = recordCitations(grounded);
      const reply = await query`INSERT INTO messages(conversation_id,user_id,role,content,citations) VALUES(${conversationId},${req.user!.id},'assistant',${localModelFallback},${JSON.stringify(citations)}::jsonb) RETURNING id,role,content,citations,created_at`;
      await query`UPDATE conversations SET title=CASE WHEN title='New conversation' THEN ${parsed.data.content.slice(0, 64)} ELSE title END,updated_at=now() WHERE id=${conversationId}`;
      res.status(201).json({ message: reply[0], confidence: 'unknown', citations, usage: null, mode: 'deterministic_fallback' });
      return;
    }
    await recordUsage(req.user!.id, conversationId, usage, 'error', providerError.code);
    throw providerError;
  }
}));

export default router;
