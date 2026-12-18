import { spawnSync } from 'node:child_process';

const result = spawnSync('lsof', ['-nP', '-iTCP:11434', '-sTCP:LISTEN'], { encoding: 'utf8' });
if (result.error || result.status !== 0) {
  process.stderr.write('Could not verify the Ollama listener with lsof. On macOS, keep Ollama on 127.0.0.1:11434 and retry.\n');
  process.exit(1);
}

const listeners = result.stdout.split(/\r?\n/).filter(line => /\bTCP\s+\S+:11434\s+\(LISTEN\)/.test(line));
const addresses = listeners.map(line => line.match(/\bTCP\s+(\S+):11434\s+\(LISTEN\)/)?.[1]?.replace(/^\[|\]$/g, '')).filter(Boolean);
const safeAddresses = new Set(['127.0.0.1', '::1', 'localhost']);
if (!addresses.length) {
  process.stderr.write('No Ollama listener was found on port 11434. Start the local Ollama service and retry.\n');
  process.exit(1);
}
if (addresses.some(address => !safeAddresses.has(address))) {
  process.stderr.write('Ollama is listening on a non-loopback interface. In the Ollama app, set OLLAMA_HOST=127.0.0.1:11434, quit and reopen Ollama, then retry. No inference request was sent.\n');
  process.exit(1);
}
process.stdout.write('Ollama listener verified on loopback only.\n');
