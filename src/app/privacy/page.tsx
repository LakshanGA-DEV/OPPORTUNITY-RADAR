import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/ui';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <>
      <PageHeader title="Privacy">What this app stores and who can see it.</PageHeader>
      <div className="grid max-w-[68ch] gap-7">
        <section><h2>What is stored</h2><p className="mt-2">Your name, email and a hashed password; the profile details you choose to add; and your saved listings, saved searches, applications, notes, checklists and reminders. Sign-in sessions also record the browser and network address they came from.</p></section>
        <section><h2>Who can see it</h2><p className="mt-2">Only you can see your profile, notes and applications through the app. The database itself restricts each request to your own rows. Whoever runs this installation has access to the server and its database. Administrators of listings do not see your applications in the admin area.</p></section>
        <section><h2>Cookies</h2><p className="mt-2">One cookie keeps you signed in and one remembers your theme. There are no analytics, advertising or tracking cookies.</p></section>
        <section><h2>Your choices</h2><p className="mt-2">You can edit, download or permanently delete your data from <Link className="link" href="/profile">your profile</Link>. Suggestions and reports you sent stay, with your name removed.</p></section>
      </div>
    </>
  );
}
