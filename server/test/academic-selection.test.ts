import { describe, expect, it } from 'vitest';
import { ACADEMIC_SELECTION_STORAGE_KEY, clearAcademicIds, readAcademicSelection, toggleAcademicId } from '../../src/lib/academicSelection.js';

class MemoryStorage {
  private values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
}

describe('account-scoped academic shortlist and comparisons', () => {
  it('keeps saved records isolated by account and persists changes', () => {
    const storage = new MemoryStorage();
    toggleAcademicId('student-a', 'savedUniversities', 'university-1', storage);
    toggleAcademicId('student-a', 'savedPrograms', 'program-1', storage);
    expect(readAcademicSelection('student-a', storage).savedUniversities).toEqual(['university-1']);
    expect(readAcademicSelection('student-b', storage).savedUniversities).toEqual([]);
    expect(storage.getItem(ACADEMIC_SELECTION_STORAGE_KEY)).toContain('"version":1');
  });

  it('limits comparisons to four, supports removal, and can clear a category', () => {
    const storage = new MemoryStorage();
    for (const id of ['one', 'two', 'three', 'four']) {
      expect(toggleAcademicId('student-a', 'comparePrograms', id, storage).limitReached).toBe(false);
    }
    expect(toggleAcademicId('student-a', 'comparePrograms', 'five', storage).limitReached).toBe(true);
    expect(toggleAcademicId('student-a', 'comparePrograms', 'two', storage).added).toBe(false);
    expect(readAcademicSelection('student-a', storage).comparePrograms).toEqual(['one', 'three', 'four']);
    expect(clearAcademicIds('student-a', 'comparePrograms', storage).comparePrograms).toEqual([]);
  });
});
