import offlineSummary from '../../docs/SLICE_6_15_MASTER_SUMMARY.json';
import { buildCompletionSnapshot, type CompletionSummary } from '../../server/src/modules/completion/snapshot';
import { CompletionDashboard } from './ProjectCompletionPage';

export function OfflineCompletionPreview() {
  const snapshot = buildCompletionSnapshot(offlineSummary as CompletionSummary);
  return <CompletionDashboard data={snapshot} offline />;
}
