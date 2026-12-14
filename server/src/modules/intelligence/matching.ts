export type MatchRequirement = { label: string; requirement_type?: string; value_number?: string | number | null; unit?: string | null; verification_status?: string; source_freshness?: string | null; source_id?: string | null; source_sha256?: string | null; checked_at?: string | null; source_url?: string | null; source_title?: string | null };
export type MatchPreferences = { countryCode?: string | null; degreeLevel?: string | null; subject?: string | null; entryYear?: number | null; annualBudget?: number | null; budgetCurrency?: string | null; studyMode?: string | null; englishTest?: string | null; englishScore?: string | null };
export type MatchRecord = { countryCode?: string | null; degreeLevel?: string | null; subject?: string | null; entryYear?: number | null; tuitionAmount?: string | number | null; tuitionCurrency?: string | null; studyMode?: string | null; verificationStatus?: string | null; requirements?: MatchRequirement[]; sourceFreshness?: string | null };
export type MatchResult = { score: number | null; eligibilityStatus: 'unknown'; preferenceFit: { matched: number; requested: number; gaps: number; unknown: number }; breakdown: Record<string, { status: 'matched' | 'mismatch' | 'unknown' | 'not_requested'; points: number; weight: number; reason: string }>; matchingReasons: string[]; missingRequirements: string[]; preferenceGaps: string[]; requirementGaps: string[]; requiredNextActions: string[]; requirementChecks: Array<{ label: string; status: 'matches' | 'potential_gap' | 'unknown'; reason: string; sourceId: string | null; sourceFreshness: string | null; sourceSha256: string | null; checkedAt: string | null; sourceUrl: string | null; sourceTitle: string | null }> };

const norm = (value: unknown) => String(value ?? '').trim().toLowerCase();

