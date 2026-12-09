import { useAuth } from '../auth';
import { Eyebrow, StatePanel } from './ui';
import { AdminPage } from './Workspace';

/** Keeps the existing administrator feature intact while giving denied sessions a useful, named page. */
export function AdminAccessPage() {
  const { user } = useAuth();
  if (user?.role !== 'admin') {
    return <div className="page-content"><div className="page-heading"><div><Eyebrow>ADMINISTRATION</Eyebrow><h1>Administration</h1><p>Review tools are reserved for authorized administrator accounts.</p></div></div><StatePanel tone="error" title="Administrator access required" text="This area is limited to local administrator accounts." /></div>;
  }
  return <AdminPage />;
}
