import { newUuid } from '../uuid';

describe('newUuid', () => {
  it('answers a version-4 UUID', () => {
    expect(newUuid()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('answers a fresh id each time, never the same key twice', () => {
    const ids = new Set(Array.from({ length: 50 }, () => newUuid()));

    expect(ids.size).toBe(50);
  });
});
