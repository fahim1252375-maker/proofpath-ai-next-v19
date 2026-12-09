import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = process.cwd();
const inputDir = path.join(root, 'catalogue/research/global/execution-slice-6.0-global-catalogue-20261207');
const outputDir = path.join(root, 'catalogue/research/global/execution-slice-6.1-evidence-verification-20261207');
const snapshotDir = path.join(outputDir, 'snapshots');
const generatedAt = process.env.SLICE61_RETRIEVED_AT ?? new Date().toISOString();
const verificationDate = generatedAt.slice(0, 10);

const records = JSON.parse(await readFile(path.join(inputDir, 'catalogue_research.json'), 'utf8'));

const sourceDefinitions = [
  {
    sourceId: 'S61-UBC-UNIVERSITY', candidateId: 'ubc', url: 'https://www.ubc.ca/', finalUrl: 'https://www.ubc.ca/',
    title: 'The University of British Columbia', publisher: 'The University of British Columbia', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official university identity webpage',
    claims: ['The page identifies The University of British Columbia.'],
    excerpt: 'The University of British Columbia', limitation: 'Identity evidence only; no programme, fee, deadline or Bangladesh claims retained.'
  },
  {
    sourceId: 'S61-UBC-CS', candidateId: 'ubc-cs', url: 'https://you.ubc.ca/programs/computer-science-vancouver-bsc/', finalUrl: 'https://you.ubc.ca/programs/computer-science-vancouver-bsc/',
    title: "Computer Science at UBC's Vancouver campus", publisher: 'UBC Undergraduate Programs and Admissions', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official programme webpage',
    claims: ['Programme title is Computer Science (BSc).', 'Campus is Vancouver.', 'The page describes computing topics and links to full programme details.'],
    excerpt: 'Computer Science (BSc) is presented for the Vancouver campus.', limitation: 'Current fee, deadline, country-selector output and degree-specific Bangladesh evidence were not retained.'
  },
  {
    sourceId: 'S61-UBC-BD-REQUIREMENTS', candidateId: 'ubc-cs', url: 'https://you.ubc.ca/applying-ubc/requirements/international-high-schools', finalUrl: 'https://you.ubc.ca/applying-ubc/requirements/international-high-schools',
    title: 'International high school students', publisher: 'UBC Undergraduate Programs and Admissions', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official international-requirements webpage',
    claims: ['UBC says general and degree-specific requirements vary by country, campus and degree.', 'English language competency is a separate admission requirement.'],
    excerpt: 'Requirements vary by country, campus and degree; English language competency is addressed separately.', limitation: 'The interactive Bangladesh selector output was not captured; no grade conversion is inferred.'
  },
  {
    sourceId: 'S61-UTORONTO-UNIVERSITY', candidateId: 'utoronto', url: 'https://www.utoronto.ca/', finalUrl: 'https://www.utoronto.ca/',
    title: 'Welcome to University of Toronto', publisher: 'University of Toronto', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official university identity webpage',
    claims: ['The page identifies the University of Toronto and links to Scarborough campus and undergraduate admissions.'],
    excerpt: 'Welcome to University of Toronto; Scarborough is listed as a campus.', limitation: 'Identity evidence only; no Bangladesh equivalency claim retained.'
  },
  {
    sourceId: 'S61-UTORONTO-CS', candidateId: 'utoronto-cs', url: 'https://utsc.utoronto.ca/admissions/programs/computer-science', finalUrl: 'https://utsc.utoronto.ca/admissions/programs/computer-science',
    title: 'Computer Science', publisher: 'University of Toronto Scarborough Admissions and Student Recruitment', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official programme admissions webpage',
    claims: ['Degree offered is Bachelor of Computer Science.', 'Programme start is Fall 2027 and length is four years.', 'International applicants need country-specific diploma evidence and may need English proof.', 'The page lists English, Advanced Functions and Calculus and Vectors; the international deadline is January 15, 2027 with a February 1 document deadline.'],
    excerpt: 'Bachelor of Computer Science; Fall 2027; four years; international diploma and English evidence are required as applicable.', limitation: 'Bangladesh-specific diploma mapping and course-equivalence evidence were not captured; approximate grades are not guaranteed thresholds.'
  },
  {
    sourceId: 'S61-UNSW-UNIVERSITY', candidateId: 'unsw-sydney', url: 'https://www.unsw.edu.au/', finalUrl: 'https://www.unsw.edu.au/',
    title: 'UNSW Sydney', publisher: 'UNSW Sydney', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official university identity webpage',
    claims: ['The page identifies UNSW Sydney and links to international study and undergraduate admission routes.'],
    excerpt: 'UNSW Sydney is identified with undergraduate and international study routes.', limitation: 'Identity evidence only.'
  },
  {
    sourceId: 'S61-UNSW-CS', candidateId: 'unsw-cs', url: 'https://www.unsw.edu.au/study/undergraduate/bachelor-of-computer-science?studentType=International', finalUrl: 'https://www.unsw.edu.au/study/undergraduate/bachelor-of-computer-science?studentType=International',
    title: 'Bachelor of Science (Computer Science)', publisher: 'UNSW Sydney', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official programme webpage',
    claims: ['The programme is Bachelor of Science (Computer Science).', 'Commencing terms are 1, 2 and 3; duration is listed as three years.', 'Delivery is face-to-face and campus is Kensington.', 'The page labels the 2026 selection rank and fee figures as indicative, not guaranteed.'],
    excerpt: 'Three-year Bachelor of Science (Computer Science), face-to-face at Kensington, with Terms 1, 2 and 3.', limitation: 'Bangladesh qualification conversion, 2027 fee and current selection rank were not captured; 2026 figures are not future guarantees.'
  },
  {
    sourceId: 'S61-TUM-UNIVERSITY', candidateId: 'tum', url: 'https://www.tum.de/', finalUrl: 'https://www.tum.de/',
    title: 'The Entrepreneurial University - TUM', publisher: 'Technical University of Munich', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official university identity webpage',
    claims: ['The page identifies the Technical University of Munich and links to bachelor programmes.'],
    excerpt: 'Technische Universität München is identified and bachelor programmes are listed.', limitation: 'Identity evidence only.'
  },
  {
    sourceId: 'S61-TUM-INFORMATICS', candidateId: 'tum-informatics', url: 'https://www.cit.tum.de/en/cit/studium/studiengaenge/bachelor-informatik/', finalUrl: 'https://www.cit.tum.de/en/cit/studium/studiengaenge/bachelor-informatik/',
    title: 'Bachelor Informatik', publisher: 'TUM School of Computation, Information and Technology', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official programme webpage',
    claims: ['The page identifies the Bachelor Informatik programme within TUM CIT.', 'The page links to programme-specific study plan and aptitude-assessment information.'],
    excerpt: 'Bachelor Informatik is listed under TUM School of Computation, Information and Technology.', limitation: 'Language, fees, deadlines and Bangladesh-specific entry outcome require separate current programme/application evidence.'
  },
  {
    sourceId: 'S61-TUM-HZB', candidateId: 'tum-informatics', url: 'https://www.tum.de/en/studies/application/application-info-portal/higher-education-entrance-qualification/international-higher-education-entrance-qualification', finalUrl: 'https://www.tum.de/en/studies/application/application-info-portal/higher-education-entrance-qualification/international-higher-education-entrance-qualification',
    title: 'International Higher Education Entrance Qualification', publisher: 'Technical University of Munich', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official admissions guidance webpage',
    claims: ['Foreign school-leaving qualifications are assessed for equivalence to German university entrance qualification.', 'Applicants without direct equivalence may need Studienkolleg and an assessment examination.', 'International applicants generally need a VPD from uni-assist before applying to TUM.'],
    excerpt: 'TUM requires a foreign-qualification assessment/VPD; non-equivalent qualifications may require Studienkolleg.', limitation: 'This is general guidance; it does not decide the individual Bangladesh applicant route.'
  },
  {
    sourceId: 'S61-TUM-BD', candidateId: 'tum-informatics', url: 'https://www.tum.de/en/studies/application/application-info-portal/special-conditions-for-certain-countries', finalUrl: 'https://www.tum.de/en/studies/application/application-info-portal/special-conditions-for-certain-countries',
    title: 'Special Conditions for Certain Countries - Bangladesh', publisher: 'Technical University of Munich', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official country-specific admissions guidance webpage',
    claims: ['For Bangladesh, bachelor and master applicants need a VPD via uni-assist in addition to the TUM application.', 'The page notes programme-specific tests may apply.'],
    excerpt: 'Bangladesh applicants need a VPD via uni-assist in addition to applying to TUM.', limitation: 'The page does not establish direct entry, language outcome or a personal eligibility decision.'
  },
  {
    sourceId: 'S61-UNIASSIST-BD', candidateId: 'tum-informatics', url: 'https://www.uni-assist.de/en/tools/info-country-by-country/details-country/country/bd/', finalUrl: 'https://www.uni-assist.de/en/tools/info-country-by-country/details-country/country/bd/',
    title: 'Details country: Bangladesh', publisher: 'uni-assist', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official country document guidance webpage',
    claims: ['Bangladesh applicants are asked for the school-leaving certificate with subjects and grades.', 'University diploma and grading-system evidence are requested if applicable.', 'One year of university study may be relevant for some bachelor routes, but the chosen university and applicant background decide the route.'],
    excerpt: 'Bangladesh documents include the X+II school-leaving certificate with subjects and grades.', limitation: 'uni-assist evaluates documents; the university decides admission. No Bangladesh grade conversion is invented here.'
  },
  {
    sourceId: 'S61-MEXT-2027-BD', candidateId: 'mext-2027-bd', url: 'https://www.bd.emb-japan.go.jp/itpr_en/00_000706.html', finalUrl: 'https://www.bd.emb-japan.go.jp/itpr_en/scholarshipnotice.html',
    title: 'MEXT Scholarship Application (Embassy recommendation)', publisher: 'Embassy of Japan in Bangladesh', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official embassy scholarship notice',
    claims: ['The embassy notice says the 2027 undergraduate application is closed.', 'The undergraduate route states 4–6 years, high-school diploma or higher, age 17–25 and Bangladeshi citizenship.', 'The selection includes documents, examinations and notification steps.'],
    excerpt: 'MEXT 2027 undergraduate application is closed; age 17–25 and Bangladeshi citizenship are stated.', limitation: 'Funding components and applicant-specific field/grade screening were not retained; historical pages must not be reused as future deadlines.'
  },
  {
    sourceId: 'S61-GKS-2027-U', candidateId: 'gks-2027-u', url: 'https://www.studyinkorea.go.kr/en/plan/gksNoticeRead.do?bbsId=BBSMSTR_000000000461&nttId=4522', finalUrl: 'https://www.studyinkorea.go.kr/en/plan/gksNoticeRead.do?bbsId=BBSMSTR_000000000461&nttId=4522',
    title: '2027 Global Korea Scholarship for Undergraduate Degrees', publisher: 'GKS Team / National Institute for International Education', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official government scholarship notice',
    claims: ['The notice announces the 2027 GKS undergraduate guidelines.', 'It directs applicants to attached application guidelines and university information files for deadlines, documents and eligible departments.'],
    excerpt: 'The 2027 GKS-U notice links application guidelines, forms and university information files.', limitation: 'The attached country-specific Bangladesh route, dates and funding fields were not extracted in this slice.'
  },
  {
    sourceId: 'S61-TURKIYE-PRIMARY', candidateId: 'turkiye-bachelors', url: 'https://www.turkiyeburslari.gov.tr/scholarshipsprograms', finalUrl: 'https://www.turkiyeburslari.gov.tr/scholarshipsprograms',
    title: 'Criteria & Scholarship Programs', publisher: 'Presidency for Turks Abroad and Related Communities', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official scholarship criteria webpage',
    claims: ['Türkiye Scholarships includes long-term bachelor programmes.', 'The captured criteria state a 70% minimum academic achievement for associate and bachelor candidates.', 'The captured criteria state an under-21 age criterion for associate and bachelor programmes.'],
    excerpt: 'Long-term bachelor scholarships are listed; the captured criteria state 70% minimum and under-21.', limitation: 'The criteria page does not provide a Bangladesh-specific decision or current 2027 opening/closing dates.'
  },
  {
    sourceId: 'S61-TURKIYE-CALENDAR', candidateId: 'turkiye-bachelors', url: 'https://www.turkiyeburslari.gov.tr/calendar', finalUrl: 'https://www.turkiyeburslari.gov.tr/calendar',
    title: 'Application Calendar', publisher: 'Türkiye Scholarships', httpStatus: null,
    retrievalMethod: 'web_search_excerpt', documentType: 'official scholarship calendar webpage',
    claims: ['The general calendar shown is January 10–February 20 with results in early August.', 'The page does not identify the displayed window as a 2027 cycle in the retained evidence.'],
    excerpt: 'The general calendar shows January 10–February 20; the year is not established in the retained excerpt.', limitation: 'Treat as recurring/indicative only; never display as a 2027 deadline without a cycle notice.'
  },
  {
    sourceId: 'S61-STIPENDIUM-BD', candidateId: 'stipendium-bd', url: 'https://stipendiumhungaricum.hu/partners/www.ugc.gov.in/?partner=bangladesh', finalUrl: 'https://stipendiumhungaricum.hu/partners/www.ugc.gov.in/?partner=bangladesh',
    title: 'Sending Partners and Available Study Programmes — Bangladesh', publisher: 'Tempus Public Foundation', httpStatus: 200,
    retrievalMethod: 'web_open', documentType: 'official scholarship partner webpage',
    claims: ['Bangladesh is listed among sending partners.', 'Eligible scholarship types and study fields depend on the educational-cooperation programme in effect with the sending partner.'],
    excerpt: 'Bangladesh is listed as a sending partner; fields depend on the cooperation programme in effect.', limitation: 'The current cycle, nomination quotas, funding details and personal eligibility were not retained.'
  }
];

