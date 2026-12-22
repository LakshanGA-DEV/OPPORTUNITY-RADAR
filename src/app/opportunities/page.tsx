import type { Metadata } from 'next';
import { Explorer, type RawParams } from '@/components/explorer';

export const metadata: Metadata = { title: 'All opportunities' };

export default function Page({ searchParams }: { searchParams: RawParams }) {
  return <Explorer params={searchParams} />;
}
