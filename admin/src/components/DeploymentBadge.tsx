import {
  environmentLabel,
  shortBuildSha,
  type AppEnvironment,
} from '../lib/environment';

export function EnvironmentPill({
  environment,
}: {
  environment: AppEnvironment;
}) {
  return (
    <span className={`environment-pill env-${environment}`}>
      {environmentLabel(environment)}
    </span>
  );
}

export function DeploymentBadge({
  environment,
  apiOrigin,
  buildSha,
  apiVersion,
  apiBuildSha = null,
  apiLoading = false,
  apiAvailable = true,
}: {
  environment: AppEnvironment;
  apiOrigin: string;
  buildSha: string;
  apiVersion: string | null;
  apiBuildSha?: string | null;
  apiLoading?: boolean;
  apiAvailable?: boolean;
}) {
  const label = environmentLabel(environment);
  const apiText = apiVersion
    ? `API v${apiVersion}`
    : apiLoading
      ? 'API …'
      : apiAvailable
        ? 'API version —'
        : 'API unavailable';
  const detail = [
    `Target: ${label}`,
    `API origin: ${apiOrigin}`,
    `Console build: ${buildSha}`,
    `API version: ${apiVersion ?? 'not reported'}`,
    `API build: ${apiBuildSha ?? 'not reported'}`,
  ].join('\n');

  return (
    <div
      className="deployment-badge"
      aria-label={`Target environment: ${label}`}
      title={detail}
    >
      <EnvironmentPill environment={environment} />
      <span
        className="deployment-meta mono small"
        title={`Console build ${buildSha}`}
      >
        build {shortBuildSha(buildSha)}
      </span>
      <span className="deployment-meta mono small">
        {apiText}
        {apiBuildSha ? ` · ${shortBuildSha(apiBuildSha)}` : ''}
      </span>
    </div>
  );
}