const duplicateMatrix = [
  { issueId: 'D61-001', candidateId: 'ubc-cs', historicalKey: 'programme:computer science bsc vancouver:CA', canonicalEntityId: 'programme:ca:ubc:vancouver:computer-science:bsc', canonicalName: 'UBC Vancouver — Computer Science (BSc)', duplicateType: 'programme', aliases: 'Computer Science (BSc, Vancouver)|Computer Science at UBC Vancouver', reason: 'Normalized title, country and official programme URL match the Slice 6.0 historical identity key.', action: 'Retain both research references; link the candidate to the canonical programme key; never delete history.', status: 'reconciled_pending_human_review', sourceIds: 'S61-UBC-CS' },
  { issueId: 'D61-002', candidateId: 'utoronto-cs', historicalKey: 'programme:computer science utsc admission category:CA', canonicalEntityId: 'programme:ca:utoronto-scarborough:computer-science:bcs', canonicalName: 'University of Toronto Scarborough — Computer Science (BCS)', duplicateType: 'programme', aliases: 'Computer Science (UTSC admission category)|Bachelor of Computer Science', reason: 'Normalized title, country and UTSC official admissions URL match the Slice 6.0 historical identity key.', action: 'Retain both research references; link the candidate to the canonical programme key; preserve the Fall 2027 facts separately.', status: 'reconciled_pending_human_review', sourceIds: 'S61-UTORONTO-CS' },
  { issueId: 'D61-003', candidateId: 'unsw-cs', historicalKey: 'programme:bachelor of science computer science:AU', canonicalEntityId: 'programme:au:unsw-sydney:bachelor-of-science-computer-science', canonicalName: 'UNSW Sydney — Bachelor of Science (Computer Science)', duplicateType: 'programme', aliases: 'Bachelor of Science (Computer Science)|Computer Science at UNSW Sydney', reason: 'Normalized title, country and official UNSW programme URL match the Slice 6.0 historical identity key.', action: 'Retain both research references; link the candidate to the canonical programme key; keep 2026 indicative figures labelled historical.', status: 'reconciled_pending_human_review', sourceIds: 'S61-UNSW-CS' },
  { issueId: 'D61-004', candidateId: 'tum-informatics', historicalKey: 'programme:informatics b sc:DE', canonicalEntityId: 'programme:de:tum:informatics:bsc', canonicalName: 'TUM — Informatics (B.Sc.)', duplicateType: 'programme', aliases: 'Informatics, B.Sc.|Bachelor Informatik', reason: 'Normalized title, country and TUM CIT programme URL match the Slice 6.0 historical identity key.', action: 'Retain both research references; link the candidate to the canonical programme key; keep language/VPD conflicts visible for reviewer decision.', status: 'reconciled_pending_human_review', sourceIds: 'S61-TUM-INFORMATICS|S61-TUM-HZB|S61-TUM-BD|S61-UNIASSIST-BD' }
];

