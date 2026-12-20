# Security, privacy and moderation

## Principles

1. **The database is the security boundary.** The browser talks to Supabase with the public anon
   key, so nothing in the UI is trusted. Every rule below is enforced by Postgres.
2. **Default deny.** Migration `…04_rls.sql` revokes everything from the client roles, enables RLS
   on every table, and then grants individual columns and an explicit list of functions.
3. **Other people's data is only ever returned by functions** that decide what is visible and
   return public fields only. Date of birth, coordinates, email, phone, role and account status
   are never in those responses.

`npm test` runs these rules against the real migrations (61 tests).

## Authentication

- Supabase Auth: passwords are hashed by the auth service and never stored in application tables.
- Email verification, password reset (signs out all sessions afterwards), optional phone OTP.
- Sessions are cookies refreshed in `src/proxy.ts`; protected routes redirect to `/login`.
- Account deletion (`POST /api/account/delete`): same-origin check, typed confirmation, the user id
  is taken from the session only; storage files are removed, then the auth user is deleted and
  every row cascades.
- The service-role key is used in exactly two places: that route and the development seed script.

## Authorization summary

| Data | Read | Write |
| --- | --- | --- |
| `profiles` | Own row; admins | Own row, listed columns only. `role`, `status`, `is_verified`, `onboarding_completed_at` are blocked by column grants **and** a trigger |
| `user_settings`, `user_preferences` | Own row | Own row, listed columns |
| `user_private` (contact hashes) | Nobody | Sign-up trigger only |
| `profile_photos` | Own rows; admins | Own rows; folder must be the owner's id; max six public + six private; moderation status cannot be changed by the owner |
| `private_photo_permissions` | Owner or viewer | Functions only; only the owner can grant, only to a current match |
| `likes`, `passes`, `matches`, `blocks`, `ad_interests` | Own | Functions only |
| `conversations` | Functions only | Functions only |
| `messages` | Participants of an active match | Insert as yourself into a conversation you may post in (RLS + trigger); no update or delete; `delete_message()` blanks your own |
| `personal_ads` | Own rows; admins; others via `browse_ads()` | Own rows; moderation fields set by trigger |
| `reports` | Own filed reports; admins | `submit_report()` only |
| `notifications` | Own | Functions only (own rows can be deleted) |
| `moderation_actions`, `admin_audit_logs` | Admins | Admin functions only |
| `analytics_events` | Admin function only | `track_event()` allow-list |

Storage (`…05_storage_realtime.sql`): all three buckets are private with size and MIME limits.
Signed URLs last 30 minutes and are only issued when the `storage.objects` SELECT policy passes:
profile photos require `can_view_photo()` (visibility, blocks, moderation status, and for private
photos an explicit grant plus a current match); chat media requires being a participant;
verification selfies are visible to the uploader and moderators only.

## Privacy by design

- **Location**: optional. Coordinates are rounded to 0.1° (about 11 km) by a trigger before they
  are stored and are never returned. Other people see at most a band such as "Within 25 km", and
  can switch that off for themselves.
- **Visibility**: Visible, Incognito (only people you like can see you), Paused (matches only).
- **Contact blocking**: the email or phone you enter is normalised and SHA-256 hashed in the
  database; only the hash and a masked label are kept. Matching accounts are mutually hidden.
- **Private photos**: a match can request access; the owner grants, declines or revokes. Access
  ends automatically on unmatch or block.
- **Read receipts** are mutual: you only see them if you send them.
- **Blocking** is silent, mutual, ends any match, and removes pending likes and notifications.
- **Uploads** are re-encoded in the browser, which strips EXIF data including GPS position.
- **Analytics**: event names and counts only, with a small allow-list of non-identifying
  properties, enforced in `track_event()`. A person can opt out in Settings. PostHog, when
  configured, runs with autocapture, session recording, surveys and URL capture off.
- **Data export** (`GET /api/account/export`) returns the person's own data as JSON.
- **Screenshots** cannot be prevented in a browser, and the product never claims otherwise.

## HTTP hardening

