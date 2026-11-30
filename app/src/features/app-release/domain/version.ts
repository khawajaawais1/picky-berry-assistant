/** A version the app can compare: three numeric parts, nothing else. */
export type VersionParts = readonly [number, number, number];

const VERSION = /^(\d+)\.(\d+)\.(\d+)$/;

/**
 * Reads a release version. Anything else is `null`, never a guess: a build number, a store's
 * `v` prefix or a tagged prerelease is not a version this comparison can order.
 */
export function parseVersion(value: string): VersionParts | null {
  const match = VERSION.exec(value);
  if (!match) return null;

  return [Number(match[1]), Number(match[2]), Number(match[3])] as const;
}

/**
 * Whether `current` is older than `minimum`.
 *
 * An unreadable version on either side answers `false`: the launch check is a protection, and
 * a value it cannot read must leave the app usable rather than lock a picker out. The server
 * applies the same rule to its own configuration.
 */
export function isVersionBelow(current: string, minimum: string): boolean {
  const currentParts = parseVersion(current);
  const minimumParts = parseVersion(minimum);

  if (currentParts === null || minimumParts === null) return false;

  for (let index = 0; index < 3; index += 1) {
    if (currentParts[index] !== minimumParts[index]) {
      return currentParts[index]! < minimumParts[index]!;
    }
  }

  return false;
}