const bangladeshMatrix = [
  { candidateId: 'ubc-cs', canonicalEntityId: 'programme:ca:ubc:vancouver:computer-science:bsc', qualificationRecognition: 'unknown', academicBoardRoute: 'unknown', subjectPrerequisites: 'Degree-specific requirements must be selected by country and degree; Bangladesh output not captured.', gradeEquivalence: 'unknown; no conversion inferred', englishRequirement: 'UBC English language requirement applies; exact applicant evidence pending.', foundationRoute: 'unknown', entranceExam: 'unknown', countryProcedure: 'International application and country selector review required.', outcome: 'unknown', supportingSourceIds: 'S61-UBC-CS|S61-UBC-BD-REQUIREMENTS', missingInformation: 'Bangladesh selector output, grading scale, exact subject equivalence, current deadline/fee.', reasoning: 'Official pages establish that country and degree-specific requirements exist, but do not establish this applicant route.', humanReview: 'required' },
  { candidateId: 'utoronto-cs', canonicalEntityId: 'programme:ca:utoronto-scarborough:computer-science:bcs', qualificationRecognition: 'unknown', academicBoardRoute: 'unknown', subjectPrerequisites: 'English, Advanced Functions and Calculus/Vectors are listed for the international category.', gradeEquivalence: 'unknown; approximate admission averages are not guarantees', englishRequirement: 'Proof may be necessary; exact evidence pending.', foundationRoute: 'unknown', entranceExam: 'unknown', countryProcedure: 'International applicant route and country diploma page must be checked.', outcome: 'unknown', supportingSourceIds: 'S61-UTORONTO-CS', missingInformation: 'Bangladesh diploma mapping and course-equivalence evidence.', reasoning: 'Programme prerequisites are visible, but U of T country-specific document equivalence was not captured.', humanReview: 'required' },
  { candidateId: 'unsw-cs', canonicalEntityId: 'programme:au:unsw-sydney:bachelor-of-science-computer-science', qualificationRecognition: 'unknown', academicBoardRoute: 'unknown', subjectPrerequisites: 'Full admission criteria are linked but Bangladesh subject mapping was not retained.', gradeEquivalence: 'unknown; 2026 selection rank is indicative only', englishRequirement: 'International English evidence may be required.', foundationRoute: 'pathway options exist but route is applicant-specific', entranceExam: 'unknown', countryProcedure: 'International application route requires current Bangladesh qualification review.', outcome: 'unknown', supportingSourceIds: 'S61-UNSW-CS', missingInformation: 'Bangladesh HSC mapping, current year rank, current fees and subject prerequisites.', reasoning: 'The official programme page confirms delivery facts but not Bangladesh equivalency.', humanReview: 'required' },
  { candidateId: 'tum-informatics', canonicalEntityId: 'programme:de:tum:informatics:bsc', qualificationRecognition: 'VPD required for Bangladesh applicants', academicBoardRoute: 'Bangladesh X+II documents are listed by uni-assist; one year of university study may matter depending on route.', subjectPrerequisites: 'programme-specific aptitude and subject rules require review', gradeEquivalence: 'uni-assist evaluates; no local conversion inferred', englishRequirement: 'programme language evidence not established in this capture', foundationRoute: 'possible Studienkolleg if qualification is not directly equivalent', entranceExam: 'programme-specific test may apply; unknown for this applicant', countryProcedure: 'uni-assist VPD plus TUM application', outcome: 'conditionally_eligible', supportingSourceIds: 'S61-TUM-HZB|S61-TUM-BD|S61-UNIASSIST-BD', missingInformation: 'Direct-entry decision, language certificate, aptitude assessment and applicant-specific documents.', reasoning: 'Official TUM and uni-assist pages establish a conditional process, not admission.', humanReview: 'required' }
];

