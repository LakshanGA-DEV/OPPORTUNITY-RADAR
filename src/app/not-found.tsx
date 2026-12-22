import { EmptyState } from '@/components/ui';

export default function NotFound() {
  return <div className="pt-12"><EmptyState title="This page is not here" href="/opportunities" action="Browse opportunities"><p>The address may be wrong, or the listing may have been removed.</p></EmptyState></div>;
}
