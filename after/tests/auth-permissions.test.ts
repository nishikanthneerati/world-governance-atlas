import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./helpers/db";

let db: TestDb;
let ana: string;
let ben: string;
let mod: string;

beforeAll(async () => {
  db = await createTestDb();
  ana = await db.createUser("Ana");
  ben = await db.createUser("Ben", { gender: "man" });
  mod = await db.createUser("Mod", { role: "admin" });
});
afterAll(async () => {
  await db.close();
});

describe("sign-up plumbing", () => {
  it("creates profile, settings, preferences and contact hashes for a new auth user", async () => {
    const [{ id }] = await db.admin<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data)
       values ('new.person@example.test', '{"display_name":"  Noor  ","age_confirmed":true}') returning id`,
    );
    const [profile] = await db.admin(`select * from public.profiles where id = $1`, [id]);
    expect(profile.display_name).toBe("Noor");
    expect(profile.role).toBe("user");
    expect(profile.status).toBe("active");
    expect(profile.age_confirmed_at).not.toBeNull();
    expect(profile.onboarding_completed_at).toBeNull();
    expect(await db.admin(`select 1 from public.user_settings where user_id = $1`, [id])).toHaveLength(1);
    expect(await db.admin(`select 1 from public.user_preferences where user_id = $1`, [id])).toHaveLength(1);
    const [priv] = await db.admin(`select email_hash from public.user_private where user_id = $1`, [id]);
    expect(priv.email_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("ignores a role smuggled into sign-up metadata", async () => {
    const [{ id }] = await db.admin<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data)
       values ('sneaky@example.test', '{"display_name":"S","role":"admin","status":"active","is_verified":true}')
       returning id`,
    );
    const [p] = await db.admin(`select role, is_verified from public.profiles where id = $1`, [id]);
    expect(p.role).toBe("user");
    expect(p.is_verified).toBe(false);
  });

  it("rejects a date of birth under 18", async () => {
    const young = await db.createUser("Young", { onboarded: false });
    const d = new Date();
    d.setFullYear(d.getFullYear() - 17);
    await expectDenied(
      db.as(young, `update public.profiles set birth_date = $1 where id = $2`, [d.toISOString().slice(0, 10), young]),
      /18 and over/,
    );
  });

  it("will not finish onboarding without a photo", async () => {
    const u = await db.createUser("NoPhoto", { onboarded: false });
    await expectDenied(db.rpc(u, "complete_onboarding"), /photo/);
    await db.as(u, `insert into public.profile_photos (user_id, storage_path) values ($1, $2)`, [u, `${u}/a.jpg`]);
    await db.rpc(u, "complete_onboarding");
    const [p] = await db.admin(`select onboarding_completed_at from public.profiles where id = $1`, [u]);
    expect(p.onboarding_completed_at).not.toBeNull();
    const [ph] = await db.admin(`select is_primary from public.profile_photos where user_id = $1`, [u]);
    expect(ph.is_primary).toBe(true);
  });

  it("locks date of birth once the profile is complete", async () => {
    await expectDenied(
      db.as(ana, `update public.profiles set birth_date = '1980-01-01' where id = $1`, [ana]),
      /cannot be changed/,
    );
  });
});

describe("row level security", () => {
  it("lets a user read only their own profile row", async () => {
    const rows = await db.as<{ id: string }>(ana, `select id from public.profiles`);
    expect(rows.map((r) => r.id)).toEqual([ana]);
  });

  it("gives anonymous visitors nothing", async () => {
    await expectDenied(db.as(null, `select id from public.profiles`), /permission denied/);
    await expectDenied(db.as(null, `select public.discover_feed()`), /permission denied/);
  });

  it("blocks self-promotion to admin, self-verification and status changes", async () => {
    await expectDenied(db.as(ana, `update public.profiles set role = 'admin' where id = $1`, [ana]), /permission denied/);
    await expectDenied(db.as(ana, `update public.profiles set is_verified = true where id = $1`, [ana]), /permission denied/);
    await expectDenied(db.as(ana, `update public.profiles set status = 'active' where id = $1`, [ana]), /permission denied/);
    const [p] = await db.admin(`select role, is_verified from public.profiles where id = $1`, [ana]);
    expect(p).toMatchObject({ role: "user", is_verified: false });
  });

  it("cannot edit somebody else's profile, settings or photos", async () => {
    await db.as(ana, `update public.profiles set bio = 'hacked' where id = $1`, [ben]);
    await db.as(ana, `update public.user_settings set profile_visibility = 'hidden' where user_id = $1`, [ben]);
    await db.as(ana, `delete from public.profile_photos where user_id = $1`, [ben]);
    const [p] = await db.admin(`select bio from public.profiles where id = $1`, [ben]);
    expect(p.bio).toBeNull();
    const [s] = await db.admin(`select profile_visibility from public.user_settings where user_id = $1`, [ben]);
    expect(s.profile_visibility).toBe("everyone");
    expect(await db.admin(`select 1 from public.profile_photos where user_id = $1`, [ben])).toHaveLength(1);
  });

  it("cannot insert a photo row for someone else or outside their own folder", async () => {
    await expectDenied(
      db.as(ana, `insert into public.profile_photos (user_id, storage_path) values ($1, $2)`, [ben, `${ben}/y.jpg`]),
      /row-level security/,
    );
    await expectDenied(
      db.as(ana, `insert into public.profile_photos (user_id, storage_path) values ($1, $2)`, [ana, `${ben}/steal.jpg`]),
      /own folder/,
    );
  });

  it("keeps internal helpers and private tables out of reach", async () => {
    await expectDenied(db.as(ana, `select public.profile_detail($1, $2, true)`, [ana, ben]), /permission denied/);
    await expectDenied(db.as(ana, `select public.notify($1, 'system', null, null)`, [ben]), /permission denied/);
    await expectDenied(db.as(ana, `select * from public.user_private`), /permission denied/);
    await expectDenied(db.as(ana, `select * from public.conversations`), /permission denied/);
    await expectDenied(db.as(ana, `select * from public.analytics_events`), /permission denied/);
    await expectDenied(db.as(ana, `select contact_hash from public.blocked_contacts`), /permission denied/);
  });

  it("never returns date of birth, coordinates, role or status for another person", async () => {
    const profile = await db.rpc<Record<string, unknown>>(ana, "get_profile", { p_user: ben });
    expect(profile.display_name).toBe("Ben");
    expect(typeof profile.age).toBe("number");
    for (const key of ["birth_date", "lat", "lng", "role", "status", "email", "last_active_at"]) {
      expect(profile).not.toHaveProperty(key);
    }
  });

  it("stops direct writes to likes, matches and notifications", async () => {
    await expectDenied(
      db.as(ana, `insert into public.likes (liker_id, liked_id) values ($1, $2)`, [ben, ana]),
      /permission denied/,
    );
    await expectDenied(
      db.as(ana, `insert into public.matches (user_a, user_b) values (least($1::uuid,$2::uuid), greatest($1::uuid,$2::uuid))`, [ana, ben]),
      /permission denied/,
    );
    await expectDenied(
      db.as(ana, `insert into public.notifications (user_id, type) values ($1, 'system')`, [ben]),
      /permission denied/,
    );
  });
});

