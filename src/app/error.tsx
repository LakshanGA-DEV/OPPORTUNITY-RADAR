'use client';

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="pt-12"><div className="panel max-w-[60ch] !p-8" role="alert"><h1 className="!text-2xl">This page could not load</h1><p className="mt-2 text-muted">The database or server did not respond. Your saved data is not affected.</p><button type="button" className="btn btn-primary mt-5" onClick={reset}>Try again</button></div></div>
  );
}
