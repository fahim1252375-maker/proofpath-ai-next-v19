export type DashboardActionInput = {
  profileDetailsAdded: number;
  profileDetailsTotal: number;
  upcomingTask: { title: string; due_at: string | null } | null;
  overdueTask?: { title: string; due_at: string | null } | null;
  savedCount: number;
  applicationCount: number;
};

export type DashboardAction = {
  title: string;
  detail: string;
  label: string;
  href: string;
  reason: 'PROFILE' | 'YOUR PLAN' | 'DISCOVERY' | 'APPLICATIONS';
};

export function getDashboardNextAction(input: DashboardActionInput): DashboardAction {
  if (input.overdueTask) {
    return { title: input.overdueTask.title, detail: input.overdueTask.due_at ? `Overdue since ${new Date(input.overdueTask.due_at).toLocaleDateString()}.` : 'This saved task is overdue.', label: 'Review overdue task', href: '/app/deadlines', reason: 'YOUR PLAN' };
  }
  const missing = Math.max(0, input.profileDetailsTotal - input.profileDetailsAdded);
  if (missing > 0) {
    return {
      title: 'Add the details that shape your search',
      detail: `${missing} profile ${missing === 1 ? 'detail can' : 'details can'} improve your planning context.`,
      label: 'Complete your profile',
      href: '/app/profile',
      reason: 'PROFILE',
    };
  }
  if (input.upcomingTask) {
    return {
      title: input.upcomingTask.title,
      detail: input.upcomingTask.due_at
        ? `Due ${new Date(input.upcomingTask.due_at).toLocaleDateString()}. Your saved task is the next dated action.`
        : 'Continue with the next open task in your plan.',
      label: 'Open Deadline Radar',
      href: '/app/deadlines',
      reason: 'YOUR PLAN',
    };
  }
  if (input.savedCount === 0) {
    return {
      title: 'Start a shortlist around your goals',
      detail: 'Browse reviewed records and save opportunities you want to research further.',
      label: 'Explore opportunities',
      href: '/app/opportunities',
      reason: 'DISCOVERY',
    };
  }
  if (input.applicationCount === 0) {
    return {
      title: 'Turn a shortlist into a plan',
      detail: 'Create an application plan when you are ready to track a real opportunity.',
      label: 'Open applications',
      href: '/app/applications',
      reason: 'APPLICATIONS',
    };
  }
  return {
    title: 'Review your application plans',
    detail: 'Check progress, documents and upcoming actions in your application workspace.',
    label: 'Review applications',
    href: '/app/applications',
    reason: 'APPLICATIONS',
  };
}
