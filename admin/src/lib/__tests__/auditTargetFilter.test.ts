import { describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import { isUnsupportedTargetFilter } from '../auditTargetFilter';

describe('isUnsupportedTargetFilter', () => {
  it('recognises the older API rejecting target_id', () => {
    expect(
      isUnsupportedTargetFilter(
        new ApiError(
          422,
          'VALIDATION_ERROR',
          'property target_id should not exist',
        ),
      ),
    ).toBe(true);
  });

  it('leaves other validation failures and server errors as errors', () => {
    expect(
      isUnsupportedTargetFilter(
        new ApiError(
          422,
          'VALIDATION_ERROR',
          'property days must be one of 7, 30, 90',
        ),
      ),
    ).toBe(false);
    expect(
      isUnsupportedTargetFilter(new ApiError(500, 'INTERNAL', 'boom')),
    ).toBe(false);
    expect(isUnsupportedTargetFilter(null)).toBe(false);
    expect(isUnsupportedTargetFilter(new Error('target_id'))).toBe(false);
  });
});
