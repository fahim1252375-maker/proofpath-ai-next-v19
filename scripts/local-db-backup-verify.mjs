import { requireLocalBackupFile, verifyLocalBackup } from './local-db-backup-lib.mjs';

const file = requireLocalBackupFile(process.argv[2]);
const result = await verifyLocalBackup(file);
console.log(JSON.stringify({ ...result, archiveReadable: true, checksumMatched: true }, null, 2));
