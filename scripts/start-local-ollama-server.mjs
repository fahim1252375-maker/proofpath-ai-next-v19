import { spawn } from 'node:child_process';

const env = {
  ...process.env,
  HOST: '127.0.0.1',
  AI_PROVIDER: 'ollama',
  AI_MODEL: (process.env.AI_MODEL ?? '').trim() || 'qwen3.5:4b',
  AI_REQUEST_TIMEOUT_MS: process.env.AI_REQUEST_TIMEOUT_MS ?? '120000',
};

process.stdout.write(`Starting the ProofPath API on 127.0.0.1 with local Ollama model ${env.AI_MODEL}.\n`);
process.stdout.write('This does not start or reconfigure the Ollama daemon. Verify its port 11434 listener is loopback-only before inference.\n');
const child = spawn(process.execPath, ['--import', 'tsx', 'server/src/index.ts'], { env, stdio: 'inherit' });
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    if (stopping) return;
    stopping = true;
    child.kill(signal);
  });
}
child.once('error', error => {
  process.stderr.write(`Could not start the local ProofPath API: ${error.message}\n`);
  process.exitCode = 1;
});
child.once('exit', (code, signal) => {
  if (signal && !stopping) process.stderr.write(`Local ProofPath API exited after ${signal}.\n`);
  process.exitCode = code ?? (signal ? 1 : 0);
});