describe("administration", () => {
  it("refuses admin functions to ordinary users", async () => {
    await expectDenied(db.rpc(ana, "admin_metrics"), /Administrator access required/);
    await expectDenied(
      db.rpc(ana, "admin_set_user_status", { p_user: ben, p_status: "banned", p_reason: "because" }),
      /Administrator access required/,
    );
    await expectDenied(db.rpc(ana, "admin_search_users"), /Administrator access required/);
    expect(await db.as(ana, `select * from public.admin_audit_logs`)).toHaveLength(0);
  });

  it("lets an admin suspend and reinstate, with an audit trail and a required reason", async () => {
    const target = await db.createUser("Target");
    await expectDenied(
      db.rpc(mod, "admin_set_user_status", { p_user: target, p_status: "suspended", p_reason: " " }),
      /reason/,
    );
    await db.rpc(mod, "admin_set_user_status", { p_user: target, p_status: "suspended", p_reason: "Spam" });
    let [p] = await db.admin(`select status from public.profiles where id = $1`, [target]);
    expect(p.status).toBe("suspended");

    // A suspended account cannot use the product.
    await expectDenied(db.rpc(target, "discover_feed"), /suspended/);
    // ...and disappears for everyone else.
    expect(await db.rpc(ana, "get_profile", { p_user: target })).toBeNull();

    await db.rpc(mod, "admin_set_user_status", { p_user: target, p_status: "active", p_reason: "Appeal upheld" });
    [p] = await db.admin(`select status from public.profiles where id = $1`, [target]);
    expect(p.status).toBe("active");

    const logs = await db.admin(`select action from public.admin_audit_logs where target_id = $1 order by id`, [target]);
    expect(logs.map((l) => l.action)).toEqual(["set_user_status", "set_user_status"]);
    const actions = await db.admin(`select to_status from public.moderation_actions where user_id = $1 order by created_at`, [target]);
    expect(actions.map((a) => a.to_status)).toEqual(["suspended", "active"]);
  });

  it("does not let an admin change their own status", async () => {
    await expectDenied(
      db.rpc(mod, "admin_set_user_status", { p_user: mod, p_status: "banned", p_reason: "oops" }),
      /own status/,
    );
  });

  it("returns dashboard metrics to admins", async () => {
    const m = await db.rpc<Record<string, unknown>>(mod, "admin_metrics");
    expect(Number(m.total_registrations)).toBeGreaterThanOrEqual(3);
    expect(Array.isArray(m.registrations_by_day)).toBe(true);
    expect((m.registrations_by_day as unknown[]).length).toBe(30);
  });
  it("caps the chemistry answers shown on a profile at six, on the server", async () => {
    const u = await db.createUser("Capped");
    const qs = await db.admin<{ id: number }>(`select id from public.chemistry_questions order by id limit 7`);
    for (const q of qs.slice(0, 6)) {
      await db.as(u, `insert into public.chemistry_answers (user_id, question_id, option_index, show_on_profile) values ($1, $2, 0, true)`, [u, q.id]);
    }
    await expectDenied(
      db.as(u, `insert into public.chemistry_answers (user_id, question_id, option_index, show_on_profile) values ($1, $2, 0, true)`, [u, qs[6].id]),
      /up to six/,
    );
    await db.as(u, `insert into public.chemistry_answers (user_id, question_id, option_index, show_on_profile) values ($1, $2, 0, false)`, [u, qs[6].id]);
  });
});
