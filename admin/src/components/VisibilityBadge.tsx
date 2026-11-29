import { Badge } from './ui';

export function VisibilityBadge({ flags }: { flags: string[] }) {
  if (flags.includes('admin_hidden')) {
    return <Badge tone="bad">Admin hidden</Badge>;
  }
  if (flags.length > 0) return <Badge tone="warn">Flagged</Badge>;
  return <Badge tone="good">Visible</Badge>;
}