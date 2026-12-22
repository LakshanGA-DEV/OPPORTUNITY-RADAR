import 'server-only';
import type { Blip } from '@/components/radar';
import { daysUntil, daysUntilStart } from '@/lib/dates';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS, DEFAULT_TIMEZONE, type CategorySlug } from '@/lib/taxonomy';
import type { Listing } from './listings';
import { getViewer } from './session';
import { getProfile, relationTo } from './student';

/** Who is looking, and the settings that shape what they see. */
export async function viewContext() {
  const viewer = await getViewer();
  const stored = viewer ? await getProfile(viewer.id) : null;
  return { viewer, profile: stored?.complete ? stored.profile : null, timezone: stored?.profile.timezone ?? DEFAULT_TIMEZONE, now: new Date() };
}

export const relations = (viewerId: string | undefined, listings: { id: string }[]) => (viewerId ? relationTo(viewerId, listings.map((l) => l.id)) : Promise.resolve(new Map<string, { saved: boolean; applicationId: string | null; status: string | null }>()));

export function blipsFor(listings: Listing[], now: Date, timezone: string, max = 26): { blips: Blip[]; sectors: string[] } {
  const plotted = listings
    .map((l) => { const due = daysUntil(l, now, timezone); return { l, days: due ?? daysUntilStart(l, now, timezone), starts: due === null }; })
    .filter((x): x is { l: Listing; days: number; starts: boolean } => x.days !== null && x.days >= 0).sort((a, b) => a.days - b.days).slice(0, max);
  const used = CATEGORY_SLUGS.filter((c) => plotted.some((p) => p.l.category === c));
  const sectorNames: Record<CategorySlug, string> = { internship: 'Internships', hackathon: 'Hackathons', ambassador: 'Ambassadors', research: 'Research', builder: 'Builder', event: 'Events' };
  // An empty sector is information too, but fewer than three sectors would not read as a radar.
  const shown = used.length >= 3 ? used : [...new Set([...used, ...CATEGORY_SLUGS])].slice(0, 4);
  const blips = plotted.map(({ l, days, starts }) => {
    const peers = plotted.filter((p) => p.l.category === l.category);
    const index = peers.findIndex((p) => p.l.id === l.id);
    // Alternate from side to side so neighbours in time do not overlap.
    const spread = peers.length === 1 ? 0.5 : ((index * 0.618) % 1) * 0.9 + 0.05;
    return { slug: l.slug, title: l.title, organization: l.organization, days, when: starts ? (days === 0 ? 'starts today' : `starts in ${days} day${days === 1 ? '' : 's'}`) : days === 0 ? 'last day today' : `${days} day${days === 1 ? '' : 's'} left`, sector: shown.indexOf(l.category as CategorySlug), spread };
  });
  return { blips, sectors: shown.map((s) => sectorNames[s]) };
}
export const categoryPath = (slug: string) => CATEGORY_DEFAULTS[slug as CategorySlug].path;