`next.config.ts` sends a Content-Security-Policy limited to self, the Supabase project and (if
configured) PostHog; `frame-ancestors 'none'`; HSTS; `nosniff`; a strict referrer policy; and a
Permissions-Policy that allows geolocation, microphone and camera for this origin only. React
escapes all user text; no user content is rendered as HTML anywhere. Redirect targets after
sign-in are validated to be same-site paths.

## Abuse limits

These are anti-spam ceilings, the same for everyone, set well above normal use:

| Action | Limit |
| --- | --- |
| Likes | 300 per day |
| Messages | 30 per minute, 3,000 per day |
| Identical long message to different people | blocked after 8 conversations in 10 minutes (3 for accounts under two days old) |
| Personal ads | 5 per day, 3 active at once, 30-day maximum life |
| Reports | 20 per day; one open report per person per item |
| Verification requests | 5 per week |
| Blocked contacts | 500 |

Supabase Auth applies its own rate limits to sign-up, sign-in, OTP and email sending. Consider
enabling CAPTCHA (Authentication → Bot and Abuse Protection) before a public launch.

## Moderation

### Account states

| State | Effect |
| --- | --- |
| `active` | Normal |
| `under_review` | Hidden from Discover and ad browsing; can still talk to existing matches |
| `restricted` | Hidden, and cannot like, message, post ads or request photos |
| `suspended` | Cannot use the app (redirected to an explanation page); invisible to everyone |
| `banned` | As suspended, intended to be permanent |

### Reports

Anyone can report a profile, photo, ad, message or conversation with one of eight reasons (fake
profile, harassment, spam, impersonation, inappropriate content, underage user, threats or
extortion, other), and can block in the same step. The reported person is never told who reported
them and cannot see reports about themselves.

Automatic holds, which only ever pause an account for a human to review:

- an **underage** report → `restricted` immediately;
- a **threats or extortion** report, or open reports from **three different people** → `under_review`;
- open reports from **five different people** → `restricted`.

### Personal ad screening

On every create or edit, `screen_text()` checks the ad against `moderation_terms` (solicitation,
illegal activity, harassment, spam) and patterns for links, email addresses and phone numbers. A
hit sets the ad to `pending_review`; it is not shown until a moderator approves it. The author
cannot change moderation fields. Extend the term list with SQL at any time.

### Admin area (`/admin`)

Available only to profiles with role `admin` or `moderator`. The layout checks on the server and
returns 404 otherwise; every `admin_*` function checks again in the database.

- **Overview**: registrations, activity, matches, conversations, messages, ads, reports,
  suspensions, cities, self-described gender distribution.
- **Users**: search, full profile, photos, ads, reports, history; change state with a required
  reason; remove photos.
- **Reports**: queue with context. For a reported message, moderators see **that message only**.
- **Ads**: review held ads, approve or remove.
- **Verification**: compare a selfie with profile photos, approve or reject.
- **Analytics**: funnel and event counts.
- **Audit log**: every admin action, including viewing a user's detail page.

Roles are assigned only with SQL by the database owner. Moderators cannot act on admins, and nobody
can change their own state.

### Suspicious-account review

Work the Reports queue oldest-first with underage and threat reports at the top. Typical flow:
open the report → open the user → look at photos, ads, report history and counts (many likes sent
with many blocks received is a spam signal) → remove content and/or change state with a reason →
resolve or dismiss the report with a note. Reinstating is the same action with state `active`.

### Age

AFTER requires an 18+ confirmation at sign-up and rejects any date of birth under 18 in the
database. **Neither of these, nor email verification, nor a selfie check, proves legal age**, and
the product never says they do. The photo-verified badge means only that a moderator judged a
selfie to match the profile photos. If your jurisdiction requires age assurance (for example the
UK Online Safety Act, or state laws in the US), integrate a specialist provider: add its result as
a `verification_requests` row of kind `age` and gate `complete_onboarding()` on it.

## Operator responsibilities not covered by code

- Legal review of the terms, privacy notice and guidelines; a published contact and appeals route.
- A written process for law-enforcement requests and for reporting illegal content.
- Staffing the moderation queue, and backup and incident-response procedures.
- Dependency updates (`npm audit`) and rotating keys if they are ever exposed.
