export type FieldEvidenceBinding = {
  field_name: string;
  field_value?: string | null;
  source_id?: string | null;
  verification_status: string;
  checked_at?: string | Date | null;
};

export type ApprovedFieldBinding = { sourceId: string; fieldValue: string };

/** An approval must cover this record's current value and the same source as its evidence. */
export function requiredFieldEvidenceIsBound(
  fields: Array<{ fieldName: string; fieldValue: string }>,
  evidence: FieldEvidenceBinding[],
  recordSourceIds: Set<string>,
  approvals: Map<string, ApprovedFieldBinding>,
): boolean {
  return fields.every(({ fieldName, fieldValue }) => {
    const approval = approvals.get(fieldName);
    return Boolean(approval && approval.fieldValue === fieldValue && recordSourceIds.has(approval.sourceId)
      && evidence.some(row => row.field_name === fieldName && row.field_value === fieldValue
        && row.source_id === approval.sourceId && row.verification_status === 'officially_verified'
        && Boolean(row.checked_at)));
  });
}
