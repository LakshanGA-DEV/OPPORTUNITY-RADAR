import type { MetadataRoute } from 'next';
import { siteUrl } from '@/server/calendar';

export const dynamic = 'force-dynamic';

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/admin', '/tracker', '/saved', '/profile'] }, sitemap: `${siteUrl()}/sitemap.xml` };
}
