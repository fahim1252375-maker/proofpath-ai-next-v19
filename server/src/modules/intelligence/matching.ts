export type MatchRequirement = { label: string; requirement_type?: string; value_number?: string | number | null; unit?: string | null; verification_status?: string };
export type MatchPreferences = { countryCode?: string | null; degreeLevel?: string | null; subject?: string | null; entryYear?: number | null; annualBudget?: number | null; budgetCurrency?: string | null; studyMode?: string | null; englishTest?: string | null; englishScore?: string | null };
export type MatchRecord = { countryCode?: string | null; degreeLevel?: string | null; subject?: string | null; entryYear?: number | null; tuitionAmount?: string | number | null; tuitionCurrency?: string | null; studyMode?: string | null; verificationStatus?: string | null; requirements?: MatchRequirement[]; sourceFreshness?: string | null };
export type MatchResult = { score: number; eligibilityStatus: 'eligible' | 'conditionally_eligible' | 'unknown' | 'not_eligible'; breakdown: Record<string, { status: 'matched' | 'mismatch' | 'unknown' | 'not_requested'; points: number; weight: number; reason: string }>; matchingReasons: string[]; missingRequirements: string[]; conflictingEvidence: string[]; requiredNextActions: string[]; requirementChecks: Array<{ label: string; status: 'matches' | 'potential_gap' | 'unknown'; reason: string }> };

const norm = (value: unknown) => String(value ?? '').trim().toLowerCase();

