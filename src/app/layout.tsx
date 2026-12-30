import type { Metadata, Viewport } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ThemeSwitch } from '@/components/actions';
import { NavLinks } from '@/components/nav';
import { getViewer } from '@/server/session';
import { siteUrl } from '@/server/calendar';
import { dueReminders } from '@/server/student';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: 'Opportunity Radar', template: '%s | Opportunity Radar' },
  description: 'Internships, hackathons, research and developer programs for students in India and beyond, each linked to the page it was checked against.',
};
export const viewport: Viewport = { themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f3eff8' }, { color: '#1d1526' }] };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const chosen = (await cookies()).get('theme')?.value;
  const theme = chosen === 'light' || chosen === 'system' ? chosen : 'dark';
  const viewer = await getViewer().catch(() => null);
  const due = viewer ? (await dueReminders(viewer.id).catch(() => [])).length : 0;
  return (
    <html lang="en" data-theme={theme}>
      <body className="flex flex-col">
        <a className="skip" href="#main">Skip to content</a>
        <header className="border-b border-line">
          <div className="shell flex min-h-16 flex-wrap items-center justify-between gap-x-6">
            <Link href="/" className="flex min-h-11 items-center gap-2.5 font-display text-lg font-bold no-underline">
              <svg width="28" height="28" viewBox="0 0 32 32" aria-hidden="true"><g fill="none" stroke="var(--signal)" strokeWidth="2.400" strokeLinecap="round"><path d="M4 26a16 16 0 0 1 16-16" /><path d="M4 26a22 22 0 0 1 22-20" opacity=".5" /></g><circle cx="22" cy="18" r="3.800" fill="var(--signal)" /><circle cx="5" cy="26.500" r="2.200" fill="var(--clear)" /></svg>
              Opportunity Radar
            </Link>
            <NavLinks signedIn={!!viewer} isAdmin={viewer?.isAdmin ?? false} due={due} />
          </div>
        </header>
        <main id="main" tabIndex={-1} className="shell flex-1 pb-20 outline-none">{children}</main>
        <footer className="border-t border-line py-8 text-muted">
          <div className="shell flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
            <p className="max-w-[58ch]">Always confirm details on the official page before you apply. Listings can change after we check them.</p>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2"><Link className="link" href="/sources">Sources</Link><Link className="link" href="/submit">Suggest an opportunity</Link><Link className="link" href="/privacy">Privacy</Link><a className="link" href="/landing.html">Showcase</a><ThemeSwitch initial={theme} /></div>
          </div>
        </footer>
      </body>
    </html>
  );
}
