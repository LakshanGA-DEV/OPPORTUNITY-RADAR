import type { MetadataRoute } from 'next';
import { CATEGORY_DEFAULTS } from '@/lib/taxonomy';
import { siteUrl } from '@/server/calendar';
import { allSlugs } from '@/server/listings';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  return [...['/', '/discover', '/opportunities', '/sources', ...Object.values(CATEGORY_DEFAULTS).map((c) => c.path)].map((p) => ({ url: `${base}${p}` })), ...(await allSlugs()).map((o) => ({ url: `${base}/opportunities/${o.slug}`, lastModified: o.updatedAt }))];
}
