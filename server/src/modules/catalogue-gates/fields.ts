export type CatalogueType = 'universities' | 'programs' | 'scholarships';

// These are the facts returned by the public catalogue endpoints. Empty optional
// fields are omitted from review; populated fields must be reviewed before release.
export const catalogueFields: Record<CatalogueType, { required: readonly string[]; public: readonly string[]; supplemental: readonly string[]; aliases?: Record<string,string> }> = {
  universities: {
    required: ['official_name', 'country_code', 'website_url', 'recognition_status'],
    public: ['official_name', 'country_code', 'website_url', 'city', 'region', 'institution_type', 'description'],
    supplemental: ['recognition_status'],
  },
  programs: {
    required: ['official_title', 'university_id', 'degree_level', 'subject', 'application_url', 'requirements', 'applicant_country_eligibility'],
    public: ['official_title', 'university_id', 'degree_level', 'subject', 'duration_months', 'tuition_amount', 'tuition_currency', 'tuition_period', 'teaching_language', 'application_url', 'entry_year'],
    supplemental: ['requirements', 'applicant_country_eligibility'],
  },
  scholarships: {
    required: ['title', 'organization', 'country_code', 'degree_level', 'funding', 'application_url', 'deadline', 'entry_year', 'applicant_country_eligibility'],
    public: ['title', 'organization', 'country_code', 'degree_level', 'subject', 'summary', 'funding_coverage', 'award_amount', 'award_currency', 'duration_months', 'deadline', 'application_url', 'entry_year'],
    supplemental: ['applicant_country_eligibility'],
    aliases: { funding: 'funding_coverage' },
  },
};

/** Stable representation shared by the review form, ledger and publication gate. */
export function catalogueFieldValue(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value).trim();
  return text.length ? text : null;
}

export function cataloguePublicFields(type: CatalogueType, record: Record<string, unknown>) {
  const fields = catalogueFields[type].public.map(fieldName => ({ fieldName, value: record[fieldName] }));
  for (const [fieldName, column] of Object.entries(catalogueFields[type].aliases ?? {})) {
    fields.push({ fieldName, value: record[column] });
  }
  return fields.flatMap(({ fieldName, value }) => {
    const fieldValue = catalogueFieldValue(value);
    return fieldValue === null ? [] : [{ fieldName, fieldValue }];
  });
}