export function evaluateMatch(record: MatchRecord, prefs: MatchPreferences): MatchResult {
  const breakdown: MatchResult['breakdown'] = {};
  const reasons: string[] = [];
  const missing: string[] = [];
  const preferenceGaps: string[] = [];
  const requirementGaps: string[] = [];
  const actions: string[] = [];
  let earned = 0;
  let possible = 0;
  let matchedPreferences = 0;
  let requestedPreferences = 0;
  let preferenceGapCount = 0;
  let unknownPreferenceCount = 0;
  const factor = (key: string, weight: number, requested: boolean, status: 'matched' | 'mismatch' | 'unknown' | 'not_requested', reason: string) => {
    breakdown[key] = { status, points: status === 'matched' ? weight : 0, weight, reason };
    if (requested) { requestedPreferences += 1; possible += weight; if (status === 'matched') { earned += weight; matchedPreferences += 1; } else if (status === 'mismatch') preferenceGapCount += 1; else unknownPreferenceCount += 1; }
  };
  const country = norm(prefs.countryCode);
  if (country) { const status = norm(record.countryCode) === country ? 'matched' : record.countryCode ? 'mismatch' : 'unknown'; factor('country', 20, true, status, status === 'matched' ? `Destination matches ${prefs.countryCode!.toUpperCase()}.` : status === 'mismatch' ? `Destination is ${String(record.countryCode).toUpperCase()}, not ${prefs.countryCode!.toUpperCase()}.` : 'Destination is not stated.'); if (status === 'matched') reasons.push(`Destination matches ${prefs.countryCode!.toUpperCase()}.`); if (status === 'mismatch') preferenceGaps.push(`Destination preference differs from the published country (${String(record.countryCode).toUpperCase()}).`); }
  else factor('country', 20, false, 'not_requested', 'No destination preference supplied.');
  const degree = norm(prefs.degreeLevel);
  if (degree) { const status = norm(record.degreeLevel) === degree ? 'matched' : record.degreeLevel ? 'mismatch' : 'unknown'; factor('degree', 20, true, status, status === 'matched' ? 'Degree level matches the preference.' : status === 'mismatch' ? 'Degree level differs from the preference.' : 'Degree level is not stated.'); if (status === 'matched') reasons.push('Degree level matches your preference.'); if (status === 'mismatch') preferenceGaps.push(`Degree level differs from the requested level (${record.degreeLevel}).`); }
  else factor('degree', 20, false, 'not_requested', 'No degree preference supplied.');
  const subject = norm(prefs.subject);
  if (subject) { const status = norm(record.subject).includes(subject) || subject.includes(norm(record.subject)) ? 'matched' : record.subject ? 'mismatch' : 'unknown'; factor('subject', 20, true, status, status === 'matched' ? 'Subject text is compatible with the preference.' : status === 'mismatch' ? 'Published subject does not match the preference.' : 'Subject is not stated.'); if (status === 'matched') reasons.push('Subject is compatible with your direction.'); if (status === 'mismatch') preferenceGaps.push(`Published subject differs from the requested subject (${record.subject}).`); }
  else factor('subject', 20, false, 'not_requested', 'No subject preference supplied.');
  if (prefs.entryYear) { const status = record.entryYear === prefs.entryYear ? 'matched' : record.entryYear == null ? 'unknown' : 'mismatch'; factor('entryYear', 10, true, status, status === 'matched' ? 'Entry year matches.' : status === 'mismatch' ? 'Entry year differs.' : 'Entry year is not stated.'); if (status === 'matched') reasons.push(`Entry year ${prefs.entryYear} is listed.`); if (status === 'mismatch') preferenceGaps.push(`Entry year differs from the requested year (${record.entryYear}).`); }
  else factor('entryYear', 10, false, 'not_requested', 'No entry year supplied.');
  if (prefs.annualBudget != null) { const amount = Number(record.tuitionAmount); const currencyMatches = norm(record.tuitionCurrency) === norm(prefs.budgetCurrency); const status = !Number.isFinite(amount) || !currencyMatches ? 'unknown' : amount <= prefs.annualBudget ? 'matched' : 'mismatch'; factor('budget', 15, true, status, status === 'matched' ? 'Published tuition is within the supplied budget and currency.' : status === 'mismatch' ? 'Published tuition exceeds the supplied budget.' : 'Tuition or currency cannot be compared safely.'); if (status === 'matched') reasons.push('Published tuition is within your budget.'); if (status === 'mismatch') preferenceGaps.push('Published tuition exceeds the supplied budget.'); if (status === 'unknown') missing.push('Comparable tuition and currency.'); }
  else factor('budget', 15, false, 'not_requested', 'No budget supplied.');
  if (prefs.studyMode && prefs.studyMode !== 'any') { const status = norm(record.studyMode) === norm(prefs.studyMode) ? 'matched' : record.studyMode ? 'mismatch' : 'unknown'; factor('studyMode', 5, true, status, status === 'matched' ? 'Study mode matches.' : status === 'mismatch' ? 'Study mode differs.' : 'Study mode is not stated.'); if (status === 'mismatch') preferenceGaps.push(`Study mode differs from the requested mode (${record.studyMode}).`); }
  else factor('studyMode', 5, false, 'not_requested', 'No study-mode preference supplied.');
  const verification = norm(record.verificationStatus);
  const sourceFreshness = norm(record.sourceFreshness);
  if (verification !== 'officially_verified' || sourceFreshness !== 'officially_verified') { missing.push('Current official source verification'); actions.push('Open the cited official source and confirm that the published fields are current.'); }
  const requirementChecks = (record.requirements ?? []).map(requirement => {
    const label = requirement.label;
    const source = { sourceId: requirement.source_id ?? null, sourceFreshness: requirement.source_freshness ?? null, sourceSha256: requirement.source_sha256 ?? null, checkedAt: requirement.checked_at ?? null, sourceUrl: requirement.source_url ?? null, sourceTitle: requirement.source_title ?? null };
    if (norm(requirement.verification_status) !== 'officially_verified' || norm(requirement.source_freshness) !== 'officially_verified' || norm(requirement.requirement_type) === 'unknown') { missing.push(label); return { label, ...source, status: 'unknown' as const, reason: 'Requirement evidence is not currently official and current.' }; }
    const value = Number(requirement.value_number);
    if (Number.isFinite(value) && /ielts|toefl|pte|det|duolingo/.test(norm(label))) {
      const test = norm(label).includes('ielts') ? 'ielts' : norm(label).includes('toefl') ? 'toefl' : norm(label).includes('pte') ? 'pte' : 'det';
      const score = Number(prefs.englishScore);
      if (!prefs.englishTest || norm(prefs.englishTest) !== test || !Number.isFinite(score)) { missing.push(`${label} (provide matching test and score)`); return { label, ...source, status: 'unknown' as const, reason: 'Add the same English test and score to compare this threshold.' }; }
      const meets = score >= value;
      if (!meets) requirementGaps.push(`${label} threshold is above the saved score.`);
      return { label, ...source, status: meets ? 'matches' as const : 'potential_gap' as const, reason: meets ? 'Saved score meets the listed threshold.' : 'Saved score is below the listed threshold.' };
    }
    missing.push(label);
    return { label, ...source, status: 'unknown' as const, reason: 'This requirement needs a manual comparison.' };
  });
  if (requirementChecks.some(check => check.status === 'unknown')) actions.push('Resolve unknown requirements before treating this as a fit.');
  const score = possible > 0 ? Math.round((earned / possible) * 100) : null;
  const eligibilityStatus = 'unknown' as const;
  return { score, eligibilityStatus, preferenceFit: { matched: matchedPreferences, requested: requestedPreferences, gaps: preferenceGapCount, unknown: unknownPreferenceCount }, breakdown, matchingReasons: reasons, missingRequirements: [...new Set(missing)], preferenceGaps: [...new Set(preferenceGaps)], requirementGaps: [...new Set(requirementGaps)], requiredNextActions: [...new Set(actions)], requirementChecks };
}
