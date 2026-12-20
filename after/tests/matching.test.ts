import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./helpers/db";

let db: TestDb;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

type LikeResult = { matched: boolean; match_id?: string; conversation_id?: string; already?: boolean };
type Card = { id: string; display_name: string };

const feedIds = async (viewer: string) =>
  ((await db.rpc<Card[]>(viewer, "discover_feed", { p_limit: 30 })) ?? []).map((c) => c.id);

describe("likes and matches", () => {
  it("creates a match only when both people like each other", async () => {
    const a = await db.createUser("Ana");
    const b = await db.createUser("Ben", { gender: "man" });

    const first = await db.rpc<LikeResult>(a, "like_profile", { p_target: b });
    expect(first.matched).toBe(false);
    expect(await db.admin(`select 1 from public.matches`)).toHaveLength(0);
    // The person who was liked is told; nobody is matched yet.
    expect(await db.admin(`select type from public.notifications where user_id = $1`, [b])).toEqual([{ type: "like" }]);

    const second = await db.rpc<LikeResult>(b, "like_profile", { p_target: a });
    expect(second.matched).toBe(true);
    expect(second.match_id).toBeTruthy();
    expect(second.conversation_id).toBeTruthy();

    const matches = await db.admin(`select user_a, user_b, status from public.matches`);
    expect(matches).toHaveLength(1);
    expect(matches[0].status).toBe("active");
    expect(await db.admin(`select 1 from public.conversations`)).toHaveLength(1);
    const notes = await db.admin(`select user_id from public.notifications where type = 'match'`);
    expect(notes.map((n) => n.user_id).sort()).toEqual([a, b].sort());
  });

  it("never duplicates a like or a match", async () => {
    const a = await db.createUser("Cleo");
    const b = await db.createUser("Dev", { gender: "man" });
    await db.rpc(a, "like_profile", { p_target: b });
    await db.rpc(a, "like_profile", { p_target: b });
    expect(await db.admin(`select 1 from public.likes where liker_id = $1 and liked_id = $2`, [a, b])).toHaveLength(1);
    expect(await db.admin(`select 1 from public.notifications where user_id = $1 and type = 'like'`, [b])).toHaveLength(1);

    await db.rpc(b, "like_profile", { p_target: a });
    const again = await db.rpc<LikeResult>(b, "like_profile", { p_target: a });
    expect(again.matched).toBe(true);
    expect(again.already).toBe(true);
    const lo = a < b ? a : b;
    const hi = a < b ? b : a;
    expect(await db.admin(`select 1 from public.matches where user_a = $1 and user_b = $2`, [lo, hi])).toHaveLength(1);
    expect(await db.admin(`select 1 from public.notifications where type = 'match' and user_id = $1`, [a])).toHaveLength(1);
  });

  it("refuses a self-like and enforces the pair ordering constraint", async () => {
    const a = await db.createUser("Eli");
    await expectDenied(db.rpc(a, "like_profile", { p_target: a }), /own profile/);
    await expectDenied(db.admin(`insert into public.likes (liker_id, liked_id) values ($1, $1)`, [a]), /check/);
    await expectDenied(db.admin(`insert into public.matches (user_a, user_b) values ($1, $1)`, [a]), /check/);
  });

  it("stores a comment on a prompt or photo with the like", async () => {
    const a = await db.createUser("Fay");
    const b = await db.createUser("Gus", { gender: "man" });
    const [prompt] = await db.admin<{ id: string }>(
      `insert into public.profile_prompts (user_id, prompt_id, answer, position)
       values ($1, (select min(id) from public.prompts), 'Long lunches', 1) returning id`,
      [b],
    );
    await db.rpc(a, "like_profile", {
      p_target: b,
      p_target_type: "prompt",
      p_target_id: prompt.id,
      p_comment: "  Same here  ",
    });
    const received = await db.rpc<Array<Record<string, unknown>>>(b, "likes_received");
    expect(received).toHaveLength(1);
    expect(received[0]).toMatchObject({ target_type: "prompt", comment: "Same here" });
    expect(received[0].context).toBeTruthy();
  });

  it("requires a finished profile and good standing to like", async () => {
    const target = await db.createUser("Hana");
    const unfinished = await db.createUser("Ivo", { onboarded: false, gender: "man" });
    const restricted = await db.createUser("Jon", { status: "restricted", gender: "man" });
    await expectDenied(db.rpc(unfinished, "like_profile", { p_target: target }), /Finish your profile/);
    await expectDenied(db.rpc(restricted, "like_profile", { p_target: target }), /restricted/);
  });

  it("unmatching ends the match for both and stops them being shown to each other again", async () => {
    const a = await db.createUser("Kai");
    const b = await db.createUser("Lou", { gender: "man" });
    await db.rpc(a, "like_profile", { p_target: b });
    const { match_id } = await db.rpc<LikeResult>(b, "like_profile", { p_target: a });

    const stranger = await db.createUser("Mia");
    await expectDenied(db.rpc(stranger, "unmatch", { p_match: match_id }), /Match not found/);

    await db.rpc(a, "unmatch", { p_match: match_id });
    const [m] = await db.admin(`select status, ended_by from public.matches where id = $1`, [match_id]);
    expect(m).toMatchObject({ status: "unmatched", ended_by: a });
    expect(await db.rpc<unknown[]>(a, "my_matches")).toHaveLength(0);
    expect(await db.rpc<unknown[]>(b, "my_matches")).toHaveLength(0);
    expect(await feedIds(a)).not.toContain(b);
    expect(await feedIds(b)).not.toContain(a);
  });
});

