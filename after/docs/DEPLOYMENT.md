# Deploying to Vercel

## 1. Import

1. Push the repository to GitHub and import it in Vercel.
2. **Root Directory: `after`** (the app lives in this subfolder).
3. Framework preset: Next.js. Build and output settings: defaults. Node.js 20 or newer.

## 2. Environment variables

Add these in Vercel → Project → Settings → Environment Variables (Production and Preview):

| Name | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | anon / publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Server only. Needed for account deletion. Mark as Sensitive |
| `NEXT_PUBLIC_SITE_URL` | yes | e.g. `https://after.example.com`, no trailing slash |
| `NEXT_PUBLIC_ENABLE_PHONE_AUTH` | no | `true` once an SMS provider is configured in Supabase |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | no | Leave the key empty to disable PostHog |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | no | Enables the push switch in Settings |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Account-deleted confirmation email |

`NEXT_PUBLIC_*` values are baked in at build time: redeploy after changing them. The Content
Security Policy is also generated at build time from the Supabase and PostHog URLs.

## 3. Domain and Supabase URLs

1. Add your domain in Vercel → Domains. Vercel serves HTTPS automatically, which the service
   worker, install prompt, geolocation, microphone and push all require.
2. In Supabase → Authentication → URL Configuration set **Site URL** to the domain and add
   `https://<domain>/auth/confirm` to **Redirect URLs**. For preview deployments add
   `https://*-<team>.vercel.app/auth/confirm`.

## 4. Production checklist

- [ ] Migrations applied (`npx supabase db push`) and `npm test` passes
- [ ] Email confirmation on; custom SMTP configured (Resend or other)
- [ ] First admin promoted with SQL ([SUPABASE_SETUP.md](SUPABASE_SETUP.md#5-make-yourself-an-admin))
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set (try deleting a test account)
- [ ] Terms, privacy notice and guidelines reviewed by a lawyer and completed with your company
      details (`src/app/(legal)`); a support contact address added
- [ ] Age-assurance approach decided for your markets (see [SECURITY.md](SECURITY.md#age))
- [ ] Moderators briefed; someone checks the report queue daily
- [ ] Supabase: Point-in-Time Recovery or daily backups enabled; database password stored safely
- [ ] Lighthouse run on a phone profile; install tested on iOS Safari and Android Chrome
- [ ] No demo accounts in production (`npm run seed:dev -- --clean` if a staging seed was used)

## Running elsewhere

Any Node host works: `npm run build && npm start` behind HTTPS. Keep the security headers from
`next.config.ts` and serve `/sw.js` with `Cache-Control: no-cache`.

## Updating

Deploy as usual. The service worker notices the new build and people see "A new version of AFTER
is ready" with an Update button. If you change what the service worker caches, bump `VERSION` in
`public/sw.js`. New migrations: add a file to `supabase/migrations` and run `npx supabase db push`
before deploying code that depends on it.
