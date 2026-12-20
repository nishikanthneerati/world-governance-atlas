# AFTER

**Private dating. Real chemistry. Your terms.**

AFTER is a free, privacy-first dating and social discovery Progressive Web App for adults (18+).
Hinge-style profiles with prompts, personal ads, a chemistry question deck, real-time chat between
matches, consent-based private photos, and a moderation dashboard. Everything is free in this
version: there are no payments, paywalls, boosts or adverts anywhere in the code.

Stack: Next.js (App Router) · React · TypeScript (strict) · Tailwind CSS · Radix primitives in the
shadcn/ui style · Supabase (Postgres, Auth, Realtime, Storage, Edge Functions) · PostHog (optional) ·
Resend (optional) · Vercel.

## Quick start

```bash
cd after
npm install
cp .env.example .env.local        # fill in the three Supabase values and NEXT_PUBLIC_SITE_URL
npx supabase link --project-ref <your-ref>
npx supabase db push              # applies supabase/migrations
npm run dev                       # http://localhost:3000
```

Then follow [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) for the dashboard settings
(redirect URLs, email, the first admin) and [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for Vercel.

Without Supabase variables the public pages still render and everything behind sign-in redirects
to `/setup`, which explains what is missing.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run lint` | ESLint |
| `npm test` | Vitest: runs the real migrations in an in-process Postgres and tests auth plumbing, permissions (RLS), matching, chat, blocking, private photos, reports and ads |
| `npm run check` | typecheck + lint + test |
| `npm run seed:dev` | Creates labelled **demo** accounts in a local/staging database (`-- --clean` removes them) |
| `npm run icons` | Regenerates the PWA icons |

## Features

- **Accounts**: email sign-up with verification, sign-in, password reset, optional phone OTP,
  session persistence, sign-out everywhere, data export, account deletion. 18+ confirmation and
  date-of-birth check enforced in the database.
- **Onboarding**: five saved, resumable steps (basics, profile and photos, intentions, discovery
  preferences, privacy).
- **Profiles**: up to six photos plus a private album, three prompts, interests, intentions,
  photo-verification badge, optional last-active and distance band.
- **Discover**: one profile at a time; like a specific photo or prompt with a comment, pass, or open
  the full profile. Filters for age, city, distance, interests, intentions and gender. Mutual
  preferences respected; nobody you have liked, passed, matched or blocked is shown again.
- **Personal Ads**: post, edit, pause, extend and delete short ads; browse by category, city and
  intention; express interest (which becomes a like); report. Automatic text screening holds risky
  ads for moderator review.
- **Chemistry**: nine categories of questions; choose which answers appear on your profile; shared
  answers become conversation starters. No compatibility score.
- **Matching**: transaction-safe mutual likes, match notifications, likes-you list, unmatch, block.
- **Chat**: real-time text, images and voice notes; typing indicators; mutual read receipts; unread
  counts; delete your own messages; report a message or conversation. Only matched people can
  message, enforced by RLS and a trigger, with rate limits and copy-paste spam protection.
- **Privacy**: visible / incognito / paused profiles, private photo album with per-person consent,
  contact blocking by hashed email or phone, no precise location stored, private storage with
  expiring signed URLs.
- **Safety and moderation**: eight report categories, automatic holds, five account states, and an
  admin area for users, reports, photos, ads, verification, analytics and the audit log.
- **PWA**: manifest, icons, service worker with offline fallback, install prompt, update notice, and
  web push infrastructure.
- **Analytics**: first-party event counts and funnel in the admin area; optional PostHog forwarding
  with autocapture and session recording off.

## Documentation

| Document | Contents |
| --- | --- |
| [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) | Creating the project, migrations, auth settings, first admin, push, seed data |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Vercel deployment and the production checklist |
| [docs/PWA.md](docs/PWA.md) | Installing on iPhone, Android and desktop; caching rules; push |
| [docs/SECURITY.md](docs/SECURITY.md) | Security model, RLS summary, privacy design, moderation workflows |
| [docs/CREDENTIALS.md](docs/CREDENTIALS.md) | Every feature that needs an external account or key |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Code layout, conventions, where monetisation could attach later |
