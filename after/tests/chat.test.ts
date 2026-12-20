import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, expectDenied, type TestDb } from "./helpers/db";

let db: TestDb;
let ana: string;
let ben: string;
let cat: string;
let conversation: string;
let match: string;

const send = (user: string, conv: string, body: string, sender = user) =>
  db.as<{ id: string }>(
    user,
    `insert into public.messages (conversation_id, sender_id, kind, body) values ($1, $2, 'text', $3) returning id`,
    [conv, sender, body],
  );

beforeAll(async () => {
  db = await createTestDb();
  ana = await db.createUser("Ana");
  ben = await db.createUser("Ben", { gender: "man" });
  cat = await db.createUser("Cat");
  await db.rpc(ana, "like_profile", { p_target: ben });
  const res = await db.rpc<{ match_id: string; conversation_id: string }>(ben, "like_profile", { p_target: ana });
  conversation = res.conversation_id;
  match = res.match_id;
});
afterAll(async () => {
  await db.close();
});

describe("chat authorization", () => {
  it("lets matched people exchange messages", async () => {
    await send(ana, conversation, "Hello Ben");
    await send(ben, conversation, "Hello Ana");
    const rows = await db.as(ana, `select body from public.messages where conversation_id = $1 order by created_at`, [conversation]);
    expect(rows.map((r) => r.body)).toEqual(["Hello Ben", "Hello Ana"]);
  });

  it("stops anyone outside the match from reading or writing", async () => {
    expect(await db.as(cat, `select * from public.messages where conversation_id = $1`, [conversation])).toHaveLength(0);
    await expectDenied(send(cat, conversation, "Let me in"), /row-level security|matched/);
    expect(await db.rpc(cat, "conversation_detail", { p_conversation: conversation })).toBeNull();
  });

  it("stops a participant from posting as the other person", async () => {
    await expectDenied(send(ana, conversation, "I am Ben, honest", ben), /row-level security|Sender mismatch/);
  });

  it("does not allow messaging without a match, even with a known conversation id", async () => {
    const dan = await db.createUser("Dan", { gender: "man" });
    await db.rpc(cat, "like_profile", { p_target: dan });
    // One-way like only: there is no conversation, and inventing one is impossible.
    await expectDenied(
      db.as(cat, `insert into public.conversations (match_id, user_a, user_b) values (gen_random_uuid(), $1, $2)`, [cat, dan]),
      /permission denied/,
    );
    await expectDenied(send(cat, "00000000-0000-0000-0000-000000000000", "hi"), /row-level security|matched/);
  });

  it("rejects empty messages and messages that are too long", async () => {
    await expectDenied(send(ana, conversation, "   "), /check/);
    await expectDenied(send(ana, conversation, "x".repeat(2001)), /check/);
  });

  it("does not allow edits, and only allows deleting your own message", async () => {
    const [{ id }] = await send(ana, conversation, "Delete me");
    await expectDenied(db.as(ana, `update public.messages set body = 'edited' where id = $1`, [id]), /permission denied/);
    await expectDenied(db.as(ben, `delete from public.messages where id = $1`, [id]), /permission denied/);
    await expectDenied(db.rpc(ben, "delete_message", { p_message: id }), /own messages/);
    await db.rpc(ana, "delete_message", { p_message: id });
    const [m] = await db.as(ben, `select body, deleted_at from public.messages where id = $1`, [id]);
    expect(m.body).toBeNull();
    expect(m.deleted_at).not.toBeNull();
  });

  it("only accepts attachments stored under the sender's own conversation folder", async () => {
    await expectDenied(
      db.as(ana, `insert into public.messages (conversation_id, sender_id, kind, media_path) values ($1, $2, 'image', $3)`, [
        conversation, ana, `other-conversation/${ana}/x.jpg`,
      ]),
      /Attachment path/,
    );
    await db.as(ana, `insert into public.messages (conversation_id, sender_id, kind, media_path) values ($1, $2, 'image', $3)`, [
      conversation, ana, `${conversation}/${ana}/x.jpg`,
    ]);
  });
});

