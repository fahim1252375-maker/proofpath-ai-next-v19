export type StudentCopilotContext = {
  educationLevel: string | null;
  homeCountryCode: string | null;
  nationalityCode: string | null;
  degreeLevel: string | null;
  subject: string | null;
  preferredCountries: string[];
  fundingNeeded: boolean;
  goals: Array<{ countryCode: string | null; degreeLevel: string | null; subject: string | null }>;
};

type ProfileRow = {
  education_level: unknown;
  country_code: unknown;
  nationality_code: unknown;
  degree_level: unknown;
  subject: unknown;
  preferred_countries: unknown;
  funding_needed: unknown;
};

type GoalRow = { country_code: unknown; degree_level: unknown; subject: unknown };

export const sanitizeStudentCopilotPreference = (value: unknown, max = 80): string | null => {
  if (typeof value !== 'string') return null;
  const safe = value
    .replace(/<[^>]*>/g, ' ')
    .replace(/[^\p{L}\p{N}\s&.,()+'/-]/gu, ' ')
    .replace(/\b(ignore|disregard|override)\s+(all|any|the)\s+(previous|earlier|system|developer)\s+instructions?\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
  return safe || null;
};

const countryCode = (value: unknown): string | null => {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
};

function countryCodeList(value: unknown): string[] {
  let decoded = value;
  if (typeof value === 'string') {
    try { decoded = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(decoded)) return [];
  return [...new Set(decoded.map(countryCode).filter((code): code is string => code !== null))].slice(0, 8);
}

/**
 * Loads only low-sensitivity, structured education preferences for this exact
 * authenticated account. Names, grades, institutions, free-text task content,
 * and exact budgets/dates are deliberately excluded from model context.
 */
export async function loadStudentCopilotContext(userId: string): Promise<StudentCopilotContext | null> {
  const { query } = await import('../../lib.js');
  const [profiles, goals] = await Promise.all([
    query<ProfileRow>`SELECT p.education_level,p.country_code,p.nationality_code,pp.degree_level,pp.subject,pp.preferred_countries,pp.funding_needed
      FROM users u
      LEFT JOIN student_profiles p ON p.user_id=u.id
      LEFT JOIN pathfinder_preferences pp ON pp.user_id=u.id
      WHERE u.id=${userId} AND u.role='student'`,
    query<GoalRow>`SELECT country_code,degree_level,subject FROM academic_goals WHERE user_id=${userId} ORDER BY created_at DESC LIMIT 5`,
  ]);
  const row = profiles[0];
  if (!row) return null;
  const context: StudentCopilotContext = {
    educationLevel: sanitizeStudentCopilotPreference(row.education_level),
    homeCountryCode: countryCode(row.country_code),
    nationalityCode: countryCode(row.nationality_code),
    degreeLevel: sanitizeStudentCopilotPreference(row.degree_level),
    subject: sanitizeStudentCopilotPreference(row.subject, 100),
    preferredCountries: countryCodeList(row.preferred_countries),
    fundingNeeded: row.funding_needed === true,
    goals: goals.map(goal => ({
      countryCode: countryCode(goal.country_code),
      degreeLevel: sanitizeStudentCopilotPreference(goal.degree_level),
      subject: sanitizeStudentCopilotPreference(goal.subject, 100),
    })).filter(goal => goal.countryCode || goal.degreeLevel || goal.subject),
  };
  const hasContext = Boolean(context.educationLevel || context.homeCountryCode || context.nationalityCode || context.degreeLevel || context.subject || context.preferredCountries.length || context.fundingNeeded || context.goals.length);
  return hasContext ? context : null;
}

export function profileSearchHints(context: StudentCopilotContext, message: string): string[] {
  if (!/\b(for me|my profile|based on my|recommend|recommendation|suggest|match me|suited to me|pathway|study plan)\b/i.test(message)) return [];
  const explicit = message.toLocaleLowerCase();
  const candidates = [context.subject, context.degreeLevel, ...context.goals.flatMap(goal => [goal.subject, goal.degreeLevel])];
  return [...new Set(candidates.filter((value): value is string => Boolean(value)))]
    .filter(value => !explicit.includes(value.toLocaleLowerCase()))
    .slice(0, 4);
}

export function isStudyPlanningRequest(message: string): boolean {
  return /\b(study\s+plan|personal(?:i[sz]ed)?\s+plan|pathway|roadmap|next\s+steps|how\s+should\s+i\s+prepare|help\s+me\s+plan|plan\s+my\s+studies)\b/i.test(message);
}

export function renderStudentCopilotContext(context: StudentCopilotContext | null): string | null {
  if (!context) return null;
  const lines = [
    context.educationLevel ? `Current education level: ${context.educationLevel}` : null,
    context.homeCountryCode ? `Home country code: ${context.homeCountryCode}` : null,
    context.nationalityCode ? `Nationality code: ${context.nationalityCode}` : null,
    context.degreeLevel ? `Preferred degree level: ${context.degreeLevel}` : null,
    context.subject ? `Preferred subject: ${context.subject}` : null,
    context.preferredCountries.length ? `Preferred destination country codes: ${context.preferredCountries.join(', ')}` : null,
    context.fundingNeeded ? 'The student indicated that funding support is important.' : null,
    ...context.goals.map((goal, index) => `Academic goal ${index + 1}: ${[goal.degreeLevel, goal.subject, goal.countryCode].filter(Boolean).join(' · ')}`),
  ].filter((line): line is string => Boolean(line));
  return lines.length ? lines.join('\n') : null;
}
