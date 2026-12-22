import Link from 'next/link';
import { REGIONS, searchQuery, SORTS, type SearchQuery } from '@/contracts';
import { CATEGORY_DEFAULTS, CATEGORY_SLUGS, PARTICIPATION_MODES, SUBCATEGORIES, type CategorySlug, type ParticipationMode, type Subcategory } from '@/lib/taxonomy';
import { listCategories, searchListings } from '@/server/listings';
import { relations, viewContext } from '@/server/view';
import { ListingRow } from './listing';
import { EmptyState, PageHeader } from './ui';

export type RawParams = Promise<Record<string, string | string[] | undefined>>;
const FLAGS = { closing: 'Closes within 7 days', free: 'No participation fee', paid: 'Pays or gives a stipend', beginner: 'Says beginners are welcome', verified: 'Verified recently', past: 'Include closed and expired' } as const;
const FIELDS: Record<CategorySlug, Subcategory[]> = {
  internship: ['software', 'ai_ml', 'data', 'research', 'security', 'web_mobile', 'design', 'product', 'business', 'hardware'], hackathon: ['hackathon', 'coding_contest'], ambassador: [], research: ['research'], builder: ['open_source', 'cloud_credits'], event: ['conference'],
};

function toQuery(f: SearchQuery, change: Partial<Record<string, string | number | null>> = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) {
    if (k in change || k === 'page') continue;
    if (Array.isArray(v)) v.forEach((x) => p.append(k, x));
    else if (v === true) p.set(k, '1');
    else if (v && v !== 'any') p.set(k, String(v));
  }
  for (const [k, v] of Object.entries(change)) if (v !== null && v !== undefined) p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
}

/** Search and filters are an ordinary form, so they work without JavaScript and can be bookmarked. */
export async function Explorer({ params, preset }: { params: RawParams; preset?: CategorySlug }) {
  const raw = await params;
  const f = searchQuery.parse(preset ? { ...raw, category: preset } : raw);
  const { viewer, profile, timezone, now } = await viewContext();
  const [result, categories] = await Promise.all([searchListings(f, profile), listCategories()]);
  const related = await relations(viewer?.id, result.items);
  const path = preset ? CATEGORY_DEFAULTS[preset].path : '/opportunities';
  const title = preset ? (categories.find((c) => c.slug === preset)?.plural ?? CATEGORY_DEFAULTS[preset].plural) : 'All opportunities';
  const fields = preset ? FIELDS[preset] : (Object.keys(SUBCATEGORIES) as Subcategory[]).filter((s) => s !== 'other');
  const own = { ...f, category: preset ? [] : f.category };
  const active = Number(!preset && f.category.length > 0) + Number(f.field.length > 0) + Number(f.mode.length > 0) + Number(f.region !== 'any') + Number(!!f.place) + Number(!!f.skill) + (Object.keys(FLAGS) as (keyof typeof FLAGS)[]).filter((k) => f[k]).length;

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
          <select id="sort" name="sort" defaultValue={result.sort} className="input !w-auto">{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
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
            <fieldset className="mt-6"><legend className="font-semibold">Only show</legend>{Object.entries(FLAGS).map(([k, v]) => <label key={k} className="check"><input type="checkbox" name={k} value="1" defaultChecked={f[k as keyof typeof FLAGS]} />{v}</label>)}</fieldset>
            <div className="field mt-6"><label htmlFor="skill">Skill</label><input id="skill" name="skill" defaultValue={f.skill} className="input" maxLength={60} placeholder="Python" /></div>
            {fields.length > 1 && checks('field', 'Field', fields.map((s) => [s, SUBCATEGORIES[s]]), f.field)}
            <div className="mt-6 flex flex-wrap gap-3"><button className="btn btn-primary">Apply filters</button>{(active > 0 || f.q) && <Link className="btn btn-quiet" href={path}>Clear all</Link>}</div>
          </div>
        </details>
        <section aria-labelledby="results">
          <h2 id="results" className="!font-sans !text-base !font-semibold !tracking-normal"><span role="status">{result.total === 0 ? 'No matches' : `${result.total} ${result.total === 1 ? 'result' : 'results'}${result.pages > 1 ? `, page ${result.page} of ${result.pages}` : ''}`}</span></h2>
          {result.total === 0 ? (
            <div className="mt-5"><EmptyState title="Nothing matches those filters" href={path} action="Clear all filters"><p>Try fewer filters or a shorter search. Many employers do not publish deadlines or eligibility, so filters on those hide listings that might still suit you.</p></EmptyState></div>
          ) : (
            <ul className="mt-3">{result.items.map((l) => <ListingRow key={l.id} l={l} now={now} timezone={timezone} signedIn={!!viewer} relation={related.get(l.id)} recommendation={l.recommendation} />)}</ul>
          )}
          {result.pages > 1 && (
            <nav aria-label="Pages" className="mt-7 flex justify-between gap-3">
              {result.page > 1 ? <Link className="btn" rel="prev" href={`${path}${toQuery(own, { page: result.page - 1 })}`}>Previous</Link> : <span />}
              {result.page < result.pages && <Link className="btn" rel="next" href={`${path}${toQuery(own, { page: result.page + 1 })}`}>Next</Link>}
            </nav>
          )}
        </section>
      </form>
    </>
  );
}
