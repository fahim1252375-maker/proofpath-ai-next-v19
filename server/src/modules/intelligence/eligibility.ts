export type EligibilityResult = 'eligible' | 'conditional' | 'not_eligible' | 'unknown' | 'review_required';
export type QualificationType = 'hsc' | 'diploma' | 'a_level' | 'ib' | 'bachelors' | 'masters' | 'other' | 'unknown';

export type StudentEligibilityProfile = {
  nationalityCode?: string | null;
  residenceCountryCode?: string | null;
  qualificationType?: QualificationType | null;
  qualificationName?: string | null;
  gradeValue?: number | null;
  gradeScale?: number | null;
  subjects?: string[];
  englishTest?: string | null;
  englishScore?: number | null;
  age?: number | null;
  degreeLevel?: string | null;
};

export type EligibilityRule = {
  ruleType: 'citizenship' | 'residency' | 'degree_level' | 'age' | 'qualification' | 'minimum_grade' | 'subject' | 'language' | 'work_experience' | 'financial_need' | 'nomination' | 'other' | 'unknown';
  operator: 'equals' | 'one_of' | 'none_of' | 'at_least' | 'at_most' | 'between' | 'contains' | 'required' | 'not_required' | 'unknown';
  valueState: 'known' | 'unknown' | 'unannounced' | 'not_applicable';
  value?: unknown;
  label?: string;
  sourceId?: string | null;
  sourceSha256?: string | null;
  checkedAt?: string | null;
  verificationStatus?: string | null;
};

export type EligibilityCheck = {
  ruleType: EligibilityRule['ruleType'];
  status: 'pass' | 'fail' | 'unknown' | 'review_required';
  explanation: string;
  sourceId: string | null;
  sourceSha256: string | null;
  checkedAt: string | null;
};

export type EligibilityAssessment = {
  result: EligibilityResult;
  checks: EligibilityCheck[];
  missingEvidence: string[];
  nextActions: string[];
  policy: string;
};

const normal = (value: unknown) => String(value ?? '').trim().toLowerCase();
const list = (value: unknown): string[] => Array.isArray(value) ? value.map(normal).filter(Boolean) : typeof value === 'string' ? value.split(',').map(normal).filter(Boolean) : [];

