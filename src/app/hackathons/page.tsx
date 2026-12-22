import type { Metadata } from 'next';
import { Explorer, type RawParams } from '@/components/explorer';

export const metadata: Metadata = { title: 'Hackathons and contests' };

export default function Page({ searchParams }: { searchParams: RawParams }) {
  return <Explorer params={searchParams} preset="hackathon" />;
}