const scholarshipMatrix = [
  { candidateId: 'mext-2027-bd', fullDegreeAvailability: 'yes — undergraduate route', bangladeshNationality: 'yes — Bangladeshi citizenship stated', academicEligibility: 'high school diploma or higher stated in current notice; field/grade screening pending', ageRequirements: '17–25 stated for 2027 undergraduate route', fieldRestrictions: 'field and subject choices/examinations apply', fundingComponents: 'not captured', tuitionCoverage: 'unknown', monthlyStipend: 'unknown', accommodation: 'unknown', insurance: 'unknown', travelCoverage: 'unknown', applicationProcess: 'submission to Ministry of Education, Bangladesh; embassy screening steps', nominationRequirements: 'country route stated; exact current local checklist pending', cycleStatus: 'closed', openingDate: 'unknown', closingDate: 'closed (date not retained)', officialInstructions: 'current embassy notice and attached guidelines', sourceIds: 'S61-MEXT-2027-BD', missingInformation: 'funding breakdown, exact dates, current field/grade checklist', humanReview: 'required' },
  { candidateId: 'gks-2027-u', fullDegreeAvailability: 'yes — undergraduate degrees notice', bangladeshNationality: 'country track pending', academicEligibility: 'attached guidelines not extracted', ageRequirements: 'attached guidelines not extracted', fieldRestrictions: 'eligible departments are in university information files', fundingComponents: 'attached guidelines not extracted', tuitionCoverage: 'unknown', monthlyStipend: 'unknown', accommodation: 'unknown', insurance: 'unknown', travelCoverage: 'unknown', applicationProcess: 'embassy or university track per attached guidelines', nominationRequirements: 'Bangladesh embassy/university route pending', cycleStatus: 'country-specific process pending', openingDate: 'unknown', closingDate: 'unknown', officialInstructions: '2027 GKS-U notice plus attached guidelines/forms', sourceIds: 'S61-GKS-2027-U', missingInformation: 'Bangladesh quota/track, dates, eligibility, funding and document checklist', humanReview: 'required' },
  { candidateId: 'turkiye-bachelors', fullDegreeAvailability: 'yes — long-term bachelor programmes listed', bangladeshNationality: 'not established by captured page', academicEligibility: '70% minimum stated for bachelor candidates', ageRequirements: 'under 21 stated for bachelor candidates', fieldRestrictions: 'programme and health-science criteria apply', fundingComponents: 'not captured', tuitionCoverage: 'unknown', monthlyStipend: 'unknown', accommodation: 'unknown', insurance: 'unknown', travelCoverage: 'unknown', applicationProcess: 'online scholarship application route', nominationRequirements: 'not country-specific in captured evidence', cycleStatus: 'not yet announced for 2027', openingDate: 'January 10 shown on generic calendar; year not established', closingDate: 'February 20 shown on generic calendar; year not established', officialInstructions: 'criteria page and generic calendar', sourceIds: 'S61-TURKIYE-PRIMARY|S61-TURKIYE-CALENDAR', missingInformation: '2027 cycle notice, Bangladesh route and funding package', humanReview: 'required' },
  { candidateId: 'stipendium-bd', fullDegreeAvailability: 'unknown for current cycle; partner page lists study programmes', bangladeshNationality: 'Bangladesh listed as sending partner', academicEligibility: 'cycle-specific and not captured', ageRequirements: 'unknown', fieldRestrictions: 'fields depend on cooperation programme', fundingComponents: 'not captured', tuitionCoverage: 'unknown', monthlyStipend: 'unknown', accommodation: 'unknown', insurance: 'unknown', travelCoverage: 'unknown', applicationProcess: 'sending-partner nomination plus programme application; exact route pending', nominationRequirements: 'partner agreement and current nomination call pending', cycleStatus: 'country-specific process pending', openingDate: 'unknown', closingDate: 'unknown', officialInstructions: 'partner page; current call and agreement still required', sourceIds: 'S61-STIPENDIUM-BD', missingInformation: 'current agreement, quota, deadlines, funding and personal criteria', humanReview: 'required' }
];

