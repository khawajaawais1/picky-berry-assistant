import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VisibilityBadge } from '../VisibilityBadge';

describe('VisibilityBadge', () => {
  it('labels an admin-hidden report', () => {
    render(<VisibilityBadge flags={['admin_hidden']} />);
    expect(screen.getByText('Admin hidden')).toBeInTheDocument();
  });

  it('labels another moderation flag as flagged', () => {
    render(<VisibilityBadge flags={['duplicate_day']} />);
    expect(screen.getByText('Flagged')).toBeInTheDocument();
  });

  it('labels a report with no flags as visible', () => {
    render(<VisibilityBadge flags={[]} />);
    expect(screen.getByText('Visible')).toBeInTheDocument();
  });

  it('treats a missing flags field from an older API as visible', () => {
    render(<VisibilityBadge flags={undefined} />);
    expect(screen.getByText('Visible')).toBeInTheDocument();
  });
});