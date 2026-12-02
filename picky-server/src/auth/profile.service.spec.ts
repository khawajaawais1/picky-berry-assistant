import { UnprocessableEntityException } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { SpeciesService } from '../species/species.service';
import { ProfileService } from './profile.service';

function makeService(rowOverrides: Record<string, unknown> = {}) {
  const row = {
    id: 'user-1',
    email: 'picker@example.fi',
    email_verified_at: new Date('2026-10-01T00:00:00Z'),
    nickname: 'Matti',
    role: 'picker',
    privacy_level: 'private',
    background_location: false,
    alert_radius_km: 15,
    quiet_hours_start: 21,
    quiet_hours_end: 7,
    species_interest: ['bilberry'],
    lang: 'en',
    created_at: new Date('2026-10-01T00:00:00Z'),
    ...rowOverrides,
  };
  const query = jest.fn().mockResolvedValue({ rows: [row] });
  const db = { pool: { query } } as unknown as DbService;
  const species = {
    validate: jest.fn().mockResolvedValue(undefined),
  } as unknown as SpeciesService;
  return { service: new ProfileService(db, species), query };
}

describe('ProfileService quiet hours', () => {
  it('returns quiet_hours_start and quiet_hours_end from getProfile', async () => {
    const { service } = makeService({
      quiet_hours_start: 22,
      quiet_hours_end: 8,
    });
    const profile = await service.getProfile('user-1');
    expect(profile.quiet_hours_start).toBe(22);
    expect(profile.quiet_hours_end).toBe(8);
  });

  it('updates quiet hours to a custom window', async () => {
    const { service, query } = makeService({
      quiet_hours_start: 23,
      quiet_hours_end: 6,
    });
    const profile = await service.updateProfile('user-1', {
      quiet_hours_start: 23,
      quiet_hours_end: 6,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('quiet_hours_start = $2, quiet_hours_end = $3'),
      ['user-1', 23, 6],
    );
    expect(profile.quiet_hours_start).toBe(23);
    expect(profile.quiet_hours_end).toBe(6);
  });

  it('allows turning quiet hours off with null/null', async () => {
    const { service, query } = makeService({
      quiet_hours_start: null,
      quiet_hours_end: null,
    });
    const profile = await service.updateProfile('user-1', {
      quiet_hours_start: null,
      quiet_hours_end: null,
    });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('quiet_hours_start = $2, quiet_hours_end = $3'),
      ['user-1', null, null],
    );
    expect(profile.quiet_hours_start).toBeNull();
    expect(profile.quiet_hours_end).toBeNull();
  });

  it.each([
    ['only start provided', { quiet_hours_start: 22 }],
    ['only end provided', { quiet_hours_end: 7 }],
    ['mixed null and hour', { quiet_hours_start: null, quiet_hours_end: 7 }],
    ['equal start and end', { quiet_hours_start: 22, quiet_hours_end: 22 }],
  ])('rejects invalid quiet hours (%s)', async (_label, patch) => {
    const { service, query } = makeService();
    await expect(service.updateProfile('user-1', patch)).rejects.toThrow(
      UnprocessableEntityException,
    );
    expect(query).not.toHaveBeenCalled();
  });
});
