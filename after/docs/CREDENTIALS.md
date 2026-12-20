# Features that need external credentials

Nothing secret is in the repository. Every value below is set as an environment variable
(`.env.local` locally, Vercel settings in production) or as a Supabase secret.

| Feature | Needs | Where to set it | Without it |
| --- | --- | --- | --- |
| **Everything behind sign-in** (accounts, profiles, discovery, matching, chat, ads, admin) | A Supabase project: URL + anon key | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public pages work; protected routes redirect to `/setup` |
| **Account deletion**, development seed | Supabase service-role key | `SUPABASE_SERVICE_ROLE_KEY` (server only) | Delete returns a clear "not configured" error |
| **Correct links in emails** | Your public URL | `NEXT_PUBLIC_SITE_URL` + Supabase Auth URL settings | Falls back to the current browser origin |
| **Reliable auth email** (confirm, reset) | SMTP provider such as Resend | Supabase → Authentication → SMTP | Supabase's rate-limited test mailer |
| **Phone OTP sign-in** | SMS provider (Twilio, MessageBird, Vonage, Textlocal) | Supabase → Authentication → Providers → Phone, then `NEXT_PUBLIC_ENABLE_PHONE_AUTH=true` | Phone tab hidden; email sign-in only |
| **Web push** | VAPID key pair | `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (app); `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `PUSH_WEBHOOK_SECRET` (Supabase secrets); database webhook | In-app notifications only; Settings explains push is unavailable |
| **PostHog analytics** | PostHog project key | `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | First-party analytics in `/admin/analytics` still work |
| **Account-deleted email** | Resend API key + verified sender | `RESEND_API_KEY`, `EMAIL_FROM` | No confirmation email; deletion still completes |
| **Hosting** | Vercel account, domain | Vercel project (root directory `after`) | Run locally with `npm run dev` |
| **Demo accounts (development only)** | A password of your choosing | `SEED_DEMO_PASSWORD` | Seed script refuses to run |

Not included, and needing a provider if you want them later: third-party age or identity
verification, automated image moderation, CAPTCHA (a Supabase Auth setting), and payments (there
are none in this version).
