import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Availability, Verification } from '@/lib/taxonomy';

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-10">
      <div className="max-w-[62ch]"><h1>{title}</h1>{children && <div className="mt-3 text-muted">{children}</div>}</div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, children, href, action }: { title: string; children: ReactNode; href?: string; action?: string }) {
  return (
    <div className="panel max-w-[60ch] !p-8"><h2>{title}</h2><div className="mt-2 text-muted">{children}</div>{href && action && <Link className="btn btn-primary mt-5" href={href}>{action}</Link>}</div>
  );
}

export function TrustTag({ trust, stale }: { trust: Verification; stale: boolean }) {
  if (trust === 'verified') return <span className="tag tag-clear">Verified</span>;
  if (trust === 'community_submitted') return <span className="tag tag-signal">Community submitted</span>;
  return <span className="tag tag-signal">{stale ? 'Due for re-checking' : 'Needs verification'}</span>;
}

export function AvailabilityTag({ value }: { value: Availability }) {
  if (value === 'open') return null;
  const label = { upcoming: 'Opens later', unconfirmed: 'Opening not confirmed', closed: 'Closed', expired: 'Expired' }[value];
  return <span className={`tag ${value === 'closed' || value === 'expired' ? 'tag-alert' : ''}`}>{label}</span>;
}

export const External = ({ href, children, className = 'link' }: { href: string; children: ReactNode; className?: string }) => (
  <a href={href} className={className} target="_blank" rel="noopener noreferrer nofollow">{children}<span className="sr-only"> (opens in a new tab)</span></a>
);

export const HEALTH: Record<string, [string, string]> = { healthy: ['Working', 'tag-clear'], degraded: ['Had a problem', 'tag-signal'], failing: ['Failing', 'tag-alert'], never_synced: ['Not read yet', ''] };
