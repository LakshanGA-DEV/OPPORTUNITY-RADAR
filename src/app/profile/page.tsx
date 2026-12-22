import type { Metadata } from 'next';
import { AccountControls, ProfileForm } from '@/components/profile-form';
import { PageHeader } from '@/components/ui';
import type { ProfileRequest } from '@/contracts';
import { requireViewer } from '@/server/session';
import { getProfile } from '@/server/student';

export const metadata: Metadata = { title: 'Profile' };

export default async function ProfilePage() {
  const viewer = await requireViewer('/profile');
  const { profile } = await getProfile(viewer.id);
  const { userId: _u, createdAt: _c, updatedAt: _d, ...fields } = profile;
  // Intl lists India as Asia/Calcutta in some versions, so the stored value is always included.
  const timezones = [...new Set([profile.timezone, 'Asia/Kolkata', 'UTC', ...Intl.supportedValuesOf('timeZone')])].sort();
  return (
    <>
      <PageHeader title="Profile">Signed in as {viewer.email}.</PageHeader>
      <ProfileForm initial={{ ...fields, name: viewer.name } as ProfileRequest} timezones={timezones} />
      <section className="mt-14 border-t border-line pt-7" aria-labelledby="account"><h2 id="account" className="mb-4">Your account</h2><AccountControls /></section>
    </>
  );
}
