export type FieldEvidenceBinding = {
  field_name: string;
  source_id?: string | null;
  verification_status: string;
  checked_at?: string | Date | null;
};

/**
 * A verified claim must cite a source attached to the same catalogue record.
 * The foreign key on source_id alone is not enough: it does not prove that the
 * source belongs to this university, programme, or award.
 */
export function requiredFieldEvidenceIsBound(
  requiredFields: string[],
  evidence: FieldEvidenceBinding[],
  recordSourceIds: Set<string>,
  approvedFields: Set<string>,
): boolean {
  return requiredFields.every((field) => approvedFields.has(field)
    && evidence.some((row) => row.field_name === field
      && row.verification_status === 'officially_verified'
      && Boolean(row.checked_at)
      && Boolean(row.source_id && recordSourceIds.has(row.source_id))));
}
