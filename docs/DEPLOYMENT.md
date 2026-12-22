# Running and deploying

**Nothing has been deployed.** These are instructions, not a record of a live site.

## Settings

| Variable | Needed | What it is |
|---|---|---|
| `DATABASE_URL` | Yes | PostgreSQL, tested on 16 and 18. The role must be allowed to create a role (the first migration adds `radar_student`). |
| `BETTER_AUTH_SECRET` | Yes | At least 32 random characters. Changing it signs everyone out. |
| `BETTER_AUTH_URL` | Yes | The public address, for example `https://radar.example.com`. Writes from any other origin are refused. |
| `CRON_SECRET` | For scheduled syncs over HTTP | At least 24 random characters |
| `SOURCE_CONTACT_URL` | No | Shown to source owners in the request header |
| `DATABASE_POOL_MAX` | No | Connections per server process, 8 by default. Use 1 to 3 on serverless hosts. |

## Steps

1. Create a PostgreSQL database and set the variables on the host.
2. From your computer, with `DATABASE_URL` pointing at that database: `npm run db:migrate && npm run db:bootstrap`.
3. Deploy with `npm run build` and `npm start`, or on a host that supports Next.js.
4. Schedule the sync, using **one** of these:
   - a server you control: keep `npm run worker` running;
   - a serverless host: call `GET /api/cron/sync` with `Authorization: Bearer <CRON_SECRET>`. `vercel.json` asks Vercel to do this once a day. Each call stops starting new sources after 40 seconds and leaves the rest for the next call.
5. Create your account in the app, then run `npm run admin:grant -- you@example.com`.
6. Check `/api/health`, `/sources` and `/admin`.

## Before you deploy: costs and safety

| Risk | State in this project | Still for you to do |
|---|---|---|
| Hosting bills | Small pages, no images. Nothing calls itself. Pages are rendered per request, so heavy traffic costs compute. | Set a hard spending limit at the host, not only an alert. Put rate limits or bot protection in front. |
| Runaway jobs | One run per source at a time, at most 3 attempts per request, growing delays after failures | Keep the schedule daily or slower on metered plans |
| Database exposure | Row-level security is on for all 21 tables | If the host adds its own public data API (Supabase does), confirm anonymous requests return nothing |
| Accessibility | Automated WCAG 2.2 AA checks pass on every page in both themes | Test with a real screen reader |
| Text messages | None are sent | Nothing |

Also decide on **email** first. Without it there is no address verification and no password reset, which is fine for yourself but not for the public.

The rate limiter reads the visitor's address from `x-forwarded-for`. Run the app behind a proxy that sets this header itself; otherwise visitors can fake it.

## Backups and recovery

```bash
pg_dump --format=custom "$DATABASE_URL" > radar.dump                 # keep this private: it holds student data
pg_restore --clean --if-exists --no-owner -d "$DATABASE_URL" radar.dump
```

Listings can be rebuilt from their sources at any time. Student data cannot, so back up daily and practise a restore. Take a backup before every migration; migrations only go forward.

## Watching it

`/api/health` answers 503 if the database is unreachable. `/admin` shows source health and failed reads. Logs are one JSON object per line without personal data; alert on `sync.failed`, `api.failed` and `worker.tick_failed`.
