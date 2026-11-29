const SECRET_KEY =
  /password|passwd|secret|token|authorization|cookie|api[_-]?key/i;

export function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        SECRET_KEY.test(key) ? '[redacted]' : redact(entry),
      ]),
    );
  }
  return value;
}

function cell(value) {
  return String(value ?? '—')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ');
}

function status(value) {
  return String(value ?? 'skip').toUpperCase();
}

function checkRows(checks) {
  if (checks.length === 0) return '_None._\n';
  return [
    '| Check | Status | Detail |',
    '|---|---|---|',
    ...checks.map(
      (check) =>
        `| ${cell(check.name)} | ${status(check.status)} | ${cell(check.detail)} |`,
    ),
  ].join('\n');
}

function failureDetails(checks) {
  const failures = checks.filter((check) => check.status === 'fail');
  if (failures.length === 0) return '_None._\n';
  return failures
    .map((failure) => {
      const lines = [`### ${failure.name}`, ''];
      if (failure.consoleErrors?.length) {
        lines.push(
          'Console errors:',
          ...failure.consoleErrors.map((error) => `- ${error}`),
        );
      }
      if (failure.pageErrors?.length) {
        lines.push(
          'Page errors:',
          ...failure.pageErrors.map((error) => `- ${error}`),
        );
      }
      if (failure.failedRequests?.length) {
        lines.push(
          'Failed requests:',
          ...failure.failedRequests.map(
            (request) =>
              `- ${request.method ?? 'GET'} ${request.url} → ${request.status ?? request.error}`,
          ),
        );
      }
      if (failure.error) lines.push(String(failure.error));
      if (failure.detail) lines.push(String(failure.detail));
      return lines.join('\n');
    })
    .join('\n\n');
}

export function buildSummary(context) {
  const routeChecks = (context.routes ?? []).map((route) => ({
    ...route,
    kind: 'route',
    name: `${route.id} (${route.path})`,
  }));
  const apiChecks = context.apiChecks ?? [];
  const edgeChecks = context.edgeChecks ?? [];
  const checks = [...routeChecks, ...apiChecks, ...edgeChecks];
  const counts = checks.reduce(
    (acc, check) => {
      const key = check.status === 'fail' ? 'fail' : check.status === 'skip' ? 'skip' : 'pass';
      acc[key] += 1;
      return acc;
    },
    { pass: 0, fail: 0, skip: 0, total: checks.length },
  );
  const ok = counts.fail === 0;
  const routeTable = routeChecks.length
    ? [
        '| Route | Path | Final path | Status | Heading | Console | Screenshot |',
        '|---|---|---|---|---|---|---|',
        ...routeChecks.map(
          (route) =>
            `| ${cell(route.id)} | ${cell(route.path)} | ${cell(route.finalPath)} | ${status(route.status)} | ${cell(route.heading)} | ${cell(route.consoleErrors?.length ?? 0)} | ${cell(route.screenshot)} |`,
        ),
      ].join('\n')
    : '_None._';

  const markdown = `# Admin staging verification — ${ok ? 'PASS' : 'FAIL'}

- Started: ${context.startedAt}
- Finished: ${context.endedAt}
- Console: ${context.config.adminUrl}
- API: ${context.config.apiUrl}
- Commit: ${context.config.commit ?? 'unknown'}
- Fixture zone: ${context.fixtures?.zone?.name ?? 'missing'}

## Route smoke

${routeTable}

## API and authorization checks

${checkRows(apiChecks)}

## Edge-case evidence

${checkRows(edgeChecks)}

## Failures

${failureDetails(checks)}
`;

  return {
    ok,
    counts,
    markdown,
    checks: redact(checks),
    results: redact(context),
  };
}
