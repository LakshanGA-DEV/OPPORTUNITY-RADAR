import { adminCategoryRequest } from '@/contracts';
import { updateCategory } from '@/server/admin';
import { endpoint } from '@/server/http';

export const PUT = endpoint<{ slug: string }, import('zod').infer<typeof adminCategoryRequest>, 'admin'>({ access: 'admin', body: adminCategoryRequest }, ({ viewer, params, body }) => updateCategory(viewer.id, params.slug, body));
