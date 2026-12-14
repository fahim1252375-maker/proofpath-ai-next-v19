export type DocumentTypeSuggestion={type:'passport'|'academic_transcript'|'certificate'|'english_test_result'|'financial_document'|'visa_document'|'offer_letter'|'unknown';matchedSignals:string[];verified:false;method:'bounded_keyword_heuristic'};
const patterns:Array<[DocumentTypeSuggestion['type'],RegExp[]]>=[
  ['passport',[/\bpassport\b/i,/passport number/i,/nationality/i]],
  ['academic_transcript',[/\btranscript\b/i,/grade point average|\bgpa\b/i,/course code/i]],
  ['certificate',[/\bcertificate\b/i,/certifies that/i,/has been awarded/i]],
  ['english_test_result',[/\bielts\b/i,/\btoefl\b/i,/\bpte academic\b/i,/test report form/i]],
  ['financial_document',[/bank statement/i,/account balance/i,/financial institution/i]],
  ['visa_document',[/\bvisa\b/i,/immigration authority/i,/residence permit/i]],
  ['offer_letter',[/\boffer of admission\b/i,/\badmission offer\b/i,/letter of acceptance/i]],
];
/** Candidate hints are uncalibrated and never assert authenticity or official verification. */
export function suggestDocumentType(text:string):DocumentTypeSuggestion {
  const ranked=patterns.map(([type,signals])=>({type,matchedSignals:signals.filter(pattern=>pattern.test(text)).map(pattern=>pattern.source)})).sort((a,b)=>b.matchedSignals.length-a.matchedSignals.length);
  const best=ranked[0];
  return best&&best.matchedSignals.length?{...best,verified:false,method:'bounded_keyword_heuristic'}:{type:'unknown',matchedSignals:[],verified:false,method:'bounded_keyword_heuristic'};
}
