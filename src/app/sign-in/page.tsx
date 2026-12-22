import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth-form';
import { PageHeader } from '@/components/ui';
import { localPath } from '@/lib/local-path';
import { getViewer } from '@/server/session';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = localPath((await searchParams).next, '/discover');
  if (await getViewer()) redirect(next);
  return <><PageHeader title="Sign in">Save listings, track applications and see what fits you.</PageHeader><AuthForm mode="sign-in" next={next} /></>;
}
