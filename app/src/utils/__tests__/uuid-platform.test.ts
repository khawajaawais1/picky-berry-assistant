import { newUuid } from '../uuid';

// Hoisted above the import by babel-jest: `newUuid` reads the platform's `randomUUID`.
jest.mock('expo-crypto', () => ({ randomUUID: () => 'platform-provided-uuid' }));

describe('newUuid with a platform that answers', () => {
  it('uses the platform id rather than building one', () => {
    expect(newUuid()).toBe('platform-provided-uuid');
  });
});
