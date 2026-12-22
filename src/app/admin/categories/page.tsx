import { CategoryEditor } from '@/components/admin';
import { PageHeader } from '@/components/ui';
import { listCategories } from '@/server/listings';
import { requireAdmin } from '@/server/session';

export default async function Categories() {
  await requireAdmin();
  return <><PageHeader title="Categories">Rename, describe or hide categories. Hidden categories stay searchable.</PageHeader>{(await listCategories()).map((c) => <CategoryEditor key={c.slug} c={c} />)}</>;
}
