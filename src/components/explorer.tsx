import Link from 'next/link';
import { REGIONS, searchQuery, SORTS } from '@/contracts';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS, PARTICIPATION_MODES, SUBCATEGORIES, type CategorySlug, type ParticipationMode, type Subcategory } from '@/lib/taxonomy';
import { activeFilters, FLAGS, searchHref } from '@/lib/filters';
import { listCategories, searchListings } from '@/server/listings';
import { canonicalQuery, listSearches } from '@/server/student';
import { relations, viewContext } from '@/server/view';
import { ListingRow } from './listing';
import { MarkSeen, SaveSearch } from './searches';
import { EmptyState, PageHeader } from './ui';

export type RawParams = Promise<Record<string, string | string[] | undefined>>;
const FIELDS: Record<CategorySlug, Subcategory[]> = {
  internship: ['software', 'ai_ml', 'data', 'research', 'security', 'web_mobile', 'design', 'product', 'business', 'hardware'], hackathon: ['hackathon', 'coding_contest'], ambassador: [], research: ['research'], builder: ['open_source', 'cloud_credits'], event: ['conference'],
};

/** Search and filters are an ordinary form, so they work without JavaScript and can be bookmarked. */
export async function Explorer({ params, preset }: { params: RawParams; preset?: CategorySlug }) {
  const raw = await params;
  const f = searchQuery.parse(preset ? { ...raw, category: preset } : raw);
  const { viewer, profile, timezone, now } = await viewContext();
  const [result, categories, searches] = await Promise.all([searchListings(f, profile), listCategories(), viewer ? listSearches(viewer.id) : []]);
  const related = await relations(viewer?.id, result.items);
  const path = preset ? CATEGORY_DEFAULTS[preset].path : '/opportunities';
  const title = preset ? (categories.find((c) => c.slug === preset)?.plural ?? CATEGORY_DEFAULTS[preset].plural) : 'All opportunities';
  const fields = preset ? FIELDS[preset] : (Object.keys(SUBCATEGORIES) as Subcategory[]).filter((s) => s !== 'other');
  const own = { ...f, category: preset ? [] : f.category };
  // "Hide ones my profile rules out" means nothing until there is a profile to compare with.
  const flags = (Object.keys(FLAGS) as (keyof typeof FLAGS)[]).filter((k) => k !== 'eligible' || profile);
  const query = canonicalQuery(f);
  const kept = searches.find((s) => s.query === query);
  const isNew = (l: { firstDiscoveredAt: Date }) => !!kept && l.firstDiscoveredAt > kept.seenAt;
  const chips = activeFilters(profile ? own : { ...own, eligible: false });
  const active = Number(!preset && f.category.length > 0) + Number(f.field.length > 0) + Number(f.mode.length > 0) + Number(f.region !== 'any') + Number(!!f.place) + Number(!!f.skill) + flags.filter((k) => f[k]).length;

  const checks = (name: string, legend: string, options: [string, string][], chosen: readonly string[]) => (
    <fieldset className="mt-6"><legend className="font-semibold">{legend}</legend>{options.map(([value, label]) => <label key={value} className="check"><input type="checkbox" name={name} value={value} defaultChecked={chosen.includes(value)} />{label}</label>)}</fieldset>
  );
  return (
    <>
      <PageHeader title={title}>{preset ? (categories.find((c) => c.slug === preset)?.description ?? '') : 'Search every current listing by title, company, skill or place.'}</PageHeader>
      <form action={path} key={JSON.stringify(own)} className="grid gap-x-12 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <div className="col-span-full mb-6 flex flex-wrap gap-3" role="search">
          <label htmlFor="q" className="sr-only">Search {title.toLowerCase()}</label>
          <input id="q" name="q" type="search" defaultValue={f.q} maxLength={200} placeholder="Title, company, skill or place" className="input min-w-0 flex-1 basis-64" />
          <label htmlFor="sort" className="sr-only">Sort by</label>
          <select id="sort" name="sort" defaultValue={f.sort ?? ''} className="input !w-auto"><option value="">Automatic: {SORTS[result.sort].toLowerCase()}</option>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className="btn btn-primary">Search</button>
        </div>
        <details className="group mb-8 lg:mb-0" open={active > 0 || undefined}>
          <summary className="btn w-full lg:!hidden">Filters{active > 0 && ` (${active} on)`}</summary>
          <div className="filters pt-2 lg:pt-0">
            <h2 className="sr-only">Filters</h2>
            {!preset && checks('category', 'Type', CATEGORY_SLUGS.map((s) => [s, categories.find((c) => c.slug === s)?.plural ?? CATEGORY_DEFAULTS[s].plural]), f.category)}
            <fieldset className="mt-6"><legend className="font-semibold">Where</legend>{Object.entries(REGIONS).map(([k, v]) => <label key={k} className="check"><input type="radio" name="region" value={k} defaultChecked={f.region === k} />{v}</label>)}</fieldset>
            <div className="field mt-4"><label htmlFor="place">City, state or country</label><input id="place" name="place" defaultValue={f.place} className="input" maxLength={80} /></div>
            {checks('mode', 'How you take part', (['remote', 'hybrid', 'onsite'] as const).map((m) => [m, PARTICIPATION_MODES[m as ParticipationMode]]), f.mode)}
            <fieldset className="mt-6"><legend className="font-semibold">Only show</legend>{flags.map((k) => <label key={k} className="check"><input type="checkbox" name={k} value="1" defaultChecked={f[k]} />{FLAGS[k]}</label>)}</fieldset>
            <div className="field mt-6"><label htmlFor="skill">Skill</label><input id="skill" name="skill" defaultValue={f.skill} className="input" maxLength={60} placeholder="Python" /></div>
            {fields.length > 1 && checks('field', 'Field', fields.map((s) => [s, SUBCATEGORIES[s]]), f.field)}
            <div className="mt-6 flex flex-wrap gap-3"><button className="btn btn-primary">Apply filters</button>{(active > 0 || f.q) && <Link className="btn btn-quiet" href={path}>Clear all</Link>}</div>
          </div>
        </details>
        <section aria-labelledby="results">
          <h2 id="results" className="!font-sans !text-base !font-semibold !tracking-normal"><span role="status">{result.total === 0 ? 'No matches' : `${result.total} ${result.total === 1 ? 'result' : 'results'}${result.pages > 1 ? `, page ${result.page} of ${result.pages}` : ''}`}</span></h2>
          {chips.length > 0 && (
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Active filters">
              {chips.map((c) => <li key={c.label}><Link className="tag min-h-7 no-underline hover:underline" href={searchHref(path, own, c.without)}><span className="sr-only">Remove filter </span>{c.label}<span aria-hidden="true">×</span></Link></li>)}
              {chips.length > 1 && <li><Link className="link text-[.92rem]" href={path}>Remove all</Link></li>}
            </ul>
          )}
          {(chips.length > 0 || preset) && <SaveSearch query={query} savedId={kept?.id ?? null} signedIn={!!viewer} />}
          {!!kept?.fresh && <MarkSeen id={kept.id} />}
          {result.read.length > 0 && <p className="hint mt-3">Read {result.read.map((r) => `“${r.word}” as ${r.as}`).join(' and ')}. Put a word in quotes to search for it exactly.</p>}
          {result.notice?.kind === 'corrected' && <p className="panel mt-4" role="status">Nothing matches “{f.q}”. Showing results for <strong>{result.notice.to}</strong> instead.</p>}
          {result.notice?.kind === 'partial' && <p className="panel mt-4" role="status">Nothing matches every word in “{f.q}”. These match some of them, closest first.</p>}
          {result.total === 0 ? (
            <div className="mt-5"><EmptyState title="Nothing matches those filters" href={path} action="Clear all filters"><p>Try fewer filters or a shorter search. Many employers do not publish deadlines or eligibility, so filters on those hide listings that might still suit you.</p></EmptyState></div>
          ) : (
            <ul className="mt-3">{result.items.map((l) => <ListingRow key={l.id} l={l} now={now} timezone={timezone} signedIn={!!viewer} relation={related.get(l.id)} recommendation={l.recommendation} note={isNew(l) && <p className="mt-2"><span className="tag tag-signal">New since you last looked</span></p>} />)}</ul>
          )}
          {result.pages > 1 && (
            <nav aria-label="Pages" className="mt-7 flex justify-between gap-3">
              {result.page > 1 ? <Link className="btn" rel="prev" href={searchHref(path, own, { page: result.page - 1 })}>Previous</Link> : <span />}
              {result.page < result.pages && <Link className="btn" rel="next" href={searchHref(path, own, { page: result.page + 1 })}>Next</Link>}
            </nav>
          )}
        </section>
      </form>
    </>
  );
}
