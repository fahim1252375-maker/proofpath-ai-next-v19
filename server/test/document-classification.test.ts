import { describe, expect, it } from 'vitest';
import { suggestDocumentType } from '../src/modules/documents/classification.js';

describe('review-only document type hints',()=>{
  it('suggests a type from OCR text without asserting verification',()=>{
    expect(suggestDocumentType('IELTS Test Report Form Test Report Form')).toMatchObject({type:'english_test_result',verified:false,method:'bounded_keyword_heuristic'});
  });
  it('returns unknown when no supported signals are present',()=>{
    expect(suggestDocumentType('Synthetic content without document clues')).toMatchObject({type:'unknown',matchedSignals:[],verified:false});
  });
});
