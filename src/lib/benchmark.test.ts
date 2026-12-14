import { describe, expect, it } from 'vitest';
import { estimateScenario } from '../components/CompetitorBenchmarkPage';

describe('benchmark scenario calculator', () => {
  it('calculates only from the user-entered assumptions', () => {
    expect(estimateScenario(12, 2, 15, 500)).toEqual({ hoursSaved: 3.6, estimatedValue: 1800 });
  });

  it('clamps negative and out-of-range values without producing a promise', () => {
    expect(estimateScenario(-2, 3, 150, -50)).toEqual({ hoursSaved: 0, estimatedValue: 0 });
  });

  it('treats invalid numeric input as zero', () => {
    expect(estimateScenario(Number.NaN, 2, 10, 500)).toEqual({ hoursSaved: 0, estimatedValue: 0 });
  });
});
