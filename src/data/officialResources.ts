export type OfficialResource = {
  id: string;
  name: string;
  destination: string;
  category: string;
  organization: string;
  description: string;
  url: string;
  sourceType: 'government' | 'official-provider' | 'official-study-portal' | 'independent-guidance';
  verificationStatus: 'verified' | 'reachable-unverified' | 'unavailable' | 'pending-review';
  lastChecked?: string;
  lastVerified?: string;
  previousUrl?: string;
  verificationNote?: string;
};

const resourceDirectory: Array<Omit<OfficialResource, 'verificationStatus'>> = [
  { id: 'us-educationusa', name: 'EducationUSA', destination: 'United States', category: 'Admissions & applications', organization: 'U.S. Department of State', description: 'Official guidance and advising resources for students considering study in the United States.', url: 'https://educationusa.state.gov/', sourceType: 'government' },
  { id: 'uk-student-visa', name: 'Student visa', destination: 'United Kingdom', category: 'Visa & immigration', organization: 'GOV.UK', description: 'Official requirements and application guidance for the UK Student visa route.', url: 'https://www.gov.uk/student-visa', sourceType: 'government' },
  { id: 'canada-study-permit', name: 'Study permit', destination: 'Canada', category: 'Visa & immigration', organization: 'Government of Canada', description: 'Official study permit requirements, application steps and supporting information.', url: 'https://www.canada.ca/en/immigration-refugees-citizenship/services/study-canada/study-permit.html', sourceType: 'government' },
  { id: 'australia-student-500', name: 'Student visa subclass 500', destination: 'Australia', category: 'Visa & immigration', organization: 'Australian Department of Home Affairs', description: 'Official student visa details, eligibility and application requirements.', url: 'https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/student-500', sourceType: 'government' },
  { id: 'germany-daad', name: 'Study in Germany', destination: 'Germany', category: 'Admissions & applications', organization: 'DAAD', description: 'Official international student information and university discovery guidance.', url: 'https://www.daad.de/en/studying-in-germany/universities/', sourceType: 'official-study-portal' },
  { id: 'ireland-study', name: 'Coming to study in Ireland', destination: 'Ireland', category: 'Visa & immigration', organization: 'Irish Immigration Service', description: 'Official immigration guidance for students coming to Ireland.', url: 'https://www.irishimmigration.ie/coming-to-study-in-ireland/', sourceType: 'government' },
  { id: 'new-zealand-student', name: 'Fee Paying Student Visa', destination: 'New Zealand', category: 'Visa & immigration', organization: 'Immigration New Zealand', description: 'Official visa information for fee-paying international students.', url: 'https://www.immigration.govt.nz/visas/fee-paying-student-visa/', previousUrl: 'https://www.immigration.govt.nz/new-zealand-visas/visas/visa/fee-paying-student-visa', verificationNote: 'Replaced the retired route with the current Immigration New Zealand visa page.', sourceType: 'government' },
  { id: 'japan-study', name: 'Study in Japan', destination: 'Japan', category: 'Admissions & applications', organization: 'Study in Japan', description: 'Official portal for international students researching education in Japan.', url: 'https://www.studyinjapan.go.jp/en/', sourceType: 'official-study-portal' },
  { id: 'korea-study', name: 'Study in Korea', destination: 'South Korea', category: 'Admissions & applications', organization: 'National Institute for International Education', description: 'Official international student portal for Korean higher education.', url: 'https://www.studyinkorea.go.kr/en/main.do', sourceType: 'official-study-portal' },
  { id: 'france-campus', name: 'Campus France', destination: 'France', category: 'Admissions & applications', organization: 'Campus France', description: 'Official national agency information for international study in France.', url: 'https://www.campusfrance.org/en', sourceType: 'official-study-portal' },
  { id: 'netherlands-study', name: 'Study in NL', destination: 'Netherlands', category: 'Admissions & applications', organization: 'Study in NL', description: 'Official information for international students exploring the Netherlands.', url: 'https://www.studyinnl.org/', sourceType: 'official-study-portal' },
  { id: 'sweden-study', name: 'Study in Sweden', destination: 'Sweden', category: 'Admissions & applications', organization: 'Study in Sweden', description: 'Official portal for programmes and practical guidance in Sweden.', url: 'https://studyinsweden.se/', sourceType: 'official-study-portal' },
  { id: 'finland-study', name: 'Studyinfo.fi', destination: 'Finland', category: 'Admissions & applications', organization: 'Finnish National Agency for Education', description: 'Official Finnish application and education information service.', url: 'https://studyinfo.fi/konfo/', previousUrl: 'https://studyinfo.fi/wp2/en/', verificationNote: 'Replaced the retired route with the current Opintopolku study-information portal.', sourceType: 'government' },
  { id: 'italy-universitaly', name: 'Universitaly', destination: 'Italy', category: 'Admissions & applications', organization: 'Italian Ministry of University and Research', description: 'Official portal for international students and Italian higher education.', url: 'https://www.universitaly.it/', sourceType: 'government' },
  { id: 'ielts', name: 'IELTS', destination: 'Global', category: 'Language tests', organization: 'IELTS', description: 'Official information about IELTS test formats, preparation and results.', url: 'https://ielts.org/', sourceType: 'official-provider' },
  { id: 'toefl', name: 'TOEFL iBT', destination: 'Global', category: 'Language tests', organization: 'ETS', description: 'Official TOEFL test information, registration and score guidance.', url: 'https://www.ets.org/toefl', sourceType: 'official-provider' },
  { id: 'gre', name: 'GRE General Test', destination: 'Global', category: 'Standardized tests', organization: 'ETS', description: 'Official GRE registration, preparation and score information.', url: 'https://www.ets.org/gre', sourceType: 'official-provider' },
  { id: 'wes', name: 'Credential evaluation', destination: 'Global', category: 'Credential recognition', organization: 'World Education Services', description: 'Official credential evaluation information for international education and employment contexts.', url: 'https://www.wes.org/', sourceType: 'official-provider' },
  { id: 'ukcisa', name: 'International student guidance', destination: 'United Kingdom', category: 'Student guidance', organization: 'UKCISA', description: 'Independent guidance for international students in the UK; verify immigration details with GOV.UK.', url: 'https://www.ukcisa.org.uk/', sourceType: 'independent-guidance' },
];

const verificationById: Record<string, OfficialResource['verificationStatus']> = {
  'us-educationusa': 'verified',
  'uk-student-visa': 'verified',
  'canada-study-permit': 'verified',
  'australia-student-500': 'verified',
  'germany-daad': 'verified',
  'ireland-study': 'reachable-unverified',
  'new-zealand-student': 'verified',
  'japan-study': 'verified',
  'korea-study': 'verified',
  'france-campus': 'verified',
  'netherlands-study': 'verified',
  'sweden-study': 'verified',
  'finland-study': 'verified',
  'italy-universitaly': 'verified',
  ielts: 'verified',
  toefl: 'verified',
  gre: 'verified',
  wes: 'verified',
  ukcisa: 'verified',
};

const verificationDate = '2026-12-08';

export const officialResources: OfficialResource[] = resourceDirectory.map(resource => {
  const verificationStatus = verificationById[resource.id] ?? 'pending-review';
  return {
    ...resource,
    verificationStatus,
    lastChecked: verificationDate,
    ...(verificationStatus === 'verified' ? { lastVerified: verificationDate } : {}),
  };
});
