import { offlineSummary } from '../../server/src/modules/completion/summary';
import { buildCompletionSnapshot, type CompletionSummary } from '../../server/src/modules/completion/snapshot';
import { CompletionDashboard } from './ProjectCompletionPage';

export function OfflineCompletionPreview() {
  const snapshot = buildCompletionSnapshot(offlineSummary as CompletionSummary);
  return <CompletionDashboard data={snapshot} offline />;
}
