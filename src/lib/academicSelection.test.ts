import { describe, expect, it } from 'vitest';
import { readAcademicSelection, replaceAcademicIds, toggleAcademicId, type AcademicSelection } from './academicSelection';

function storage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe('academic selection storage', () => {
  it('replaces account shortlist IDs without changing comparison state or another account', () => {
    const local = storage();
    const first = 'student-one';
    const second = 'student-two';
    const comparisonId = 'comparison-university';
    toggleAcademicId(first, 'compareUniversities', comparisonId, local);
    replaceAcademicIds(first, 'savedUniversities', ['published-university', 'published-university'], local);
    replaceAcademicIds(second, 'savedUniversities', ['other-student-university'], local);

    const firstSelection: AcademicSelection = readAcademicSelection(first, local);
    expect(firstSelection.savedUniversities).toEqual(['published-university']);
    expect(firstSelection.compareUniversities).toEqual([comparisonId]);
    expect(readAcademicSelection(second, local).savedUniversities).toEqual(['other-student-university']);
  });

  it('limits comparison IDs to four while preserving valid shortlist IDs', () => {
    const local = storage();
    const ids = ['one', 'two', 'three', 'four', 'five'];
    replaceAcademicIds('student', 'comparePrograms', ids, local);
    replaceAcademicIds('student', 'savedPrograms', ids, local);
    expect(readAcademicSelection('student', local).comparePrograms).toEqual(ids.slice(0, 4));
    expect(readAcademicSelection('student', local).savedPrograms).toEqual(ids);
  });
});
