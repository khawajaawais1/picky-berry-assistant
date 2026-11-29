import { describe, expect, it } from 'vitest';
import {
  PRODUCTION_CONFIRMATION,
  requiresProductionConfirmation,
  resolveApiOrigin,
  resolveEnvironment,
  shortBuildSha,
} from '../environment';

describe('environment derivation', () => {
  it('classifies loopback and private origins as local', () => {
    expect(resolveEnvironment('http://localhost:3000/api/v1')).toBe('local');
    expect(resolveEnvironment('http://127.0.0.1:4173/api/v1')).toBe('local');
    expect(resolveEnvironment('http://192.168.1.20:3000/api/v1')).toBe('local');
    expect(resolveEnvironment('/api/v1', 'http://localhost:4173')).toBe('local');
  });

  it('classifies staging markers and preview hosts as staging', () => {
    expect(resolveEnvironment('https://api.staging.picky.fi/api/v1')).toBe(
      'staging',
    );
    expect(resolveEnvironment('https://picky-api-stage.vercel.app/api/v1')).toBe(
      'staging',
    );
    expect(
      resolveEnvironment('https://picky-api-git-feature.vercel.app/api/v1'),
    ).toBe('staging');
  });

  it('fails closed to production for an unknown deployed host', () => {
    expect(
      resolveEnvironment('https://picky-berry-assistant.vercel.app/api/v1'),
    ).toBe('production');
    expect(resolveEnvironment('https://api.picky.fi/api/v1')).toBe('production');
  });

  it('resolves the API origin for relative builds', () => {
    expect(resolveApiOrigin('/api/v1', 'https://admin.picky.fi')).toBe(
      'https://admin.picky.fi',
    );
    expect(
      resolveApiOrigin('https://api.example.com/api/v1', 'https://admin.picky.fi'),
    ).toBe('https://api.example.com');
  });

  it('only requires the production phrase for destructive production actions', () => {
    expect(requiresProductionConfirmation(true, 'production')).toBe(true);
    expect(requiresProductionConfirmation(false, 'production')).toBe(false);
    expect(requiresProductionConfirmation(true, 'staging')).toBe(false);
    expect(PRODUCTION_CONFIRMATION).toBe('production');
  });

  it('shortens a build SHA for display', () => {
    expect(shortBuildSha('1bb7cb7d2f6e')).toBe('1bb7cb7');
    expect(shortBuildSha('1bb7cb7d2f6e-dirty')).toBe('1bb7cb7-dirty');
    expect(shortBuildSha('unknown')).toBe('unknown');
    expect(shortBuildSha('')).toBe('unknown');
  });
});
