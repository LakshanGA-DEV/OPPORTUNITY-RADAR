import type { SourceAdapter } from '../types';
import { ashby, greenhouse, lever } from './employer';
import { codeforces, conferences } from './public';
import { registry } from './registry';

export const ADAPTERS: Record<string, SourceAdapter> = Object.fromEntries([greenhouse, lever, ashby, codeforces, conferences, registry].map((a) => [a.name, a]));
