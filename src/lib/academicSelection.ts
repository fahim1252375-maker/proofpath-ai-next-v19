export type AcademicSelectionField =
  | 'savedUniversities' | 'savedPrograms'
  | 'compareUniversities' | 'comparePrograms' | 'compareScholarships'
  | 'previewCompareUniversities' | 'previewComparePrograms' | 'previewCompareScholarships';
export type AcademicSelection = Record<AcademicSelectionField, string[]>;
type StoredSelections = { version: 1; users: Record<string, Partial<AcademicSelection>> };
export const ACADEMIC_SELECTION_STORAGE_KEY = 'proofpath.academic-selection.v1';
const fields: AcademicSelectionField[] = ['savedUniversities','savedPrograms','compareUniversities','comparePrograms','compareScholarships','previewCompareUniversities','previewComparePrograms','previewCompareScholarships'];
const emptySelection = (): AcademicSelection => ({ savedUniversities: [], savedPrograms: [], compareUniversities: [], comparePrograms: [], compareScholarships: [], previewCompareUniversities: [], previewComparePrograms: [], previewCompareScholarships: [] });

function validIds(value: unknown, limit = 200): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0 && item.length <= 160))].slice(0, limit);
}
function parse(storage: Pick<Storage, 'getItem'>): StoredSelections {
  try {
    const value = JSON.parse(storage.getItem(ACADEMIC_SELECTION_STORAGE_KEY) ?? 'null') as Partial<StoredSelections> | null;
    return value?.version === 1 && value.users && typeof value.users === 'object' ? { version: 1, users: value.users } : { version: 1, users: {} };
  } catch { return { version: 1, users: {} }; }
}
export function readAcademicSelection(userId: string | null | undefined, storage: Pick<Storage, 'getItem'>): AcademicSelection {
  if (!userId) return emptySelection();
  const stored = parse(storage).users[userId] ?? {};
  return Object.fromEntries(fields.map((field) => [field, validIds(stored[field], field.startsWith('compare') || field.startsWith('previewCompare') ? 4 : 200)])) as AcademicSelection;
}
export function toggleAcademicId(userId: string, field: AcademicSelectionField, id: string, storage: Pick<Storage, 'getItem' | 'setItem'>) {
  const stored = parse(storage);
  const current = readAcademicSelection(userId, storage);
  const list = current[field];
  const present = list.includes(id);
  if (!present && (field.startsWith('compare') || field.startsWith('previewCompare')) && list.length >= 4) {
    return { added: false, limitReached: true, selection: current };
  }
  const next = { ...current, [field]: present ? list.filter((item) => item !== id) : [...list, id] };
  stored.users[userId] = next;
  storage.setItem(ACADEMIC_SELECTION_STORAGE_KEY, JSON.stringify(stored));
  return { added: !present, limitReached: false, selection: next };
}
export function clearAcademicIds(userId: string, field: AcademicSelectionField, storage: Pick<Storage, 'getItem' | 'setItem'>) {
  const stored = parse(storage);
  const next = { ...readAcademicSelection(userId, storage), [field]: [] };
  stored.users[userId] = next;
  storage.setItem(ACADEMIC_SELECTION_STORAGE_KEY, JSON.stringify(stored));
  return next;
}

export function replaceAcademicIds(userId: string, field: AcademicSelectionField, ids: unknown, storage: Pick<Storage, 'getItem' | 'setItem'>) {
  const stored = parse(storage);
  const current = readAcademicSelection(userId, storage);
  const limit = field.startsWith('compare') || field.startsWith('previewCompare') ? 4 : 200;
  const next = { ...current, [field]: validIds(ids, limit) };
  stored.users[userId] = next;
  storage.setItem(ACADEMIC_SELECTION_STORAGE_KEY, JSON.stringify(stored));
  return next;
}
