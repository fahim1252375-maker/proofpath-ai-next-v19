import assert from 'node:assert/strict';
import { scanWithClamAv } from '../server/src/modules/documents/malware-scan.js';

const env: NodeJS.ProcessEnv = {
  DOCUMENT_MALWARE_SCAN_ENABLED: 'true',
  CLAMAV_HOST: '127.0.0.1',
  CLAMAV_PORT: '13311',
};
const clean = await scanWithClamAv(Buffer.from('ProofPath harmless local malware scanner smoke test.'), env);
assert.deepEqual(clean, { status: 'clean' }, `Expected clean-file result; received ${JSON.stringify(clean)}`);

// EICAR's harmless, standard antivirus test signature, assembled in parts so
// security tools do not mistake the source file itself for a test payload.
const eicar = ['X5O!P%@AP[4\\PZX54(P^)7CC)7}', '$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!', '$H+H*'].join('');
const infected = await scanWithClamAv(Buffer.from(eicar, 'ascii'), env);
assert.equal(infected.status, 'infected', `Expected EICAR detection; received ${JSON.stringify(infected)}`);
assert.match(infected.status === 'infected' ? infected.signature : '', /Eicar/i);

const disabled = await scanWithClamAv(Buffer.from('harmless'), { DOCUMENT_MALWARE_SCAN_ENABLED: 'false' });
assert.deepEqual(disabled, { status: 'not_configured' });
console.log(JSON.stringify({ provider: 'ClamAV local Docker image', binding: 'loopback only', cleanFile: clean.status, EICARTestFile: infected.status, disabledState: disabled.status, externalDelivery: false }, null, 2));
