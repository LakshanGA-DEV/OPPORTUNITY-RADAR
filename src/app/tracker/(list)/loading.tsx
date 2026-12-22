export default function Loading() {
  return <div className="pt-10" role="status"><span className="sr-only">Loading</span><div className="skeleton h-12 w-80 max-w-full" />{Array.from({ length: 6 }, (_, i) => <div key={i} className="mt-6 grid grid-cols-[5rem_1fr] gap-5"><div className="skeleton h-14" /><div><div className="skeleton h-6 w-2/3" /><div className="skeleton mt-3 h-4 w-1/3" /></div></div>)}</div>;
}
