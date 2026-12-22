import type { Metadata } from 'next';
import { SubmitForm } from '@/components/submit-form';
import { PageHeader } from '@/components/ui';
import { requireViewer } from '@/server/session';

export const metadata: Metadata = { title: 'Suggest an opportunity' };

export default async function Submit() {
  await requireViewer('/submit');
  return <><PageHeader title="Suggest an opportunity">Know something we missed? A person checks every suggestion before it appears, and it stays labelled as community submitted until it is verified.</PageHeader><SubmitForm /></>;
}
