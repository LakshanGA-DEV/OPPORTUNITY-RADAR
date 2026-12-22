import type { Metadata } from 'next';
import { Explorer, type RawParams } from '@/components/explorer';

export const metadata: Metadata = { title: 'Student ambassador programs' };

export default function Page({ searchParams }: { searchParams: RawParams }) {
  return <Explorer params={searchParams} preset="ambassador" />;
}
