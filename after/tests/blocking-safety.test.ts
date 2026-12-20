import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

type Card = { id: string };
const feedIds = async (viewer: string) =>
  ((await db.rpc<Card[]>(viewer, "discover_feed", { p_limit: 30 })) ?? []).map((c) => c.id);

async function matchPair(a: string, b: string) {
  await db.rpc(a, "like_profile", { p_target: b });
  return db.rpc<{ match_id: string; conversation_id: string }>(b, "like_profile", { p_target: a });
}

describe("blocking", () => {
  it("hides both people from each other everywhere and ends their match", async () => {
    const a = await db.createUser("Ana");
    const b = await db.createUser("Ben", { gender: "man" });
    const { conversation_id } = await matchPair(a, b);
    await db.as(a, `insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'hi')`, [conversation_id, a]);

    await db.rpc(a, "block_user", { p_target: b });

    expect(await db.rpc(a, "get_profile", { p_user: b })).toBeNull();
    expect(await db.rpc(b, "get_profile", { p_user: a })).toBeNull();
    expect(await feedIds(a)).not.toContain(b);
    expect(await feedIds(b)).not.toContain(a);
    expect(await db.rpc<unknown[]>(b, "my_matches")).toHaveLength(0);
    expect(await db.rpc<unknown[]>(b, "my_conversations")).toHaveLength(0);
    expect(await db.as(b, `select * from public.messages where conversation_id = $1`, [conversation_id])).toHaveLength(0);
    await expectDenied(
      db.as(b, `insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'why?')`, [conversation_id, b]),
      /row-level security|matched/,
    );
    await expectDenied(db.rpc(b, "like_profile", { p_target: a }), /not available/);
    expect(await db.admin(`select 1 from public.notifications where user_id = $1 and actor_id = $2`, [b, a])).toHaveLength(0);
  });

  it("does not tell the blocked person who blocked them", async () => {
    const a = await db.createUser("Cleo");
    const b = await db.createUser("Dev", { gender: "man" });
    await db.rpc(a, "block_user", { p_target: b });
    expect(await db.as(b, `select * from public.blocks`)).toHaveLength(0);
    expect(await db.as(a, `select blocked_id from public.blocks`)).toEqual([{ blocked_id: b }]);
  });

  it("can be undone, but does not restore the old match", async () => {
    const a = await db.createUser("Eve");
    const b = await db.createUser("Finn", { gender: "man" });
    await matchPair(a, b);
    await db.rpc(a, "block_user", { p_target: b });
    await db.rpc(a, "unblock_user", { p_target: b });
    expect(await db.rpc(b, "get_profile", { p_user: a })).not.toBeNull();
    expect(await db.rpc<unknown[]>(a, "my_matches")).toHaveLength(0);
  });

  it("refuses blocking yourself", async () => {
    const a = await db.createUser("Gil");
    await expectDenied(db.rpc(a, "block_user", { p_target: a }), /yourself/);
  });

  it("contact blocking hides people by email without storing the address", async () => {
    const me = await db.createUser("Hana");
    const boss = await db.createUser("Boss", { gender: "man" });
    const [{ email }] = await db.admin<{ email: string }>(`select email from auth.users where id = $1`, [boss]);
    expect(await feedIds(me)).toContain(boss);

    await db.rpc(me, "add_blocked_contact", { p_contact: `  ${email.toUpperCase()} ` });
    expect(await feedIds(me)).not.toContain(boss);
    expect(await feedIds(boss)).not.toContain(me);
    expect(await db.rpc(boss, "get_profile", { p_user: me })).toBeNull();

    const [row] = await db.admin(`select contact_hash, label from public.blocked_contacts where user_id = $1`, [me]);
    expect(row.contact_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(row.label).not.toContain(email.split("@")[0]);
    await expectDenied(db.rpc(me, "add_blocked_contact", { p_contact: "not a contact" }), /email address or a phone/);
  });
});

describe("private photos", () => {
  it("are visible only to a match the owner has explicitly said yes to", async () => {
    const owner = await db.createUser("Iris");
    const viewer = await db.createUser("Jack", { gender: "man" });
    const stranger = await db.createUser("Kim");
    const path = `${owner}/private-1.jpg`;
    await db.as(owner, `insert into public.profile_photos (user_id, storage_path, is_private) values ($1, $2, true)`, [owner, path]);

    const canSee = async (who: string) =>
      (await db.as<{ ok: boolean }>(who, `select public.can_view_photo($1) as ok`, [path]))[0].ok;

    expect(await canSee(owner)).toBe(true);
    expect(await canSee(viewer)).toBe(false);
    // Public photo is fine; private is not.
    expect((await db.as<{ ok: boolean }>(viewer, `select public.can_view_photo($1) as ok`, [`${owner}/main.jpg`]))[0].ok).toBe(true);

    await expectDenied(db.rpc(viewer, "request_private_photos", { p_owner: owner }), /match/);
    await expectDenied(db.rpc(owner, "set_private_photo_access", { p_viewer: stranger, p_grant: true }), /match/);

    await matchPair(owner, viewer);
    await db.rpc(viewer, "request_private_photos", { p_owner: owner });
    expect(await canSee(viewer)).toBe(false);
    let profile = await db.rpc<{ photos: Array<{ is_private: boolean }>; private_access: string; private_photo_count: number }>(
      viewer, "get_profile", { p_user: owner });
    expect(profile.private_access).toBe("requested");
    expect(Number(profile.private_photo_count)).toBe(1);
    expect(profile.photos.some((p) => p.is_private)).toBe(false);

    // The viewer cannot grant themselves access.
    await expectDenied(
      db.as(viewer, `update public.private_photo_permissions set status = 'granted' where viewer_id = $1`, [viewer]),
      /permission denied/,
    );

    await db.rpc(owner, "set_private_photo_access", { p_viewer: viewer, p_grant: true });
    expect(await canSee(viewer)).toBe(true);
    expect(await canSee(stranger)).toBe(false);
    profile = await db.rpc(viewer, "get_profile", { p_user: owner });
    expect(profile.photos.some((p) => p.is_private)).toBe(true);

    await db.rpc(owner, "set_private_photo_access", { p_viewer: viewer, p_grant: false });
    expect(await canSee(viewer)).toBe(false);
  });

  it("stop being visible when the match ends", async () => {
    const owner = await db.createUser("Lena");
    const viewer = await db.createUser("Max", { gender: "man" });
    const path = `${owner}/p.jpg`;
    await db.as(owner, `insert into public.profile_photos (user_id, storage_path, is_private) values ($1, $2, true)`, [owner, path]);
    const { match_id } = await matchPair(owner, viewer);
    await db.rpc(owner, "set_private_photo_access", { p_viewer: viewer, p_grant: true });
    await db.rpc(viewer, "unmatch", { p_match: match_id });
    expect((await db.as<{ ok: boolean }>(viewer, `select public.can_view_photo($1) as ok`, [path]))[0].ok).toBe(false);
  });

  it("limits each person to six public and six private photos", async () => {
    const u = await db.createUser("Nico");
    for (let i = 0; i < 5; i++) {
      await db.as(u, `insert into public.profile_photos (user_id, storage_path) values ($1, $2)`, [u, `${u}/extra-${i}.jpg`]);
    }
    await expectDenied(
      db.as(u, `insert into public.profile_photos (user_id, storage_path) values ($1, $2)`, [u, `${u}/seventh.jpg`]),
      /up to six/,
    );
  });
});

describe("reports", () => {
  it("records a report once and rejects duplicates and self-reports", async () => {
    const a = await db.createUser("Olga");
    const b = await db.createUser("Pete", { gender: "man" });
    const id = await db.rpc<string>(a, "submit_report", {
      p_reported_user: b, p_target_type: "profile", p_target_id: null, p_category: "spam", p_details: "Sells things",
    });
    expect(id).toBeTruthy();
    await expectDenied(
      db.rpc(a, "submit_report", { p_reported_user: b, p_target_type: "profile", p_target_id: null, p_category: "spam" }),
      /already reported/,
    );
    await expectDenied(
      db.rpc(a, "submit_report", { p_reported_user: a, p_target_type: "profile", p_target_id: null, p_category: "spam" }),
      /who you are reporting/,
    );
    // The reported person cannot see reports about them.
    expect(await db.as(b, `select * from public.reports`)).toHaveLength(0);
    expect(await db.as(a, `select * from public.reports`)).toHaveLength(1);
  });

  it("places an account on hold after an underage report, pending human review", async () => {
    const a = await db.createUser("Quinn");
    const b = await db.createUser("Rob", { gender: "man" });
    await db.rpc(a, "submit_report", { p_reported_user: b, p_target_type: "profile", p_target_id: null, p_category: "underage" });
    const [p] = await db.admin(`select status from public.profiles where id = $1`, [b]);
    expect(p.status).toBe("restricted");
    expect(await feedIds(a)).not.toContain(b);
    const [action] = await db.admin(`select action, to_status from public.moderation_actions where user_id = $1`, [b]);
    expect(action).toMatchObject({ action: "auto_flag", to_status: "restricted" });
  });

  it("moves an account to under review after reports from three different people", async () => {
    const target = await db.createUser("Sam", { gender: "man" });
    for (const name of ["R1", "R2", "R3"]) {
      const r = await db.createUser(name);
      await db.rpc(r, "submit_report", { p_reported_user: target, p_target_type: "profile", p_target_id: null, p_category: "harassment" });
    }
    const [p] = await db.admin(`select status from public.profiles where id = $1`, [target]);
    expect(p.status).toBe("under_review");
  });

  it("only accepts a message report from someone in that conversation", async () => {
    const a = await db.createUser("Tara");
    const b = await db.createUser("Udo", { gender: "man" });
    const outsider = await db.createUser("Val");
    const { conversation_id } = await matchPair(a, b);
    const [{ id: msg }] = await db.as<{ id: string }>(
      b, `insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'rude') returning id`, [conversation_id, b]);
    await expectDenied(
      db.rpc(outsider, "submit_report", { p_reported_user: b, p_target_type: "message", p_target_id: msg, p_category: "harassment" }),
      /Message not found/,
    );
    await db.rpc(a, "submit_report", { p_reported_user: b, p_target_type: "message", p_target_id: msg, p_category: "harassment" });

    const mod = await db.createUser("Mod", { role: "moderator" });
    const reports = await db.rpc<Array<{ context: { body: string } | null; target_type: string }>>(mod, "admin_list_reports", { p_status: "open" });
    const mine = reports.find((r) => r.target_type === "message");
    expect(mine?.context?.body).toBe("rude");
  });
});

describe("personal ads", () => {
  const ad = (user: string, overrides: Record<string, unknown> = {}) => {
    const row = {
      title: "Coffee and a walk by the river",
      description: "Looking for good conversation over a flat white this weekend.",
      category: "coffee", city: "Lisbon", availability: "This weekend", intention: "open_to_more",
      ...overrides,
    };
    return db.as<{ id: string; moderation_status: string }>(
      user,
      `insert into public.personal_ads (user_id, title, description, category, city, availability, intention)
       values ($1, $2, $3, $4, $5, $6, $7) returning id, moderation_status`,
      [user, row.title, row.description, row.category, row.city, row.availability, row.intention],
    );
  };

  it("publishes a clean ad and lists it for other people, not the author", async () => {
    const author = await db.createUser("Wren");
    const reader = await db.createUser("Xavi", { gender: "man" });
    const [created] = await ad(author);
    expect(created.moderation_status).toBe("approved");
    const forReader = await db.rpc<Array<{ id: string; owner: { id: string } }>>(reader, "browse_ads", {});
    expect(forReader.map((a) => a.id)).toContain(created.id);
    expect(forReader[0].owner.id).toBe(author);
    const forAuthor = await db.rpc<Array<{ id: string }>>(author, "browse_ads", {});
    expect(forAuthor.map((a) => a.id)).not.toContain(created.id);
  });

  it("holds ads with solicitation, contact details or links for review", async () => {
    const author = await db.createUser("Yara");
    const reader = await db.createUser("Zane", { gender: "man" });
    const [a1] = await ad(author, { description: "Generous company wanted, my rates are on request." });
    const [a2] = await ad(author, { description: "Message me on telegram or call +44 7700 900123 tonight." });
    expect(a1.moderation_status).toBe("pending_review");
    expect(a2.moderation_status).toBe("pending_review");
    const listed = (await db.rpc<Array<{ id: string }>>(reader, "browse_ads", {})).map((a) => a.id);
    expect(listed).not.toContain(a1.id);
    expect(listed).not.toContain(a2.id);
    // The author cannot approve their own ad.
    await expectDenied(
      db.as(author, `update public.personal_ads set moderation_status = 'approved' where id = $1`, [a1.id]),
      /permission denied/,
    );
  });

  it("cannot be created for someone else, and caps active ads at three", async () => {
    const a = await db.createUser("Abe", { gender: "man" });
    const b = await db.createUser("Bea");
    await expectDenied(
      db.as(a, `insert into public.personal_ads (user_id, title, description, category, city, availability, intention)
                values ($1, 'A fine title', 'A fine description indeed', 'coffee', 'Lisbon', 'Soon', 'casual')`, [b]),
      /row-level security/,
    );
    await ad(a); await ad(a); await ad(a);
    await expectDenied(ad(a), /three active ads/);
  });

  it("turns interest in an ad into a like, and into a match when the author likes back", async () => {
    const author = await db.createUser("Cora");
    const fan = await db.createUser("Dax", { gender: "man" });
    const [created] = await ad(author);
    await expectDenied(db.rpc(author, "express_ad_interest", { p_ad: created.id }), /own ad/);

    const res = await db.rpc<{ matched: boolean }>(fan, "express_ad_interest", { p_ad: created.id, p_note: "I know a place" });
    expect(res.matched).toBe(false);
    const received = await db.rpc<Array<Record<string, unknown>>>(author, "likes_received");
    expect(received[0]).toMatchObject({ target_type: "ad", comment: "I know a place", context: "Coffee and a walk by the river" });
    const notes = await db.admin(`select type from public.notifications where user_id = $1`, [author]);
    expect(notes.map((n) => n.type)).toEqual(["ad_interest"]);

    const back = await db.rpc<{ matched: boolean }>(author, "like_profile", { p_target: fan });
    expect(back.matched).toBe(true);
  });

  it("lets a moderator remove an ad, which the author can no longer edit", async () => {
    const author = await db.createUser("Edie");
    const mod = await db.createUser("Mod2", { role: "moderator" });
    const [created] = await ad(author);
    await db.rpc(mod, "admin_set_ad_status", { p_ad: created.id, p_status: "removed", p_reason: "Spam" });
    await expectDenied(
      db.as(author, `update public.personal_ads set is_active = true where id = $1`, [created.id]),
      /removed by moderation/,
    );
  });
});

describe("account deletion", () => {
  it("removes everything belonging to the person when their auth user is deleted", async () => {
    const a = await db.createUser("Gone");
    const b = await db.createUser("Stays", { gender: "man" });
    const { conversation_id } = await matchPair(a, b);
    await db.as(a, `insert into public.messages (conversation_id, sender_id, body) values ($1, $2, 'bye')`, [conversation_id, a]);
    await db.admin(`delete from auth.users where id = $1`, [a]);
    for (const table of ["profiles", "user_settings", "user_preferences", "user_private", "profile_photos"]) {
      const col = table === "profiles" ? "id" : "user_id";
      expect(await db.admin(`select 1 from public.${table} where ${col} = $1`, [a])).toHaveLength(0);
    }
    expect(await db.admin(`select 1 from public.messages where conversation_id = $1`, [conversation_id])).toHaveLength(0);
    expect(await db.rpc<unknown[]>(b, "my_matches")).toHaveLength(0);
    expect(await db.admin(`select 1 from public.likes where liker_id = $1 or liked_id = $1`, [a])).toHaveLength(0);
  });
});
