# AFTER — architecture and conventions

## Shape

```
after/
  src/app/                Next.js App Router
    page.tsx              public landing page
    (auth)/               login, register, forgot/reset password
    (legal)/              terms, privacy, guidelines, safety
    (app)/                everything behind sign-in (AuthProvider + AppShell)
      onboarding/ discover/ profile/[id]/ likes/ ads/ chemistry/
      messages/ notifications/ me/ settings/ admin/
    api/account/          delete + export (server, service role only where unavoidable)
    auth/confirm/         email link landing route
  src/components/ui/      design-system primitives (Button, Field, Dialog, Chip, ...)
  src/components/app/     app-wide pieces (AppShell, AuthProvider, Photo, safety dialogs, PWA)
  src/components/<area>/  feature components
  src/lib/                env, Supabase clients, types, constants, analytics, media
  supabase/migrations/    schema, functions, RLS, storage, reference data
  supabase/functions/     Edge Functions (web push)
  tests/                  Vitest suites that run the real migrations in PGlite
  public/sw.js            service worker
```

## Where the rules live

The browser talks to Supabase directly. That is safe because **every rule is enforced in Postgres**:

- Row Level Security is on for every table, and client roles hold only column-level grants.
- A person can read **only their own rows**. Anything about another person comes from a
  `SECURITY DEFINER` function (`discover_feed`, `get_profile`, `my_matches`, `my_conversations`,
  `browse_ads`, ...) that applies visibility rules and returns only public fields.
- All cross-user writes go through functions (`like_profile`, `unmatch`, `block_user`,
  `submit_report`, `express_ad_interest`, ...). There are no client INSERT grants on likes, matches,
  conversations, blocks, reports or notifications.
- Messages are inserted directly (for Realtime), guarded by an RLS policy **and** a trigger.
- Storage buckets are private; files are served via 30-minute signed URLs that Storage only issues
  if the `storage.objects` SELECT policy passes.

UI checks (route guards, hidden buttons) are conveniences only.

## Future monetisation

Nothing in v1 is paid and no payment code exists. The seams for later are:

- Limits are constants inside SQL functions (`like_profile`, `guard_message`, `guard_personal_ad`)
  rather than scattered in UI code. An entitlements table can be consulted there.
- All "list" reads are functions, so ranking or visibility changes are one-place edits.
- `user_settings` is a single row per person; plan or entitlement columns can be added without
  touching the app shell.

## Front-end conventions

- TypeScript strict. No `any`. Domain types are in `src/lib/types.ts`.
- Data: `rpc<T>(fn, args)` and `useQuery(key, loader)` from `@/components/app/use-rpc`;
  `supabaseBrowser()` for table reads of the person's own rows and for Realtime.
- Signed-in identity: `useMe()` (inside the app shell) gives `{ user, profile, settings, refresh }`.
- Every data view has loading (`Skeleton`/`PageSpinner`), empty (`EmptyState`), error (`ErrorState`
  with retry) and success states. Mutations show `toast.success` / `toast.error(errorMessage(err))`.
- Photos: `<Photo path=... alt=... />` / `<Avatar />` (signed URLs, lazy loading). Never build
  public storage URLs. Uploads go through `uploadImage()` which resizes, compresses and strips EXIF.
- Layout: `<Page>` + `<PageHeader>`; cards use `rounded-card border border-line/70 bg-paper`.
- Design tokens are Tailwind theme colours: `ivory` (page), `paper` (cards), `sand`, `line`, `ink`,
  `ink-soft`, `ink-faint`, `wine`, `wine-deep`, `blush`, `night`, `brass`, `ok`, `warn`, `danger`.
  The names are roles, not hues: one black theme lit by a single neon (`wine`). The neon is
  swappable with `data-accent` on `<html>` (lime by default; orange, yellow, pink, cyan in
  Settings → Appearance). Headings use Bricolage Grotesque, everything else Instrument Sans,
  both self-hosted. Photography credits are in `docs/PHOTO_CREDITS.md`.
- Copy: sentence case, plain verbs, no exclamation marks, buttons say what they do.
- Touch targets are at least 44px. Inputs are 16px to avoid iOS zoom. Focus is always visible.
- Lint is strict about React effects: never call `setState` synchronously in an effect body. Derive
  state, key the component, or set state inside async callbacks.