function checkRule(rule: EligibilityRule, profile: StudentEligibilityProfile): EligibilityCheck {
  const base = { ruleType: rule.ruleType, sourceId: rule.sourceId ?? null, sourceSha256: rule.sourceSha256 ?? null, checkedAt: rule.checkedAt ?? null };
  if (rule.valueState !== 'known') return { ...base, status: 'unknown', explanation: `${rule.label ?? rule.ruleType} is not currently published as a known value.` };
  if (rule.verificationStatus && rule.verificationStatus !== 'officially_verified') return { ...base, status: 'review_required', explanation: `${rule.label ?? rule.ruleType} requires human review because its source is ${rule.verificationStatus}.` };

  const value = rule.value;
  if (rule.ruleType === 'citizenship') {
    const allowed = list(value);
    const nationality = normal(profile.nationalityCode);
    if (!nationality) return { ...base, status: 'unknown', explanation: 'Nationality is missing from the student profile.' };
    const pass = rule.operator === 'none_of' ? !allowed.includes(nationality) : allowed.includes(nationality);
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'The student nationality matches the sourced nationality rule.' : 'The student nationality does not match the sourced nationality rule.' };
  }
  if (rule.ruleType === 'residency') {
    const allowed = list(value);
    const residence = normal(profile.residenceCountryCode);
    if (!residence) return { ...base, status: 'unknown', explanation: 'Country of residence is missing from the student profile.' };
    const pass = rule.operator === 'none_of' ? !allowed.includes(residence) : allowed.includes(residence);
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'Residence matches the sourced residency rule.' : 'Residence does not match the sourced residency rule.' };
  }
  if (rule.ruleType === 'qualification') {
    const expected = list(value);
    const actual = normal(profile.qualificationType ?? profile.qualificationName);
    if (!actual) return { ...base, status: 'unknown', explanation: 'The student qualification route is missing.' };
    const pass = expected.some(item => item === actual || actual.includes(item) || item.includes(actual));
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'The qualification route matches the sourced rule; institution-specific equivalence still applies.' : 'The qualification route does not match the sourced rule.' };
  }
  if (rule.ruleType === 'degree_level') {
    const expected = list(value); const actual = normal(profile.degreeLevel);
    if (!actual) return { ...base, status: 'unknown', explanation: 'Intended study level is missing.' };
    const pass = expected.includes(actual);
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'The intended study level matches the sourced rule.' : 'The intended study level does not match the sourced rule.' };
  }
  if (rule.ruleType === 'minimum_grade') {
    const threshold = Number(value); const grade = Number(profile.gradeValue); const scale = Number(profile.gradeScale);
    if (!Number.isFinite(threshold) || !Number.isFinite(grade) || !Number.isFinite(scale)) return { ...base, status: 'unknown', explanation: 'Grade evidence or the institution grade scale is missing; no conversion was inferred.' };
    const pass = rule.operator === 'at_most' ? grade <= threshold : grade >= threshold;
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'The recorded grade meets the sourced threshold on the supplied scale.' : 'The recorded grade does not meet the sourced threshold on the supplied scale.' };
  }
  if (rule.ruleType === 'subject') {
    const expected = list(value); const subjects = (profile.subjects ?? []).map(normal);
    if (!subjects.length) return { ...base, status: 'unknown', explanation: 'Academic subject evidence is missing.' };
    const pass = expected.every(item => subjects.some(subject => subject.includes(item) || item.includes(subject)));
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'Required subjects are present in the student profile.' : 'One or more required subjects are not present in the student profile.' };
  }
  if (rule.ruleType === 'language') {
    const expected = value && typeof value === 'object' ? value as { test?: string; minimum?: number } : {};
    if (!profile.englishTest || profile.englishScore == null) return { ...base, status: 'unknown', explanation: 'English-language evidence is missing.' };
    const testPass = !expected.test || normal(expected.test) === normal(profile.englishTest);
    const scorePass = expected.minimum == null || profile.englishScore >= Number(expected.minimum);
    return { ...base, status: testPass && scorePass ? 'pass' : 'fail', explanation: testPass && scorePass ? 'English-language evidence meets the sourced rule.' : 'English-language evidence does not meet the sourced rule.' };
  }
  if (rule.ruleType === 'age') {
    const bounds = value && typeof value === 'object' ? value as { minimum?: number; maximum?: number } : {};
    if (profile.age == null) return { ...base, status: 'unknown', explanation: 'Age evidence is missing.' };
    const pass = (bounds.minimum == null || profile.age >= bounds.minimum) && (bounds.maximum == null || profile.age <= bounds.maximum);
    return { ...base, status: pass ? 'pass' : 'fail', explanation: pass ? 'Age is within the sourced range.' : 'Age is outside the sourced range.' };
  }
  return { ...base, status: 'unknown', explanation: `${rule.label ?? rule.ruleType} is not implemented as a positive inference rule; human review is required.` };
}
export function evaluateEligibility(profile: StudentEligibilityProfile, rules: EligibilityRule[]): EligibilityAssessment {
  const checks = rules.map(rule => checkRule(rule, profile));
  const missingEvidence = checks.filter(check => check.status === 'unknown').map(check => check.explanation);
  const reviewRequired = checks.filter(check => check.status === 'review_required');
  const failed = checks.filter(check => check.status === 'fail');
  const result: EligibilityResult = failed.length ? 'not_eligible' : reviewRequired.length ? 'review_required' : !checks.length ? 'unknown' : missingEvidence.length ? 'conditional' : 'eligible';
  const nextActions = [...missingEvidence.slice(0, 3)];
  if (reviewRequired.length) nextActions.push('Request a named human review against the cited official source.');
  if (!checks.length) nextActions.push('Review the official requirements; no structured evidence-backed rules are available yet.');
  if (result === 'not_eligible') nextActions.push('Do not infer an exception; check whether the institution documents an alternate route.');
  return { result, checks, missingEvidence, nextActions, policy: 'This is an evidence-backed screening result, not an admission, scholarship or visa decision. Unknown is preferred to unsupported positive eligibility.' };
}
