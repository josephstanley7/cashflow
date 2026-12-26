import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { debtPayment, nextOccurrence } from '../src/planning.ts';

describe('financial planning', () => {
  it('keeps the original day after a short month', () => {
    assert.equal(nextOccurrence('2027-01-31', 1, 31), '2027-02-28');
    assert.equal(nextOccurrence('2027-02-28', 1, 31), '2027-03-31');
    assert.equal(nextOccurrence('2028-01-31', 1, 31), '2028-02-29');
    assert.equal(nextOccurrence('2026-12-15', 3, 15), '2027-03-15');
  });

  it('allocates a partial payment to fixed interest first', () => {
    assert.deepEqual(debtPayment(10000, 1000, 'once', 4000), {
      paid: 4000, principalRemaining: 7000, interestRemaining: 0,
    });
    assert.deepEqual(debtPayment(10000, 1000, 'per_repayment', 4000), {
      paid: 4000, principalRemaining: 7000, interestRemaining: 1000,
    });
  });

  it('settles the final principal and rejects invalid payments', () => {
    assert.deepEqual(debtPayment(10000, 1000, 'per_repayment'), {
      paid: 11000, principalRemaining: 0, interestRemaining: 0,
    });
    assert.equal(debtPayment(10000, 1000, 'once', 1000), null);
    assert.equal(debtPayment(10000, 1000, 'once', 11001), null);
    assert.equal(debtPayment(10000, 1000, 'once', 1.5), null);
  });
});
