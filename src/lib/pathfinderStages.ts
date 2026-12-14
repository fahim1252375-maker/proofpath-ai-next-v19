export type PathfinderStageStatus = 'not_started' | 'in_progress' | 'completed' | 'blocked';

export type PathfinderStageDefinition = {
  key: string;
  number: number;
  title: string;
  objective: string;
  why: string;
  needs: string;
  documents: string;
  route?: string;
  resource?: string;
};

/** Shared by the authenticated Pathfinder and its public, non-personal overview. */
export const pathfinderStageDefinitions: PathfinderStageDefinition[] = [
  { key: 'pathfinder.stage.01', number: 1, title: 'Discover goals & destinations', objective: 'Clarify what you want to study and where you might go.', why: 'A clear question makes later research more focused.', needs: 'A direction, not a final decision.', documents: 'None yet.', route: '/app/profile' },
  { key: 'pathfinder.stage.02', number: 2, title: 'Select education level', objective: 'Choose the education level that frames your search.', why: 'Entry requirements differ significantly by level.', needs: 'Current study status and intended level.', documents: 'Academic history when available.', route: '/app/profile' },
  { key: 'pathfinder.stage.03', number: 3, title: 'Choose subject direction', objective: 'Turn an interest into a researchable subject area.', why: 'Subject language helps compare programmes consistently.', needs: 'A subject or broad field.', documents: 'None required.', route: '/app/profile' },
  { key: 'pathfinder.stage.04', number: 4, title: 'Build academic profile', objective: 'Keep education, results and goals in one private account.', why: 'The same context can support CV and eligibility preparation.', needs: 'Education, institution and graduation details.', documents: 'Transcripts are optional and private.', route: '/app/profile' },
  { key: 'pathfinder.stage.05', number: 5, title: 'Understand requirements', objective: 'Read criteria with source links and unknowns visible.', why: 'A missing requirement should remain a question, not a guess.', needs: 'An official programme source.', documents: 'Requirements checklist.', route: '/app/pathfinder/matcher' },
  { key: 'pathfinder.stage.06', number: 6, title: 'Plan language & standardised tests', objective: 'Record test status and prepare the next test action.', why: 'Test requirements can affect timing and eligibility context.', needs: 'Your test type and score when available.', documents: 'Score report if you choose to store it.', route: '/app/tests' },
  { key: 'pathfinder.stage.07', number: 7, title: 'Discover universities', objective: 'Search published university records when reviewed data exists.', why: 'The institution context matters beyond a programme title.', needs: 'Destination and study direction.', documents: 'None required.', route: '/app/universities' },
  { key: 'pathfinder.stage.08', number: 8, title: 'Compare programmes', objective: 'Place pathways side by side before narrowing your focus.', why: 'Trade-offs are easier to see when the same fields are together.', needs: 'Two or more published records.', documents: 'Comparison notes.', route: '/app/compare' },
  { key: 'pathfinder.stage.09', number: 9, title: 'Explore scholarships & funding', objective: 'Review funding information with evidence attached.', why: 'Funding rules and cycles need their own verification trail.', needs: 'Funding preference and current cycle context.', documents: 'Scholarship checklist.', route: '/app/scholarships' },
  { key: 'pathfinder.stage.10', number: 10, title: 'Estimate total expenses', objective: 'Organize tuition, living and preparation assumptions.', why: 'A plan is stronger when costs are visible before an application.', needs: 'Currency and assumptions you control.', documents: 'Budget notes.', route: '/app/budget' },
  { key: 'pathfinder.stage.11', number: 11, title: 'Build an application timeline', objective: 'Put tasks and deadlines on a timeline you can revisit.', why: 'The next action is easier to protect when the date is visible.', needs: 'Official dates where available.', documents: 'Deadline checklist.', route: '/app/deadlines' },
  { key: 'pathfinder.stage.12', number: 12, title: 'Prepare academic CV', objective: 'Build an editable education-first CV.', why: 'A consistent source record reduces repeated data entry.', needs: 'Education, research and achievements.', documents: 'CV draft.', route: '/app/cv-studio' },
  { key: 'pathfinder.stage.13', number: 13, title: 'Prepare SOP & statements', objective: 'Draft and revise application writing without losing your voice.', why: 'Each application needs context, evidence and careful editing.', needs: 'Prompt, motivation and programme context.', documents: 'SOP or personal statement draft.', route: '/app/writing' },
  { key: 'pathfinder.stage.14', number: 14, title: 'Organize documents & references', objective: 'Keep application files, consent and missing items visible.', why: 'A missing document can block an otherwise ready application.', needs: 'A document checklist.', documents: 'Only upload what you intend to store.', route: '/app/documents' },
  { key: 'pathfinder.stage.15', number: 15, title: 'Submit & track applications', objective: 'Record your own submissions and next actions.', why: 'ProofPath organizes progress; you submit through official portals.', needs: 'Official portal and application dates.', documents: 'Submission record.', route: '/app/applications' },
  { key: 'pathfinder.stage.16', number: 16, title: 'Visa & pre-departure preparation', objective: 'Use official destination resources for steps beyond the workspace.', why: 'Immigration and departure rules belong to authorities, not a product guess.', needs: 'Destination and current official guidance.', documents: 'Authority-specific checklist.', resource: '/resources' },
];
