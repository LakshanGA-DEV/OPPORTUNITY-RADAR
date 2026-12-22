import 'server-only';
import { cache } from 'react';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { auth } from './auth';

export type Viewer = { id: string; name: string; email: string; isAdmin: boolean };

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const result = await auth().api.getSession({ headers: await headers() });
  if (!result) return null;
  const { id, name, email, role } = result.user as typeof result.user & { role?: string | null };
  return { id, name, email, isAdmin: role === 'admin' };
});

export async function requireViewer(returnTo: string): Promise<Viewer> {
  return (await getViewer()) ?? redirect(`/sign-in?next=${encodeURIComponent(returnTo)}`);
}

/** Non-administrators see an ordinary "not found" page, so the area is not advertised to them. */
export async function requireAdmin(): Promise<Viewer> {
  const viewer = await getViewer();
  if (!viewer?.isAdmin) notFound();
  return viewer;
}
