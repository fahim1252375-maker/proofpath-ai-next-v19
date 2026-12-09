import { mkdir, writeFile } from 'node:fs/promises';

const reportPath = new URL('../artifacts/slice42-live-provider/report.json', import.meta.url).pathname;
await mkdir(new URL('../artifacts/slice42-live-provider/', import.meta.url).pathname, { recursive: true });
const timestamp = new Date().toISOString();
const model = (process.env.AI_MODEL ?? '').trim() || null;
const baseUrl = (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '');
const report = { timestamp, model, provider: 'openai', requestContentsRecorded: false, apiKeyRecorded: false };

if (process.env.RUN_LIVE_OPENAI_TESTS !== 'true') {
  Object.assign(report, { status: 'BLOCKED', reason: 'RUN_LIVE_OPENAI_TESTS=true was not supplied; no paid request was attempted.' });
} else if (!process.env.AI_API_KEY || !model) {
  Object.assign(report, { status: 'BLOCKED', reason: 'RUN_LIVE_OPENAI_TESTS=true requires AI_API_KEY and AI_MODEL; no request was attempted.' });
} else {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${baseUrl}/responses`, { method: 'POST', headers: { authorization: `Bearer ${process.env.AI_API_KEY}`, 'content-type': 'application/json', accept: 'text/event-stream' }, body: JSON.stringify({ model, input: [{ role: 'user', content: 'Reply with the single word: READY.' }], stream: true, max_output_tokens: 8 }), signal: controller.signal });
    const body = response.body;
    if (!response.ok || !body) throw new Error(`Responses API returned HTTP ${response.status}`);
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let delta = false;
    let completed = false;
    let usage = false;
    while (true) {
      const part = await reader.read();
      buffer += decoder.decode(part.value, { stream: !part.done });
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
        if (frame.includes('response.output_text.delta')) delta = true;
        if (frame.includes('response.completed')) completed = true;
        if (frame.includes('usage')) usage = true;
      }
      if (part.done) break;
    }
    Object.assign(report, { status: delta && completed && usage ? 'PASS' : 'FAIL', connectivity: true, streamedDelta: delta, completionEvent: completed, usageMetadata: usage, cancellation: 'not exercised after bounded completion' });
  } catch (error) {
    Object.assign(report, { status: 'FAIL', connectivity: false, error: error instanceof Error ? error.message : String(error) });
  } finally {
    clearTimeout(timer);
  }
}

await writeFile(reportPath, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
if (report.status === 'FAIL') process.exitCode = 1;
