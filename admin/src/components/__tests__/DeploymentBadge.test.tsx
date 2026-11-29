import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DeploymentBadge } from '../DeploymentBadge';

describe('DeploymentBadge', () => {
  it('shows the derived environment, console build and API version', () => {
    render(
      <DeploymentBadge
        environment="production"
        apiOrigin="https://picky-berry-assistant.vercel.app"
        buildSha="1bb7cb7d2f6e"
        apiVersion="1.0.0"
      />,
    );

    expect(screen.getByText('Production')).toBeInTheDocument();
    expect(screen.getByText('build 1bb7cb7')).toBeInTheDocument();
    expect(screen.getByText('API v1.0.0')).toBeInTheDocument();
    expect(
      screen.getByLabelText('Target environment: Production'),
    ).toHaveAttribute(
      'title',
      expect.stringContaining(
        'API origin: https://picky-berry-assistant.vercel.app',
      ),
    );
  });

  it('shows an unavailable API without inventing a version', () => {
    render(
      <DeploymentBadge
        environment="staging"
        apiOrigin="https://api.staging.picky.fi"
        buildSha="unknown"
        apiVersion={null}
        apiAvailable={false}
      />,
    );

    expect(screen.getByText('Staging')).toBeInTheDocument();
    expect(screen.getByText('API unavailable')).toBeInTheDocument();
  });
});
