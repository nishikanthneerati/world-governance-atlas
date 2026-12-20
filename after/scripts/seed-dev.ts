/**
 * Development seed: creates a handful of clearly labelled DEMO accounts so the app can be
 * explored locally. It never runs against production and never creates likes, matches or
 * messages — nothing here simulates engagement.
 *
 *   npm run seed:dev            create (or refresh) demo accounts
 *   npm run seed:dev -- --clean remove every demo account again
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and SEED_DEMO_PASSWORD in .env.local.
 */
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

for (const file of [".env.local", ".env"]) {
  const p = path.resolve(process.cwd(), file);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]!] === undefined) process.env[m[1]!] = m[2]!.replace(/^["']|["']$/g, "");
  }
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? "";
const password = process.env.SEED_DEMO_PASSWORD ?? "";
const DOMAIN = "demo.after.invalid"; // .invalid can never receive mail
const clean = process.argv.includes("--clean");

function fail(message: string): never {
  console.error(`\nSeed aborted: ${message}\n`);
  process.exit(1);
}

if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
  fail("refusing to run in a production environment.");
}
if (!url || !serviceKey) fail("set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.");
const host = new URL(url).hostname;
const isLocal = ["localhost", "127.0.0.1", "host.docker.internal"].includes(host);
if (!isLocal && process.env.ALLOW_REMOTE_DEMO_SEED !== "yes") {
  fail(
    `${host} is not a local Supabase instance. Demo accounts are for development only. ` +
      "If this is a throwaway staging project, re-run with ALLOW_REMOTE_DEMO_SEED=yes.",
  );
}
if (!clean && password.length < 10) fail("set SEED_DEMO_PASSWORD (at least 10 characters) in .env.local.");

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

interface Demo {
  slug: string;
  name: string;
  gender: "woman" | "man" | "non_binary";
  birthDate: string;
  city: string;
  lat: number;
  lng: number;
  profession: string;
  education: string;
  intentions: string[];
  interests: string[];
  prompts: Array<[string, string]>;
  colours: [string, string];
  role?: "admin";
}

const DEMOS: Demo[] = [
  {
    slug: "admin", name: "Demo Admin", gender: "non_binary", birthDate: "1988-02-11", city: "London", lat: 51.5, lng: -0.1,
    profession: "Moderator (demo)", education: "—", intentions: ["friendship"], interests: ["Reading", "Coffee", "Podcasts"],
    prompts: [["Ask me about", "How the admin dashboard works. This is a demo account."]], colours: ["#3a3a3a", "#8a8a8a"], role: "admin",
  },
  {
    slug: "amara", name: "Demo Amara", gender: "woman", birthDate: "1993-06-21", city: "London", lat: 51.5, lng: -0.1,
    profession: "Architect", education: "MArch", intentions: ["open_to_more", "long_term"],
    interests: ["Architecture", "Wine", "Hiking", "Film", "Cooking"],
    prompts: [["A perfect evening looks like", "A long dinner that turns into a walk home the slow way."], ["I am unreasonably good at", "Finding the one good table in a busy room."], ["Ask me about", "The building I would save first."]],
    colours: ["#1c1c1e", "#636366"],
  },
  {
    slug: "theo", name: "Demo Theo", gender: "man", birthDate: "1990-11-03", city: "London", lat: 51.5, lng: -0.1,
    profession: "Sound engineer", education: "BA Music", intentions: ["casual", "open_to_more"],
    interests: ["Live music", "Vinyl", "Cycling", "Coffee", "Stand-up comedy"],
    prompts: [["The quickest way to make me laugh", "A badly timed pun, delivered with total confidence."], ["After work you will find me", "At a gig, near the desk, pretending not to judge the mix."], ["I will always say yes to", "One more song."]],
    colours: ["#000000", "#48484a"],
  },
  {
    slug: "ines", name: "Demo Inês", gender: "woman", birthDate: "1987-03-15", city: "Lisbon", lat: 38.7, lng: -9.1,
    profession: "Translator", education: "MA Linguistics", intentions: ["companionship", "friendship"],
    interests: ["Languages", "Reading", "Beaches", "Wine", "Travel"],
    prompts: [["A place I keep going back to", "A café where nobody minds if you stay three hours."], ["Something I am still figuring out", "How to pack light."], ["What I value most in someone", "Curiosity that survives a long day."]],
    colours: ["#48484a", "#aeaeb2"],
  },
  {
    slug: "kai", name: "Demo Kai", gender: "non_binary", birthDate: "1996-09-09", city: "Berlin", lat: 52.5, lng: 13.4,
    profession: "Illustrator", education: "BFA", intentions: ["open_minded", "casual"],
    interests: ["Art galleries", "Dancing", "Climbing", "Board games", "Vegetarian food"],
    prompts: [["The hill I will die on", "Breakfast is better at night."], ["My idea of a great first meeting", "A gallery, then an argument about the best room."], ["A small thing that makes my day", "A stranger's dog deciding we are friends."]],
    colours: ["#2c2c2e", "#8e8e93"],
  },
  {
    slug: "sam", name: "Demo Sam", gender: "man", birthDate: "1982-01-27", city: "Lisbon", lat: 38.7, lng: -9.1,
    profession: "Chef", education: "Culinary school", intentions: ["long_term", "companionship"],
    interests: ["Cooking", "Street food", "Running", "Road trips", "Dogs"],
    prompts: [["I am looking for someone who", "Will tell me honestly whether it needs more salt."], ["Two truths and a lie", "I have cooked for 300. I cannot ride a bike. I hate coriander."], ["The last thing that surprised me", "How good plain bread and butter can be."]],
    colours: ["#3a3a3c", "#c7c7cc"],
  },
];

