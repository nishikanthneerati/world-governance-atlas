# Supabase setup

Everything AFTER needs from Supabase is in `supabase/migrations` (schema, functions, Row Level
Security, storage buckets, realtime, reference data). The steps below take about fifteen minutes.

## 1. Create the project

1. Create a project at supabase.com. Choose the region closest to your users.
2. Project Settings → API: copy the **Project URL**, the **anon / publishable key** and the
   **service_role / secret key** into `.env.local` (see `.env.example`).

## 2. Apply the migrations

With the CLI (recommended):

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push
```

Or paste each file in `supabase/migrations` into the SQL Editor **in filename order** and run it.

What the migrations create:

| File | Contents |
| --- | --- |
| `…01_schema.sql` | All tables, constraints, indexes, updated-at triggers |
| `…02_functions.sql` | Sign-up trigger, visibility rules, discovery, likes and matches, chat guards, ads, reports, analytics, data export |
| `…03_admin.sql` | Admin-only functions and the audit log writer |
| `…04_rls.sql` | RLS on every table, column-level grants, callable-function allow-list |
| `…05_storage_realtime.sql` | Private buckets (`photos`, `chat-media`, `verification`) with size and type limits, storage policies, realtime publication, private chat channel policy |
| `…06_reference_data.sql` | Interests, prompts, chemistry questions, ad screening terms |

## 3. Authentication settings

Authentication → URL Configuration:

- **Site URL**: your production address, e.g. `https://after.example.com`
- **Redirect URLs**: add `https://after.example.com/auth/confirm` and, for local work,
  `http://localhost:3000/auth/confirm`

Authentication → Providers → Email:

- Keep **Confirm email** on.
- Minimum password length: 8 or more. Turn on leaked-password protection if your plan has it.

The default email templates work as they are: their links land on `/auth/confirm`, which signs the
person in and continues to onboarding or the password form.

**Email delivery.** Supabase's built-in mailer is rate-limited and meant for testing. For launch,
set Authentication → SMTP Settings to your provider. With Resend: host `smtp.resend.com`, port
`465`, username `resend`, password = your Resend API key, sender = an address on your verified
domain.

**Phone sign-in (optional).** Authentication → Providers → Phone: enable it and add credentials for
an SMS provider (Twilio, MessageBird, Vonage or Textlocal). Then set
`NEXT_PUBLIC_ENABLE_PHONE_AUTH=true`. Until then the phone tab is hidden.

## 4. Realtime

The migration adds `messages` and `notifications` to the `supabase_realtime` publication and
creates the policy that authorises the private `chat:{conversation_id}` channels used for typing
and read signals. No dashboard changes are needed. (Optional hardening: Realtime → Settings →
turn off "Allow public access" so only private channels are accepted.)

## 5. Make yourself an admin

Roles can only be changed with SQL run by the database owner. After registering in the app, run
this in the SQL Editor:

```sql
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

Use `'moderator'` for staff who should review content but not act on admins. There is no way to
grant a role from the app, by design. The Admin link appears in the navigation for staff accounts.

## 6. Web push (optional)

1. Generate keys: `npx web-push generate-vapid-keys`
2. Put the public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (app environment).
3. Set the function secrets and deploy:

   ```bash
   npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... \
     VAPID_SUBJECT=mailto:you@example.com PUSH_WEBHOOK_SECRET=$(openssl rand -hex 24)
   npx supabase functions deploy send-push
   ```
4. Database → Webhooks → Create: table `public.notifications`, event **Insert**, type **Supabase
   Edge Function** → `send-push`, and add the HTTP header `x-webhook-secret` with the same value as
   `PUSH_WEBHOOK_SECRET`.

Push payloads are generic ("You have a new message") and never contain names or message text.

## 7. Development data (optional)

```bash
# .env.local must point at a LOCAL or throwaway project and set SEED_DEMO_PASSWORD
npm run seed:dev            # six accounts named "Demo …" with DEMO-stamped placeholder images
npm run seed:dev -- --clean # remove them
```

The script refuses to run when `NODE_ENV`/`VERCEL_ENV` is production, and refuses non-local
databases unless `ALLOW_REMOTE_DEMO_SEED=yes` is set. It creates profiles only: no likes, matches
or messages. Do not run it against a production project.

## 8. Changing reference data

Interests, prompts, chemistry questions and ad screening terms are ordinary rows. Edit them in the
Table Editor or with SQL; the app reads them live. To retire a prompt or question set
`active = false` instead of deleting it.

## Local Supabase

`npx supabase start` (Docker required) runs the whole stack locally and applies the migrations.
Use the URL and keys it prints in `.env.local`. Confirmation emails appear in the local inbox UI
that the CLI prints the address of.
