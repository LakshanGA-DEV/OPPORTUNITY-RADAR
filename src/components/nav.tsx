'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Button } from './button';

export function NavLinks({ signedIn, isAdmin, due }: { signedIn: boolean; isAdmin: boolean; due: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const links: [string, string][] = [['/discover', 'Discover'], ['/opportunities', 'All opportunities'], ['/saved', 'Saved'], ['/tracker', 'Tracker'], ['/calendar', 'Calendar']];
  if (isAdmin) links.push(['/admin', 'Admin']);
  links.push(signedIn ? ['/profile', 'Profile'] : ['/sign-in', 'Sign in']);
  return (
    <>
      <Button type="button" className="btn btn-small lg:hidden" aria-expanded={open} aria-controls="site-nav" onClick={() => setOpen(!open)}>Menu{due > 0 && <span className="tag tag-alert !px-1.5">{due}<span className="sr-only"> due reminders</span></span>}</Button>
      <nav id="site-nav" aria-label="Main" className={`${open ? 'flex' : 'hidden'} w-full flex-col pb-3 lg:flex lg:w-auto lg:flex-row lg:items-center lg:pb-0`}>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className="nav-link" aria-current={path === href || path.startsWith(`${href}/`) ? 'page' : undefined} onClick={() => setOpen(false)}>
            {label}{href === '/discover' && due > 0 && <span className="tag tag-alert ml-1.5 !px-1.5">{due}<span className="sr-only"> due reminders</span></span>}
          </Link>
        ))}
      </nav>
    </>
  );
}