export function evaluateMatch(record: MatchRecord, prefs: MatchPreferences): MatchResult {
  const breakdown: MatchResult['breakdown'] = {};
  const reasons: string[] = [];
  const missing: string[] = [];
  const conflicts: string[] = [];
  const actions: string[] = [];
  let earned = 0;
  let possible = 0;
  const factor = (key: string, weight: number, requested: boolean, status: 'matched' | 'mismatch' | 'unknown' | 'not_requested', reason: string) => {
    breakdown[key] = { status, points: status === 'matched' ? weight : 0, weight, reason };
    if (requested) { possible += weight; if (status === 'matched') earned += weight; }
  };
  const country = norm(prefs.countryCode);
  if (country) { const status = norm(record.countryCode) === country ? 'matched' : record.countryCode ? 'mismatch' : 'unknown'; factor('country', 20, true, status, status === 'matched' ? `Destination matches ${prefs.countryCode!.toUpperCase()}.` : status === 'mismatch' ? `Destination is ${String(record.countryCode).toUpperCase()}, not ${prefs.countryCode!.toUpperCase()}.` : 'Destination is not stated.'); if (status === 'matched') reasons.push(`Destination matches ${prefs.countryCode!.toUpperCase()}.`); if (status === 'mismatch') conflicts.push('Destination preference conflicts with the published country.'); }
  else factor('country', 20, false, 'not_requested', 'No destination preference supplied.');
  const degree = norm(prefs.degreeLevel);
  if (degree) { const status = norm(record.degreeLevel) === degree ? 'matched' : record.degreeLevel ? 'mismatch' : 'unknown'; factor('degree', 20, true, status, status === 'matched' ? 'Degree level matches the preference.' : status === 'mismatch' ? 'Degree level differs from the preference.' : 'Degree level is not stated.'); if (status === 'matched') reasons.push('Degree level matches your preference.'); if (status === 'mismatch') conflicts.push('Degree level does not match the requested level.'); }
  else factor('degree', 20, false, 'not_requested', 'No degree preference supplied.');
  const subject = norm(prefs.subject);
  if (subject) { const status = norm(record.subject).includes(subject) || subject.includes(norm(record.subject)) ? 'matched' : record.subject ? 'mismatch' : 'unknown'; factor('subject', 20, true, status, status === 'matched' ? 'Subject text is compatible with the preference.' : status === 'mismatch' ? 'Published subject does not match the preference.' : 'Subject is not stated.'); if (status === 'matched') reasons.push('Subject is compatible with your direction.'); if (status === 'mismatch') conflicts.push('Published subject does not match the requested subject.'); }
  else factor('subject', 20, false, 'not_requested', 'No subject preference supplied.');
  if (prefs.entryYear) { const status = record.entryYear === prefs.entryYear ? 'matched' : record.entryYear == null ? 'unknown' : 'mismatch'; factor('entryYear', 10, true, status, status === 'matched' ? 'Entry year matches.' : status === 'mismatch' ? 'Entry year differs.' : 'Entry year is not stated.'); if (status === 'matched') reasons.push(`Entry year ${prefs.entryYear} is listed.`); if (status === 'mismatch') conflicts.push('Entry year differs from the requested year.'); }
  else factor('entryYear', 10, false, 'not_requested', 'No entry year supplied.');
  if (prefs.annualBudget != null) { const amount = Number(record.tuitionAmount); const currencyMatches = norm(record.tuitionCurrency) === norm(prefs.budgetCurrency); const status = !Number.isFinite(amount) || !currencyMatches ? 'unknown' : amount <= prefs.annualBudget ? 'matched' : 'mismatch'; factor('budget', 15, true, status, status === 'matched' ? 'Published tuition is within the supplied budget and currency.' : status === 'mismatch' ? 'Published tuition exceeds the supplied budget.' : 'Tuition or currency cannot be compared safely.'); if (status === 'matched') reasons.push('Published tuition is within your budget.'); if (status === 'mismatch') conflicts.push('Published tuition exceeds the supplied budget.'); if (status === 'unknown') missing.push('Comparable tuition and currency.'); }
  else factor('budget', 15, false, 'not_requested', 'No budget supplied.');
  if (prefs.studyMode && prefs.studyMode !== 'any') { const status = norm(record.studyMode) === norm(prefs.studyMode) ? 'matched' : record.studyMode ? 'mismatch' : 'unknown'; factor('studyMode', 5, true, status, status === 'matched' ? 'Study mode matches.' : status === 'mismatch' ? 'Study mode differs.' : 'Study mode is not stated.'); if (status === 'mismatch') conflicts.push('Study mode differs from the requested mode.'); }
  else factor('studyMode', 5, false, 'not_requested', 'No study-mode preference supplied.');
  const verification = norm(record.verificationStatus);
  factor('verification', 10, true, verification === 'officially_verified' ? 'matched' : verification ? 'unknown' : 'unknown', verification === 'officially_verified' ? 'Record has official verification.' : 'Verification state is not sufficient for a firm eligibility conclusion.');
  if (verification === 'officially_verified') reasons.push('Record is officially verified.'); else { missing.push('Current official verification'); actions.push('Open the cited official source and confirm current requirements.'); }
  const requirementChecks = (record.requirements ?? []).map(requirement => {
    const label = requirement.label;
    if (requirement.verification_status !== 'officially_verified' || requirement.requirement_type === 'unknown') { missing.push(label); return { label, status: 'unknown' as const, reason: 'Requirement evidence is not currently official and current.' }; }
    const value = Number(requirement.value_number);
    if (Number.isFinite(value) && /ielts|toefl|pte|det|duolingo/.test(norm(label))) {
      const test = norm(label).includes('ielts') ? 'ielts' : norm(label).includes('toefl') ? 'toefl' : norm(label).includes('pte') ? 'pte' : 'det';
      const score = Number(prefs.englishScore);
      if (!prefs.englishTest || norm(prefs.englishTest) !== test || !Number.isFinite(score)) { missing.push(`${label} (provide matching test and score)`); return { label, status: 'unknown' as const, reason: 'Add the same English test and score to compare this threshold.' }; }
      const meets = score >= value;
      if (!meets) conflicts.push(`${label} threshold is above the saved score.`);
      return { label, status: meets ? 'matches' as const : 'potential_gap' as const, reason: meets ? 'Saved score meets the listed threshold.' : 'Saved score is below the listed threshold.' };
    }
    missing.push(label);
    return { label, status: 'unknown' as const, reason: 'This requirement needs a manual comparison.' };
  });
  if (requirementChecks.some(check => check.status === 'unknown')) actions.push('Resolve unknown requirements before treating this as a fit.');
  const score = possible > 0 ? Math.round((earned / possible) * 100) : 0;
  const hasUnknown = missing.length > 0 || Object.values(breakdown).some(item => item.status === 'unknown');
  const eligibilityStatus = conflicts.length ? 'not_eligible' : hasUnknown ? (reasons.length ? 'conditionally_eligible' : 'unknown') : 'eligible';
  return { score, eligibilityStatus, breakdown, matchingReasons: reasons, missingRequirements: [...new Set(missing)], conflictingEvidence: [...new Set(conflicts)], requiredNextActions: [...new Set(actions)], requirementChecks };
}