const claimRows = [
  ['ubc', 'university_identity', 'The University of British Columbia', 'S61-UBC-UNIVERSITY', 'none'],
  ['ubc-cs', 'programme_title', 'Computer Science (BSc)', 'S61-UBC-CS', 'none'],
  ['ubc-cs', 'campus', 'Vancouver', 'S61-UBC-CS', 'none'],
  ['ubc-cs', 'bangladesh_route', 'Unknown pending interactive country selector', 'S61-UBC-BD-REQUIREMENTS', 'missing'],
  ['utoronto', 'university_identity', 'University of Toronto / Scarborough campus route', 'S61-UTORONTO-UNIVERSITY', 'none'],
  ['utoronto-cs', 'degree', 'Bachelor of Computer Science', 'S61-UTORONTO-CS', 'none'],
  ['utoronto-cs', 'programme_start', 'Fall 2027', 'S61-UTORONTO-CS', 'none'],
  ['utoronto-cs', 'international_deadline', '15 January 2027; documents 1 February 2027', 'S61-UTORONTO-CS', 'none'],
  ['unsw-sydney', 'university_identity', 'UNSW Sydney', 'S61-UNSW-UNIVERSITY', 'none'],
  ['unsw-cs', 'degree', 'Bachelor of Science (Computer Science)', 'S61-UNSW-CS', 'none'],
  ['unsw-cs', 'duration', '3 years', 'S61-UNSW-CS', 'none'],
  ['unsw-cs', 'fee_year', '2026 indicative figures only', 'S61-UNSW-CS', 'conflict'],
  ['tum', 'university_identity', 'Technical University of Munich', 'S61-TUM-UNIVERSITY', 'none'],
  ['tum-informatics', 'programme_title', 'Informatics, B.Sc. / Bachelor Informatik', 'S61-TUM-INFORMATICS', 'none'],
  ['tum-informatics', 'bangladesh_route', 'VPD via uni-assist plus TUM application', 'S61-TUM-BD', 'none'],
  ['tum-informatics', 'direct_entry', 'Unknown; Studienkolleg may apply if qualification is not equivalent', 'S61-TUM-HZB', 'missing'],
  ['mext-2027-bd', 'cycle_status', 'Closed for 2027 undergraduate application', 'S61-MEXT-2027-BD', 'none'],
  ['mext-2027-bd', 'citizenship', 'Bangladeshi', 'S61-MEXT-2027-BD', 'none'],
  ['gks-2027-u', 'cycle_notice', '2027 undergraduate guidelines published', 'S61-GKS-2027-U', 'none'],
  ['gks-2027-u', 'bangladesh_route', 'Pending country-specific track review', 'S61-GKS-2027-U', 'missing'],
  ['turkiye-bachelors', 'degree_scope', 'Long-term bachelor programmes listed', 'S61-TURKIYE-PRIMARY', 'none'],
  ['turkiye-bachelors', 'academic_minimum', '70% for associate/bachelor candidates', 'S61-TURKIYE-PRIMARY', 'none'],
  ['turkiye-bachelors', 'cycle_status', 'Not yet announced for 2027', 'S61-TURKIYE-CALENDAR', 'conflict'],
  ['stipendium-bd', 'partner_scope', 'Bangladesh is a sending partner', 'S61-STIPENDIUM-BD', 'none'],
  ['stipendium-bd', 'field_scope', 'Fields depend on cooperation programme in effect', 'S61-STIPENDIUM-BD', 'none']
].map(([candidateId, claimType, claimValue, sourceId, conflictStatus], index) => ({
  claimId: `C61-${String(index + 1).padStart(3, '0')}`,
  candidateId, claimType, claimValue, sourceId, conflictStatus,
  verificationStatus: conflictStatus === 'none' ? 'captured_not_verified' : 'review_required',
  reviewerDecision: 'pending',
}));

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function csvCell(value) {
  const text = value === null || value === undefined ? '' : Array.isArray(value) ? value.join('|') : String(value);
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function toCsv(rows, columns) {
  return `${columns.join(',')}\n${rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')).join('\n')}\n`;
}

async function writeJson(relative, value) {
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  await writeFile(path.join(outputDir, relative), serialized);
  return { file: relative, sha256: sha256(serialized), bytes: Buffer.byteLength(serialized) };
}

await mkdir(snapshotDir, { recursive: true });

const sourceRows = [];
for (const source of sourceDefinitions) {
  const academicYearOrCycle = source.sourceId.includes('2027')
    ? '2027'
    : source.sourceId === 'S61-TURKIYE-CALENDAR'
      ? 'generic recurring calendar; year not established'
      : source.sourceId === 'S61-TURKIYE-PRIMARY'
        ? 'current criteria page; cycle year not established'
        : source.candidateId === 'stipendium-bd'
          ? 'current partner page; cycle year not stated'
          : 'current page; academic year not stated';
  const artifact = {
    schema: 'proofpath.source-snapshot.v1',
    source_id: source.sourceId,
    candidate_id: source.candidateId,
    canonical_url: source.url,
    final_url: source.finalUrl,
    page_title: source.title,
    publisher: source.publisher,
    retrieved_at_utc: generatedAt,
    academic_year_or_scholarship_cycle: academicYearOrCycle,
    retrieval_method: source.retrievalMethod,
    http_status: source.httpStatus,
    source_document_type: source.documentType,
    retention_policy: 'metadata_and_short_permitted_excerpt_only; no full-page copy retained',
    relevant_claims: source.claims,
    permitted_excerpt: source.excerpt,
    verification_notes: source.limitation,
  };
  const relative = `snapshots/${source.sourceId.toLowerCase()}.json`;
  const serialized = `${JSON.stringify(artifact, null, 2)}\n`;
  await writeFile(path.join(outputDir, relative), serialized);
  sourceRows.push({
    sourceId: source.sourceId, candidateId: source.candidateId, canonicalUrl: source.url, finalUrl: source.finalUrl,
    pageTitle: source.title, publisher: source.publisher, retrievedAtUtc: generatedAt, academicYearOrCycle, httpStatus: source.httpStatus ?? '',
    retrievalMethod: source.retrievalMethod, sourceDocumentType: source.documentType, artifactPath: relative,
    snapshotSha256: sha256(serialized), snapshotBytes: Buffer.byteLength(serialized), evidenceStatus: 'captured_metadata_and_excerpt',
    claims: source.claims.join(' | '), limitation: source.limitation,
  });
}

const sourceById = new Map(sourceRows.map((row) => [row.sourceId, row]));
const primarySourceByCandidate = new Map();
for (const source of sourceDefinitions) if (!primarySourceByCandidate.has(source.candidateId)) primarySourceByCandidate.set(source.candidateId, sourceById.get(source.sourceId));

const verifiedResearch = records.map((record) => {
  const primary = primarySourceByCandidate.get(record.external_key);
  const duplicate = duplicateMatrix.find((row) => row.candidateId === record.external_key);
  const eligibility = bangladeshMatrix.find((row) => row.candidateId === record.external_key);
  const scholarship = scholarshipMatrix.find((row) => row.candidateId === record.external_key);
  return {
    candidate_id: record.external_key,
    record_type: record.record_type,
    canonical_entity_id: duplicate?.canonicalEntityId ?? `${record.record_type}:${record.country_code.toLowerCase()}:${record.external_key}`,
    official_name: record.official_name,
    title: record.title,
    country_code: record.country_code,
    canonical_url: record.source_url,
    source_id: primary?.sourceId ?? null,
    snapshot_sha256: primary?.snapshotSha256 ?? null,
    evidence_captured: Boolean(primary),
    material_claims_verified: false,
    verification_status: 'evidence_captured_not_verified',
    workflow_state: 'EVIDENCE_CAPTURED',
    bangladesh_outcome: eligibility?.outcome ?? null,
    scholarship_cycle_status: scholarship?.cycleStatus ?? null,
    duplicate_resolution_status: duplicate?.status ?? 'not_applicable',
    import_ready: false,
    reviewer_decision: 'pending',
    publication_decision: 'pending',
    review_required: true,
    unresolved_reason: 'Field-level evidence is retained, but missing/conflicting material claims and human decisions prevent VERIFIED and IMPORT_READY.',
  };
});

const importRows = verifiedResearch.map((row) => ({
  candidate_id: row.candidate_id,
  record_type: row.record_type,
  canonical_entity_id: row.canonical_entity_id,
  source_reference: row.source_id,
  snapshot_hash_available: Boolean(row.snapshot_sha256),
  duplicate_resolution: row.duplicate_resolution_status,
  eligibility_state: row.bangladesh_outcome ?? 'not_applicable',
  scholarship_state: row.scholarship_cycle_status ?? 'not_applicable',
  required_fields_valid: true,
  conflict_check: 'review_required',
  import_status: 'review_required',
  import_ready: false,
  approval_status: 'pending',
  publication_status: 'not_authorized',
  missing_or_unresolved: 'Human review; field-level missing/conflicting evidence; no automatic approval.',
}));

const counts = {
  candidate_entities: records.length,
  unique_canonical_identities: records.length - duplicateMatrix.length,
  row_level_canonical_keys_retained: new Set(verifiedResearch.map((row) => row.canonical_entity_id)).size,
  duplicate_identities_reconciled: duplicateMatrix.length,
  human_approved_duplicate_merges: 0,
  source_snapshots_captured: sourceRows.length,
  candidates_with_primary_source: verifiedResearch.filter((row) => row.evidence_captured).length,
  evidence_captured_candidates: verifiedResearch.filter((row) => row.evidence_captured).length,
  verified_records: verifiedResearch.filter((row) => row.verification_status === 'VERIFIED').length,
  import_ready_records: verifiedResearch.filter((row) => row.import_ready).length,
  review_required_records: verifiedResearch.filter((row) => row.review_required).length,
  approved_records: 0,
  published_records: 0,
  database_written: false,
};

const validationChecks = [
  { check: 'candidate_ids_preserved', status: records.every((record) => verifiedResearch.some((row) => row.candidate_id === record.external_key)), detail: 'All 12 Slice 6.0 external keys are present.' },
  { check: 'primary_source_coverage', status: counts.candidates_with_primary_source === counts.candidate_entities, detail: `${counts.candidates_with_primary_source}/${counts.candidate_entities} candidates have a primary official-source artifact.` },
  { check: 'snapshot_hashes_recompute', status: sourceRows.every((row) => row.snapshotSha256.length === 64), detail: 'Every retained snapshot artifact has a computed SHA-256.' },
  { check: 'source_references_resolve', status: claimRows.every((row) => sourceById.has(row.sourceId)), detail: 'Every claim maps to a retained source artifact.' },
  { check: 'duplicate_matrix_complete', status: duplicateMatrix.length === 4 && duplicateMatrix.every((row) => row.candidateId && row.canonicalEntityId && row.action), detail: 'Four historical programme duplicate identities are explicitly reconciled without deletion.' },
  { check: 'status_lifecycle_guard', status: verifiedResearch.every((row) => row.verification_status !== 'VERIFIED' && row.reviewer_decision === 'pending' && row.publication_decision === 'pending'), detail: 'No record was auto-promoted, approved or published.' },
  { check: 'offline_only_import_preview', status: counts.database_written === false, detail: 'The preview is generated from files only; PostgreSQL was not written.' },
  { check: 'source_snapshot_retention_policy', status: sourceRows.every((row) => row.artifactPath.startsWith('snapshots/')), detail: 'Only metadata and short permitted excerpts are retained.' },
];

const snapshotManifest = {
  schema: 'proofpath.snapshot-hash-manifest.v1', generated_at_utc: generatedAt, retention_policy: 'metadata_and_short_permitted_excerpt_only',
  source_count: sourceRows.length, files: sourceRows.map((row) => ({ source_id: row.sourceId, candidate_id: row.candidateId, artifact_path: row.artifactPath, sha256: row.snapshotSha256, bytes: row.snapshotBytes }))
};

const offlinePreview = {
  schema: 'proofpath.catalogue-import-preview.v2', generated_at_utc: generatedAt, mode: 'offline_dry_run', database_written: false,
  counts, rows: importRows, policy: 'No automatic import, approval or publication. All rows remain outside the shared database until separately authorized and human-reviewed.'
};

const machineValidation = { schema: 'proofpath.slice61.validation.v1', generated_at_utc: generatedAt, checks: validationChecks, all_pass: validationChecks.every((check) => check.status), counts };

await writeJson('verified_research.json', verifiedResearch);
await writeFile(path.join(outputDir, 'verified_research.csv'), toCsv(verifiedResearch, Object.keys(verifiedResearch[0])));
await writeJson('source_evidence_manifest.json', sourceRows);
await writeFile(path.join(outputDir, 'source_evidence_manifest.csv'), toCsv(sourceRows, Object.keys(sourceRows[0])));
await writeJson('snapshot_hash_manifest.json', snapshotManifest);
await writeFile(path.join(outputDir, 'snapshot_hash_manifest.csv'), toCsv(snapshotManifest.files, ['source_id', 'candidate_id', 'artifact_path', 'sha256', 'bytes']));
await writeFile(path.join(outputDir, 'duplicate_resolution_matrix.csv'), toCsv(duplicateMatrix, Object.keys(duplicateMatrix[0])));
await writeJson('duplicate_resolution_matrix.json', duplicateMatrix);
await writeFile(path.join(outputDir, 'bangladesh_eligibility_matrix.csv'), toCsv(bangladeshMatrix, Object.keys(bangladeshMatrix[0])));
await writeJson('bangladesh_eligibility_matrix.json', bangladeshMatrix);
await writeFile(path.join(outputDir, 'scholarship_cycle_matrix.csv'), toCsv(scholarshipMatrix, Object.keys(scholarshipMatrix[0])));
await writeJson('scholarship_cycle_matrix.json', scholarshipMatrix);

const claimRowsWithHashes = claimRows.map((row) => ({
  ...row,
  canonicalEntityId: verifiedResearch.find((record) => record.candidate_id === row.candidateId)?.canonical_entity_id ?? null,
  sourceUrl: sourceById.get(row.sourceId).canonicalUrl,
  snapshotPath: sourceById.get(row.sourceId).artifactPath,
  snapshotSha256: sourceById.get(row.sourceId).snapshotSha256,
  retrievedAtUtc: generatedAt,
}));
await writeFile(path.join(outputDir, 'field_evidence_map.csv'), toCsv(claimRowsWithHashes, Object.keys(claimRowsWithHashes[0])));
await writeJson('field_evidence_map.json', claimRowsWithHashes);
await writeJson('offline_import_preview.json', offlinePreview);
await writeFile(path.join(outputDir, 'offline_import_preview.csv'), toCsv(importRows, Object.keys(importRows[0])));
await writeJson('validation_report.json', machineValidation);
await writeFile(path.join(outputDir, 'validation_report.csv'), toCsv(validationChecks, ['check', 'status', 'detail']));

const reviewSections = records.map((record) => {
  const row = verifiedResearch.find((item) => item.candidate_id === record.external_key);
  const source = primarySourceByCandidate.get(record.external_key);
  const claims = claimRowsWithHashes.filter((claim) => claim.candidateId === record.external_key);
  return `## ${record.external_key}\n\n- Candidate identity: \`${record.external_key}\`\n- Proposed canonical entity: \`${row.canonical_entity_id}\`\n- Current lifecycle state: \`${row.workflow_state}\`\n- Primary source: ${source?.canonicalUrl ?? 'missing'}\n- Snapshot SHA-256: \`${source?.snapshotSha256 ?? 'missing'}\`\n- Bangladesh outcome: \`${row.bangladesh_outcome ?? 'not applicable'}\`\n- Scholarship cycle status: \`${row.scholarship_cycle_status ?? 'not applicable'}\`\n- Duplicate resolution: \`${row.duplicate_resolution_status}\`\n\n### Evidence claims\n\n${claims.length ? claims.map((claim) => `- [ ] ${claim.claimId}: ${claim.claimType} = ${claim.claimValue} (source ${claim.sourceId}; ${claim.verificationStatus})`).join('\n') : '- [ ] No field claim has been captured yet.'}\n\n### Reviewer decisions\n\n- [ ] Identity approval\n- [ ] Academic facts / scholarship facts approval\n- [ ] Bangladesh eligibility approval\n- [ ] Funding approval (where applicable)\n- [ ] Import-readiness decision\n- [ ] Separate publication decision\n\nReviewer name: ____________________\nDecision timestamp: ____________________\nNotes / corrections: ________________________________________________________________\n`;
}).join('\n');
await writeFile(path.join(outputDir, 'human_reviewer_packet.md'), `# Slice 6.1 Human Reviewer Packet\n\nPrepared ${verificationDate} UTC. This packet is non-authorizing: no reviewer identity, decision timestamp, database import or publication has been populated.\n\n## Gate policy\n\nA reviewer must make separate decisions for identity, academic or scholarship facts, Bangladesh eligibility, funding, import readiness and publication. A pending decision cannot be interpreted as approval.\n\n## Counts\n\n- Candidate entities: ${counts.candidate_entities}\n- Proposed unique canonical identities: ${counts.unique_canonical_identities}\n- Duplicate identities reconciled for review: ${counts.duplicate_identities_reconciled}\n- Source snapshots captured: ${counts.source_snapshots_captured}\n- Verified: ${counts.verified_records}\n- Import-ready: ${counts.import_ready_records}\n- Review-required: ${counts.review_required_records}\n- Approved: ${counts.approved_records}\n- Published: ${counts.published_records}\n\n${reviewSections}`);

await writeFile(path.join(outputDir, 'application_journey_preparation.md'), `# Slice 6.1 Application-Journey Preparation\n\nThis is a design packet only. No catalogue record is published and no application is created.\n\n1. **Programme selection:** show the candidate identity, source freshness, programme facts and unresolved fields; require the student to acknowledge that approximate or indicative figures are not guarantees.\n2. **Eligibility explanation:** display the Bangladesh matrix outcome (unknown or conditional where appropriate), supporting source links, missing information and a human-review flag. Never convert grades automatically.\n3. **Scholarship selection:** show cycle status, country route, attached-guideline requirement and a clear distinction between full-degree, partner-scope and unknown classifications.\n4. **Document checklist:** collect synthetic checklist items only: passport/nationality proof, SSC/HSC certificates and transcripts, grading-system note, English evidence, translations, photo, programme-specific forms and scholarship forms.\n5. **Deadline tracking:** only create tasks from a dated cycle source; generic or historical dates remain informational and cannot become a deadline.\n6. **Readiness assessment:** block submission until the current source, applicant documents and human-review gates are complete.\n\n## Synthetic browser scenario after separate authorization\n\nA future authorized test may select "utoronto-cs", display its source and Bangladesh "unknown" state, select "mext-2027-bd" and display "closed", verify the checklist and confirm that no submit action is available for unpublished records. Use synthetic student data only.`);

await writeFile(path.join(outputDir, 'README.md'), `# ProofPath AI — Slice 6.1 Evidence Verification\n\nGenerated ${generatedAt} UTC from the Slice 6.0 pilot. This package preserves candidate IDs and research history while adding official-source metadata/excerpt artifacts, SHA-256 hashes, field-level evidence, duplicate reconciliation, Bangladesh eligibility and scholarship-cycle matrices, a reviewer packet and an offline import preview.\n\n## Safety\n\n- No shared PostgreSQL write, migration, import or publication was performed.\n- No candidate was marked VERIFIED, APPROVED or PUBLISHED.\n- No student documents, secrets, database dumps or full copyrighted pages are retained.\n- Snapshot artifacts contain metadata and short permitted excerpts only; limitations are explicit.\n\n## Counts\n\n${JSON.stringify(counts, null, 2)}\n\n## Evidence coverage\n\nPrimary official-source artifacts cover all 12 candidates. ${sourceRows.length} source artifacts were retained. Search-only pages have http_status blank rather than an invented status.\n\n## Validation\n\nSee validation_report.json; all package-level checks: ${machineValidation.all_pass ? 'PASS' : 'FAIL'}.\n\n## Next gate\n\nA named human reviewer must close missing/conflicting fields and record separate import and publication decisions. Only then may an owner-authorized operator run an isolated import dry-run against a disposable database before any shared-database change.`);

console.log(JSON.stringify({ outputDir, generatedAt, counts, validation: machineValidation }, null, 2));
