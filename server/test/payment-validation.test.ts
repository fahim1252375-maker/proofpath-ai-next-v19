import { describe, expect, it } from 'vitest';
import { matchesPendingPayment } from '../src/modules/commercial/payment-routes.js';

const expected={transactionReference:'pp_1234567890abcdef',validationId:'validation-123',amount:'12.50',currency:'BDT',expiresAt:'2027-01-01T00:00:00.000Z'};
const valid={valid:true,status:'VALID' as const,transactionId:expected.transactionReference,validationId:expected.validationId,amount:'12.5',currency:'BDT'};
describe('payment callback validation gates',()=>{
  it('accepts equivalent decimal formatting only when all server-side identifiers match',()=>{
    expect(matchesPendingPayment(expected,valid,Date.parse('2026-12-31T00:00:00Z'))).toBe(true);
    expect(matchesPendingPayment(expected,{...valid,transactionId:'another-transaction'},Date.parse('2026-12-31T00:00:00Z'))).toBe(false);
    expect(matchesPendingPayment(expected,{...valid,validationId:'another-validation'},Date.parse('2026-12-31T00:00:00Z'))).toBe(false);
  });
  it('rejects amount, currency, invalid provider status and expired session mismatch',()=>{
    expect(matchesPendingPayment(expected,{...valid,amount:'12.49'},Date.parse('2026-12-31T00:00:00Z'))).toBe(false);
    expect(matchesPendingPayment(expected,{...valid,currency:'USD'},Date.parse('2026-12-31T00:00:00Z'))).toBe(false);
    expect(matchesPendingPayment(expected,{...valid,valid:false},Date.parse('2026-12-31T00:00:00Z'))).toBe(false);
    expect(matchesPendingPayment(expected,valid,Date.parse('2027-01-02T00:00:00Z'))).toBe(false);
  });
});
