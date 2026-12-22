import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { requireAdmin } from '@/server/session';

export const metadata: Metadata = { title: 'Admin', robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireAdmin();
  return <><nav aria-label="Admin" className="scroll-x mt-4 flex gap-1 whitespace-nowrap border-b border-line">{[['/admin', 'Overview'], ['/admin/listings', 'Listings'], ['/admin/moderation', 'Moderation'], ['/admin/duplicates', 'Duplicates'], ['/admin/sources', 'Sources'], ['/admin/categories', 'Categories'], ['/admin/logs', 'Logs']].map(([h, l]) => <Link key={h} className="nav-link" href={h!}>{l}</Link>)}</nav>{children}</>;
}
