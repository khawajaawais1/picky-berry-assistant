/** Resolve the API base used by the standalone verification CLIs. */
export function apiBaseFromEnvironment(env = process.env) {
  const explicit = env.API_BASE_URL?.trim() || env.VERIFY_API_URL?.trim();
  if (explicit) return explicit.replace(/\/+$/, '');
  const health = env.API_HEALTH_URL?.trim();
  if (health) {
    const url = new URL(health);
    url.pathname = url.pathname.replace(/\/health$/, '');
    return url.href.replace(/\/+$/, '');
  }
  return 'http://localhost:3000/api/v1';
}