describe("discover feed", () => {
  it("hides people already liked or passed, and never shows yourself", async () => {
    const me = await db.createUser("Nia");
    const liked = await db.createUser("Omar", { gender: "man" });
    const passed = await db.createUser("Pia");
    const fresh = await db.createUser("Quin", { gender: "non_binary" });

    await db.rpc(me, "like_profile", { p_target: liked });
    await db.rpc(me, "pass_profile", { p_target: passed });

    const ids = await feedIds(me);
    expect(ids).toContain(fresh);
    expect(ids).not.toContain(liked);
    expect(ids).not.toContain(passed);
    expect(ids).not.toContain(me);
  });

  it("excludes suspended, banned, restricted, unfinished, hidden and incognito profiles", async () => {
    const me = await db.createUser("Rae");
    const suspended = await db.createUser("S1", { status: "suspended" });
    const banned = await db.createUser("S2", { status: "banned" });
    const restricted = await db.createUser("S3", { status: "restricted" });
    const unfinished = await db.createUser("S4", { onboarded: false });
    const hidden = await db.createUser("S5");
    const incognito = await db.createUser("S6");
    await db.as(hidden, `update public.user_settings set profile_visibility = 'hidden' where user_id = $1`, [hidden]);
    await db.as(incognito, `update public.user_settings set profile_visibility = 'liked_only' where user_id = $1`, [incognito]);

    const ids = await feedIds(me);
    for (const id of [suspended, banned, restricted, unfinished, hidden, incognito]) {
      expect(ids).not.toContain(id);
    }
    // Incognito: invisible until they like you first.
    expect(await db.rpc(me, "get_profile", { p_user: incognito })).toBeNull();
    await db.rpc(incognito, "like_profile", { p_target: me });
    expect(await db.rpc(me, "get_profile", { p_user: incognito })).not.toBeNull();
    const received = await db.rpc<Array<{ profile: Card }>>(me, "likes_received");
    expect(received.map((r) => r.profile.id)).toContain(incognito);
  });

  it("applies age, gender, intention, city and interest preferences", async () => {
    const me = await db.createUser("Tess", { city: "Porto" });
    const young = await db.createUser("U1", { birthDate: "2003-01-01", city: "Porto", gender: "man" });
    const older = await db.createUser("U2", { birthDate: "1970-01-01", city: "Porto", gender: "man" });
    const woman = await db.createUser("U3", { birthDate: "1990-01-01", city: "Porto", gender: "woman" });
    const elsewhere = await db.createUser("U4", { birthDate: "1990-01-01", city: "Faro", gender: "man" });
    const friendly = await db.createUser("U5", { birthDate: "1990-01-01", city: "Porto", gender: "man", intentions: ["friendship"] });
    const fit = await db.createUser("U6", { birthDate: "1990-01-01", city: "porto", gender: "man", intentions: ["long_term"] });

    const [{ id: interest }] = await db.admin<{ id: number }>(`select id from public.interests order by id limit 1`);
    await db.admin(`insert into public.user_interests (user_id, interest_id) values ($1, $2)`, [fit, interest]);

    await db.as(
      me,
      `update public.user_preferences
       set min_age = 30, max_age = 45, genders = '{man}', intentions = '{long_term}', city = 'Porto', interest_ids = $2
       where user_id = $1`,
      [me, [interest]],
    );
    const ids = await feedIds(me);
    expect(ids).toEqual([fit]);
    for (const id of [young, older, woman, elsewhere, friendly]) expect(ids).not.toContain(id);
  });

  it("respects the other person's preferences too", async () => {
    const me = await db.createUser("Vera", { birthDate: "1975-03-03", gender: "woman" });
    const wantsYounger = await db.createUser("W1", { gender: "man" });
    const wantsMen = await db.createUser("W2", { gender: "man" });
    const open = await db.createUser("W3", { gender: "man" });
    await db.as(wantsYounger, `update public.user_preferences set max_age = 35 where user_id = $1`, [wantsYounger]);
    await db.as(wantsMen, `update public.user_preferences set genders = '{man}' where user_id = $1`, [wantsMen]);
    const ids = await feedIds(me);
    expect(ids).toContain(open);
    expect(ids).not.toContain(wantsYounger);
    expect(ids).not.toContain(wantsMen);
  });

  it("filters by distance using city-level coordinates and only reports a coarse band", async () => {
    const me = await db.createUser("Xan", { lat: 38.7223, lng: -9.1393 });
    const near = await db.createUser("Y1", { lat: 38.8, lng: -9.2, gender: "man" });
    const far = await db.createUser("Y2", { lat: 41.15, lng: -8.61, gender: "man" });
    await db.as(me, `update public.user_preferences set max_distance_km = 50 where user_id = $1`, [me]);
    const feed = await db.rpc<Array<Record<string, unknown>>>(me, "discover_feed", { p_limit: 30 });
    const ids = feed.map((c) => c.id);
    expect(ids).toContain(near);
    expect(ids).not.toContain(far);
    const card = feed.find((c) => c.id === near)!;
    expect(card.distance).toMatch(/Nearby|Within/);
    expect(JSON.stringify(card)).not.toMatch(/38\.8|-9\.2/);
    // Stored coordinates are rounded to 0.1 of a degree.
    const [p] = await db.admin(`select lat::text from public.profiles where id = $1`, [me]);
    expect(p.lat).toBe("38.7");
  });

  it("paginates with a keyset cursor without repeating anyone", async () => {
    const me = await db.createUser("Zed", { city: "Pagetown" });
    await db.as(me, `update public.user_preferences set city = 'Pagetown' where user_id = $1`, [me]);
    const made: string[] = [];
    for (let i = 0; i < 7; i++) made.push(await db.createUser(`P${i}`, { city: "Pagetown", gender: "man" }));

    type Page = Array<{ id: string; sort_ts: string }>;
    const seen: string[] = [];
    let cursor: { ts: string; id: string } | null = null;
    for (let guard = 0; guard < 5; guard++) {
      const page: Page = await db.rpc<Page>(me, "discover_feed", {
        p_limit: 3,
        p_before_ts: cursor?.ts ?? null,
        p_before_id: cursor?.id ?? null,
      });
      if (page.length === 0) break;
      seen.push(...page.map((p) => p.id));
      const last = page[page.length - 1];
      cursor = { ts: last.sort_ts, id: last.id };
    }
    expect(seen.sort()).toEqual([...made].sort());
    expect(new Set(seen).size).toBe(seen.length);
  });
});