const STAMP = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1250">
    <rect x="60" y="150" width="330" height="76" rx="38" fill="#000000" opacity="0.6"/>
    <text x="225" y="201" font-family="Arial, sans-serif" font-size="34" fill="#ffffff" text-anchor="middle" letter-spacing="3">DEMO ACCOUNT</text>
  </svg>`;

/**
 * A demo photo with a DEMO ACCOUNT stamp burned in. Uses a stock photograph from
 * scripts/demo-photos (Unsplash licence, see docs/PHOTO_CREDITS.md) when one exists for the
 * account, otherwise a flat placeholder. These are models, not members.
 */
function demoPhotoFile(demo: Demo, variant: number): string {
  return path.resolve(import.meta.dirname, "demo-photos", `${demo.slug}${variant === 0 ? "" : variant + 1}.jpg`);
}

async function placeholder(demo: Demo, variant: number): Promise<Buffer> {
  const file = demoPhotoFile(demo, variant);
  if (existsSync(file)) {
    return sharp(file).resize(1000, 1250, { fit: "cover" }).composite([{ input: Buffer.from(STAMP) }]).jpeg({ quality: 82 }).toBuffer();
  }
  const [a, b] = variant % 2 === 0 ? demo.colours : [demo.colours[1], demo.colours[0]];
  const initial = demo.name.replace("Demo ", "")[0];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1250">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="1000" height="1250" fill="url(#g)"/>
    <text x="500" y="720" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="420" fill="#ffffff" opacity="0.92" text-anchor="middle">${initial}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).composite([{ input: Buffer.from(STAMP) }]).jpeg({ quality: 82 }).toBuffer();
}

async function findDemoUsers(): Promise<Array<{ id: string; email: string }>> {
  const found: Array<{ id: string; email: string }> = [];
  for (let page = 1; page < 50; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail(error.message);
    for (const u of data.users) if (u.email?.endsWith(`@${DOMAIN}`)) found.push({ id: u.id, email: u.email });
    if (data.users.length < 200) break;
  }
  return found;
}

async function removeDemo(id: string): Promise<void> {
  const { data: files } = await supabase.storage.from("photos").list(id);
  if (files?.length) await supabase.storage.from("photos").remove(files.map((f) => `${id}/${f.name}`));
  const { error } = await supabase.auth.admin.deleteUser(id);
  if (error) console.warn("  could not delete", id, error.message);
}

async function main() {
  const existing = await findDemoUsers();
  if (existing.length) {
    console.log(`Removing ${existing.length} existing demo account(s)...`);
    for (const u of existing) await removeDemo(u.id);
  }
  if (clean) {
    console.log("Demo accounts removed.");
    return;
  }

  const { data: interestRows } = await supabase.from("interests").select("id, name");
  const { data: promptRows } = await supabase.from("prompts").select("id, text");
  const { data: questions } = await supabase.from("chemistry_questions").select("id, options").order("id");
  const interestId = new Map((interestRows ?? []).map((r) => [r.name as string, r.id as number]));
  const promptId = new Map((promptRows ?? []).map((r) => [r.text as string, r.id as number]));

  for (const [index, demo] of DEMOS.entries()) {
    const email = `${demo.slug}@${DOMAIN}`;
    const { data: created, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { display_name: demo.name, age_confirmed: true },
    });
    if (error || !created.user) fail(`could not create ${email}: ${error?.message}`);
    const id = created.user.id;

    const { error: pErr } = await supabase
      .from("profiles")
      .update({
        birth_date: demo.birthDate, gender: demo.gender, city: demo.city, lat: demo.lat, lng: demo.lng,
        profession: demo.profession, education: demo.education,
        bio: "This is a demo account created by the development seed script. It is not a real person.",
        intentions: demo.intentions, role: demo.role ?? "user",
      })
      .eq("id", id);
    if (pErr) fail(`profile ${email}: ${pErr.message}`);

    // With stock photos, upload only the ones that exist; otherwise three placeholders.
    const photoCount = existsSync(demoPhotoFile(demo, 0))
      ? [0, 1, 2].filter((v) => existsSync(demoPhotoFile(demo, v))).length
      : 3;
    for (let v = 0; v < photoCount; v++) {
      const storagePath = `${id}/demo-${v}.jpg`;
      const { error: upErr } = await supabase.storage
        .from("photos")
        .upload(storagePath, await placeholder(demo, v), { contentType: "image/jpeg", upsert: true });
      if (upErr) fail(`upload ${storagePath}: ${upErr.message}`);
      const { error: phErr } = await supabase
        .from("profile_photos")
        .insert({ user_id: id, storage_path: storagePath, position: v, is_primary: v === 0 });
      if (phErr) fail(`photo row ${storagePath}: ${phErr.message}`);
    }

    const interests = demo.interests.map((n) => interestId.get(n)).filter((x): x is number => typeof x === "number");
    if (interests.length) {
      await supabase.from("user_interests").insert(interests.map((interest_id) => ({ user_id: id, interest_id })));
    }
    const prompts = demo.prompts
      .map(([text, answer], i) => ({ user_id: id, prompt_id: promptId.get(text), answer, position: i + 1 }))
      .filter((p) => typeof p.prompt_id === "number");
    if (prompts.length) await supabase.from("profile_prompts").insert(prompts);

    const answers = (questions ?? []).slice(0, 12).map((q, i) => ({
      user_id: id,
      question_id: q.id as number,
      option_index: (index + i) % (q.options as unknown[]).length,
      show_on_profile: i < 3,
    }));
    if (answers.length) await supabase.from("chemistry_answers").insert(answers);

    const { error: doneErr } = await supabase
      .from("profiles")
      .update({ onboarding_completed_at: new Date().toISOString(), onboarding_step: 6, last_active_at: new Date().toISOString() })
      .eq("id", id);
    if (doneErr) fail(`finish ${email}: ${doneErr.message}`);
    console.log(`  created ${email}${demo.role ? " (admin)" : ""}`);
  }

  console.log(`\nDone. Sign in with any of the addresses above and the password in SEED_DEMO_PASSWORD.`);
  console.log("These accounts are labelled DEMO in their name, bio and photos. Remove them with: npm run seed:dev -- --clean\n");
}

main().catch((err) => fail(err instanceof Error ? err.message : String(err)));
