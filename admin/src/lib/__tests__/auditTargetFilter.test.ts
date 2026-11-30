import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { ApiError } from '../../api/client';
import {
  isUnsupportedTargetFilter,
  resetAuditTargetFilterMode,
  useAuditTargetFilter,
} from '../auditTargetFilter';

function validationError(message: string): ApiError {
  return new ApiError(422, 'VALIDATION_ERROR', message);
}

describe('isUnsupportedTargetFilter', () => {
  it('recognises the older API rejecting target_id as an unknown property', () => {
    expect(
      isUnsupportedTargetFilter(
        validationError('property target_id should not exist'),
      ),
    ).toBe(true);
  });

  it('recognises the clause among other rejected properties', () => {
    expect(
      isUnsupportedTargetFilter(
        validationError(
          'property days must be one of 7, 30, 90, property target_id should not exist',
        ),
      ),
    ).toBe(true);
  });

  it('leaves validation errors that merely mention target_id as errors', () => {
    for (const message of [
      'target_id must be a UUID',
      'target_id should not be empty',
      'property target_id is required',
      'property target_ids should not exist',
    ]) {
      expect(isUnsupportedTargetFilter(validationError(message))).toBe(false);
    }
  });

  it('requires the older API status and code', () => {
    const message = 'property target_id should not exist';
    expect(
      isUnsupportedTargetFilter(
        new ApiError(400, 'VALIDATION_ERROR', message),
      ),
    ).toBe(false);
    expect(
      isUnsupportedTargetFilter(new ApiError(422, 'UNSUPPORTED', message)),
    ).toBe(false);
    expect(
      isUnsupportedTargetFilter(new ApiError(500, 'INTERNAL', message)),
    ).toBe(false);
    expect(isUnsupportedTargetFilter(null)).toBe(false);
    expect(isUnsupportedTargetFilter(new Error(message))).toBe(false);
  });
});

describe('useAuditTargetFilter', () => {
  const unsupported = validationError(
    'property target_id should not exist',
  );

  beforeEach(() => {
    resetAuditTargetFilterMode();
  });

  it('starts in fallback when the shared cache already found the older API', () => {
    const first = renderHook(() => useAuditTargetFilter());
    act(() => {
      first.result.current.reportUnsupported(unsupported);
    });
    expect(first.result.current.fallback).toBe(true);

    const later = renderHook(() => useAuditTargetFilter());
    expect(later.result.current.fallback).toBe(true);
  });

  it('switches every mounted instance even when the cache is already fallback', () => {
    const first = renderHook(() => useAuditTargetFilter());
    const second = renderHook(() => useAuditTargetFilter());
    expect(first.result.current.fallback).toBe(false);
    expect(second.result.current.fallback).toBe(false);

    // The first instance discovers the older API and caches it.
    act(() => {
      first.result.current.reportUnsupported(unsupported);
    });
    expect(first.result.current.fallback).toBe(true);
    expect(second.result.current.fallback).toBe(false);

    // The second instance has its own 422; the shared cache must not make it
    // ignore the answer and keep asking for target_id.
    act(() => {
      second.result.current.reportUnsupported(unsupported);
    });
    expect(second.result.current.fallback).toBe(true);
  });

  it('does not fall back for a validation error that only mentions target_id', () => {
    const { result } = renderHook(() => useAuditTargetFilter());

    act(() => {
      result.current.reportUnsupported(
        validationError('target_id must be a UUID'),
      );
    });

    expect(result.current.fallback).toBe(false);
    // The capability stays unknown, so a fresh hook still probes the API.
    const later = renderHook(() => useAuditTargetFilter());
    expect(later.result.current.fallback).toBe(false);
  });
});
