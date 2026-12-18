export type ProfileCompletenessInput = {
  displayName?: unknown;
  countryCode?: unknown;
  nationalityCode?: unknown;
  city?: unknown;
  educationLevel?: unknown;
  institution?: unknown;
  graduationYear?: unknown;
  gpa?: unknown;
  gpaScale?: unknown;
  degreeLevel?: unknown;
  subject?: unknown;
  preferredCountries?: unknown;
  entryYear?: unknown;
  annualBudget?: unknown;
  budgetCurrency?: unknown;
  fundingNeeded?: unknown;
  englishTest?: unknown;
  englishScore?: unknown;
  researchInterests?: unknown;
  careerObjectives?: unknown;
};

type CompletionItem = { key: string; label: string; complete: boolean; nextStep: string };

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

function hasNumber(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  return Number.isFinite(Number(value));
}

function countryCount(value: unknown): number {
  let countries = value;
  if (typeof countries === 'string') {
    try { countries = JSON.parse(countries); } catch { return 0; }
  }
  if (!Array.isArray(countries)) return 0;
  return new Set(countries.filter((item): item is string => typeof item === 'string' && /^[A-Za-z]{2}$/.test(item.trim())).map(item => item.trim().toUpperCase())).size;
}

/**
 * Measures whether optional profile context is present. This is a planning aid,
 * not an admission, scholarship, or eligibility score.
 */
export function evaluateProfileCompleteness(input: ProfileCompletenessInput) {
  const hasBudget = hasNumber(input.annualBudget) && hasText(input.budgetCurrency);
  const items: CompletionItem[] = [
    { key: 'name', label: 'Name', complete: hasText(input.displayName), nextStep: 'Add the name you use in your applications.' },
    { key: 'location', label: 'Current location', complete: hasText(input.countryCode) || hasText(input.city), nextStep: 'Add your country of residence or city.' },
    { key: 'nationality', label: 'Nationality', complete: hasText(input.nationalityCode), nextStep: 'Add your nationality if you want it considered in planning.' },
    { key: 'academic-background', label: 'Academic background', complete: hasText(input.educationLevel) && (hasText(input.institution) || hasNumber(input.graduationYear)), nextStep: 'Add your recent education level and either institution or graduation year.' },
    { key: 'academic-results', label: 'Academic results', complete: hasNumber(input.gpa) && hasNumber(input.gpaScale), nextStep: 'Add your result and grading scale if you want to compare published requirements.' },
    { key: 'study-direction', label: 'Study direction', complete: hasText(input.degreeLevel) && hasText(input.subject), nextStep: 'Choose a degree level and subject in Pathfinder.' },
    { key: 'destinations', label: 'Destination preferences', complete: countryCount(input.preferredCountries) > 0, nextStep: 'Choose one or more destination countries in Pathfinder.' },
    { key: 'intake', label: 'Intake year', complete: hasNumber(input.entryYear), nextStep: 'Set a target intake year in Pathfinder.' },
    { key: 'funding', label: 'Funding plan', complete: input.fundingNeeded === true || hasBudget, nextStep: 'Mark whether funding is important or add a budget in Pathfinder.' },
    { key: 'english', label: 'English-language result', complete: hasText(input.englishTest) && hasText(input.englishScore), nextStep: 'Add a test and score if you have one.' },
    { key: 'research-interests', label: 'Research interests', complete: hasText(input.researchInterests), nextStep: 'Add research interests that may guide your exploration.' },
    { key: 'career-objectives', label: 'Career objectives', complete: hasText(input.careerObjectives), nextStep: 'Describe the kind of work or impact you are aiming for.' },
  ];
  const completed = items.filter(item => item.complete).length;
  return {
    completed,
    total: items.length,
    percentage: Math.round((completed / items.length) * 100),
    items,
    policy: 'Optional planning context only. This percentage is not an admission, scholarship, visa, or eligibility assessment.',
  };
}