describe("unread counts and read receipts", () => {
  it("counts unread messages per conversation and clears them when read", async () => {
    await db.rpc(ana, "mark_conversation_read", { p_conversation: conversation });
    await send(ben, conversation, "One");
    await send(ben, conversation, "Two");
    type Conv = { conversation_id: string; unread_count: number; last_message: { body: string } };
    let list = await db.rpc<Conv[]>(ana, "my_conversations");
    expect(list).toHaveLength(1);
    expect(Number(list[0].unread_count)).toBe(2);
    expect(list[0].last_message.body).toBe("Two");
    expect(Number((await db.rpc<{ messages: number }>(ana, "unread_counts")).messages)).toBe(2);
    // The sender has nothing unread.
    expect(Number((await db.rpc<Conv[]>(ben, "my_conversations"))[0].unread_count)).toBe(0);

    await db.rpc(ana, "mark_conversation_read", { p_conversation: conversation });
    list = await db.rpc<Conv[]>(ana, "my_conversations");
    expect(Number(list[0].unread_count)).toBe(0);
  });

  it("shares read receipts only when both people have them on", async () => {
    type Detail = { other_last_read_at: string | null; read_receipts: boolean };
    let d = await db.rpc<Detail>(ben, "conversation_detail", { p_conversation: conversation });
    expect(d.read_receipts).toBe(true);
    expect(d.other_last_read_at).not.toBeNull();
    await db.as(ana, `update public.user_settings set read_receipts = false where user_id = $1`, [ana]);
    d = await db.rpc<Detail>(ben, "conversation_detail", { p_conversation: conversation });
    expect(d.read_receipts).toBe(false);
    expect(d.other_last_read_at).toBeNull();
  });

  it("creates one message notification per unread conversation, without message text", async () => {
    const notes = await db.admin(`select data from public.notifications where user_id = $1 and type = 'message'`, [ana]);
    expect(notes.length).toBeLessThanOrEqual(2);
    for (const n of notes) expect(JSON.stringify(n.data)).not.toMatch(/One|Two|Hello/);
  });
});

describe("spam protection", () => {
  it("rate-limits bursts of messages", async () => {
    const a = await db.createUser("Fast");
    const b = await db.createUser("Slow", { gender: "man" });
    await db.rpc(a, "like_profile", { p_target: b });
    const { conversation_id } = await db.rpc<{ conversation_id: string }>(b, "like_profile", { p_target: a });
    for (let i = 0; i < 30; i++) await send(a, conversation_id, `msg ${i}`);
    await expectDenied(send(a, conversation_id, "one too many"), /too quickly/);
    // The other person is unaffected.
    await send(b, conversation_id, "still fine");
  });

  it("blocks the same long message pasted to many different matches", async () => {
    const spammer = await db.createUser("Spam");
    const text = "Hey gorgeous, check out my profile for something special";
    const convs: string[] = [];
    for (let i = 0; i < 4; i++) {
      const t = await db.createUser(`T${i}`, { gender: "man" });
      await db.rpc(spammer, "like_profile", { p_target: t });
      const r = await db.rpc<{ conversation_id: string }>(t, "like_profile", { p_target: spammer });
      convs.push(r.conversation_id);
    }
    await send(spammer, convs[0], text);
    await send(spammer, convs[1], text);
    await send(spammer, convs[2], text);
    await expectDenied(send(spammer, convs[3], text), /spam/);
    await send(spammer, convs[3], "A different, personal message for you");
  });
});

describe("after unmatching", () => {
  it("closes the conversation to both people", async () => {
    await db.rpc(ben, "unmatch", { p_match: match });
    await expectDenied(send(ana, conversation, "Are you there?"), /row-level security|matched/);
    expect(await db.as(ana, `select * from public.messages where conversation_id = $1`, [conversation])).toHaveLength(0);
    expect(await db.rpc<unknown[]>(ana, "my_conversations")).toHaveLength(0);
    expect(await db.rpc(ana, "conversation_detail", { p_conversation: conversation })).toBeNull();
  });
});
