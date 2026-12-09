import type { EligibilityResult } from './eligibility.js';

export type Unsw2027Profile = {
  nationalityCode?: string | null;
  qualificationType?: 'hsc' | 'diploma' | 'bachelors' | 'a_level' | 'ib' | 'other' | 'unknown' | null;
  bachelorYearsCompleted?: number | null;
  awardingInstitutionRecognised?: boolean | null;
  academicResultsPresent?: boolean | null;
  englishEvidencePresent?: boolean | null;
  programme?: 'standard' | 'medicine' | 'aviation_flying' | 'other' | null;
  medicineTest?: 'ISAT' | 'UCAT_ANZ' | null;
  casaClass1Medical?: boolean | null;
};

export type Unsw2027Check = { key: string; status: 'pass' | 'fail' | 'unknown' | 'review_required'; explanation: string; sourcePage: number; sourceId: string; sourceSha256: string };
export type Unsw2027Assessment = { result: EligibilityResult; checks: Unsw2027Check[]; missingEvidence: string[]; nextActions: string[]; policy: string };

const SOURCE_ID = 'UNSW-2027-INT-UG-ENTRY-TABLE';
const SOURCE_SHA256 = 'be64345329d911fcaa1fab3b261f4529f39b32cd73832f4962f657f84112b0a9';
const check = (key: string, status: Unsw2027Check['status'], explanation: string, sourcePage: number): Unsw2027Check => ({ key, status, explanation, sourcePage, sourceId: SOURCE_ID, sourceSha256: SOURCE_SHA256 });

/**
 * UNSW's Bangladesh row is B4. It is a prior-tertiary-study route, not a
 * published HSC equivalence or a guaranteed offer. This evaluator intentionally
 * returns unknown/review_required where the table does not provide a rule.
 */
export function evaluateUnsw2027Bangladesh(profile: Unsw2027Profile): Unsw2027Assessment {
  const checks: Unsw2027Check[] = [];
  const missingEvidence: string[] = [];
  if (String(profile.nationalityCode ?? '').toUpperCase() !== 'BD') return { result: 'unknown', checks: [check('nationality', 'unknown', 'This institution-specific rule is scoped to Bangladesh; a different nationality requires its own source assessment.', 2)], missingEvidence: ['Bangladesh nationality scope'], nextActions: ['Use the accepted-qualifications source for the student nationality.'], policy: 'The UNSW 2027 table is a guide only and does not guarantee admission.' };

  const qualification = profile.qualificationType ?? 'unknown';
  if (qualification === 'hsc') {
    checks.push(check('bangladesh_b4', 'review_required', 'The Bangladesh row is B4; the table does not identify HSC-only as B4 or H. No direct-entry conclusion is inferred.', 2));
    missingEvidence.push('A published UNSW route for HSC-only direct entry');
  } else if (qualification === 'bachelors' && (profile.bachelorYearsCompleted ?? 0) >= 1 && profile.awardingInstitutionRecognised === true) {
    checks.push(check('bangladesh_b4', 'pass', 'B4 can match one completed year of a four-year bachelor degree at a recognised university, or a completed two- or three-year bachelor degree; this is not an offer.', 2));
  } else if (qualification === 'bachelors' && (profile.bachelorYearsCompleted ?? 0) >= 1 && profile.awardingInstitutionRecognised === false) {
    checks.push(check('bangladesh_b4', 'review_required', 'The claimed prior study is not evidenced as a recognised university qualification.', 2));
    missingEvidence.push('Recognition of the awarding institution');
  } else if (qualification === 'diploma') {
    checks.push(check('bangladesh_b4', 'review_required', 'The table lists Bangladesh as B4, not D; no diploma route is inferred from this source.', 2));
    missingEvidence.push('A Bangladesh diploma route published by UNSW');
  } else {
    checks.push(check('bangladesh_b4', 'unknown', 'The qualification is not a documented B4 case in the supplied table.', 2));
    missingEvidence.push('A documented qualification route and actual results');
  }

  if (profile.academicResultsPresent === true) checks.push(check('academic_results', 'pass', 'Actual academic results can be assessed; no Bangladesh GPA conversion is performed.', 2));
  else { checks.push(check('academic_results', 'unknown', 'Actual results are required for assessment.', 2)); missingEvidence.push('Actual academic results'); }
  if (profile.englishEvidencePresent === true) checks.push(check('english', 'pass', 'English evidence is present; programme-specific English requirements still apply.', 2));
  else { checks.push(check('english', 'unknown', 'English-language evidence is missing.', 2)); missingEvidence.push('English-language evidence'); }

  if (profile.programme === 'medicine') {
    if (profile.medicineTest === 'ISAT' || profile.medicineTest === 'UCAT_ANZ') checks.push(check('medicine_test', 'pass', 'The programme note identifies ISAT or UCAT ANZ as an additional selection requirement for international applicants.', 2));
    else { checks.push(check('medicine_test', 'review_required', 'Medicine requires the applicable ISAT or UCAT ANZ evidence; this source does not waive that requirement.', 2)); missingEvidence.push('ISAT or UCAT ANZ evidence'); }
  }
  if (profile.programme === 'aviation_flying') {
    if (profile.casaClass1Medical === true) checks.push(check('casa_class_1', 'pass', 'The Aviation Flying note identifies a CASA Class 1 medical certificate as an additional requirement.', 2));
    else { checks.push(check('casa_class_1', 'review_required', 'Aviation Flying requires a CASA Class 1 medical certificate.', 2)); missingEvidence.push('CASA Class 1 medical certificate'); }
  }

  const failed = checks.some(item => item.status === 'fail');
  const review = checks.some(item => item.status === 'review_required');
  const unknown = checks.some(item => item.status === 'unknown');
  const result: EligibilityResult = failed ? 'not_eligible' : review ? 'review_required' : unknown ? 'conditional' : 'conditional';
  return { result, checks, missingEvidence, nextActions: missingEvidence.length ? ['Seek current official UNSW confirmation and programme-specific requirements before applying.', 'Do not convert HSC GPA or apply another qualification system threshold.'] : ['Confirm the programme page, English requirement and admission decision with UNSW.'], policy: 'The 2027 table is a guide only; admission is determined after an application and requirements may change without notice.' };
}
