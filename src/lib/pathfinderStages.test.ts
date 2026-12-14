import { describe, expect, it } from 'vitest';
import { pathfinderStageDefinitions } from './pathfinderStages';

describe('Pathfinder stage definitions', () => {
  it('keeps the public overview and authenticated Pathfinder on the same 16-stage sequence', () => {
    expect(pathfinderStageDefinitions).toHaveLength(16);
    expect(pathfinderStageDefinitions.map((stage) => stage.number)).toEqual(Array.from({ length: 16 }, (_, index) => index + 1));
    expect(new Set(pathfinderStageDefinitions.map((stage) => stage.key)).size).toBe(16);
  });

  it('gives every stage a purpose, a planning action and an evidence boundary', () => {
    for (const stage of pathfinderStageDefinitions) {
      expect(stage.objective.trim()).not.toBe('');
      expect(stage.needs.trim()).not.toBe('');
      expect(stage.documents.trim()).not.toBe('');
      expect(stage.route || stage.resource).toBeTruthy();
    }
  });
});
