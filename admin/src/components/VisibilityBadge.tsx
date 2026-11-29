import { Badge } from './ui';

export function VisibilityBadge({ flags }: { flags?: string[] | null }) {
  const safeFlags = Array.isArray(flags) ? flags : [];
  if (safeFlags.includes('admin_hidden')) {
    return <Badge tone="bad">Admin hidden</Badge>;
  }
  if (safeFlags.length > 0) return <Badge tone="warn">Flagged</Badge>;
  return <Badge tone="good">Visible</Badge>;
}