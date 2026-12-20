/**
 * Test database: an in-process Postgres (PGlite) with the real migrations applied on top of a
 * small Supabase stand-in (roles, auth.users, auth.uid(), storage tables). Queries made through
 * `as(userId)` run as the `authenticated` role with that user's JWT subject, so Row Level
 * Security, column privileges and function grants are exercised exactly as they are in production.
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");

export type Row = Record<string, unknown>;

export interface TestDb {
  pg: PGlite;
  /** Run SQL as the database owner (bypasses RLS). */
  admin: <T = Row>(sql: string, params?: unknown[]) => Promise<T[]>;
  /** Run SQL as a signed-in user. Rolls back and rethrows on error. */
  as: <T = Row>(userId: string | null, sql: string, params?: unknown[]) => Promise<T[]>;
  /** Call an RPC as a signed-in user and return its single value. */
  rpc: <T = unknown>(userId: string | null, fn: string, args?: Record<string, unknown>) => Promise<T>;
  /** Create an auth user with a finished, discoverable profile. */
  createUser: (name: string, overrides?: Partial<UserSeed>) => Promise<string>;
  close: () => Promise<void>;
}

export interface UserSeed {
  gender: string;
  city: string;
  birthDate: string;
  intentions: string[];
  onboarded: boolean;
  role: string;
  status: string;
  lat: number | null;
  lng: number | null;
}

export async function createTestDb(): Promise<TestDb> {
  const pg = new PGlite();
  await pg.exec(readFileSync(path.join(root, "tests/sql/supabase_shim.sql"), "utf8"));
  const dir = path.join(root, "supabase/migrations");
  for (const file of readdirSync(dir).sort()) {
    if (!file.endsWith(".sql")) continue;
    try {
      await pg.exec(readFileSync(path.join(dir, file), "utf8"));
    } catch (err) {
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
    }
  }

  const admin: TestDb["admin"] = async (sql, params = []) => {
    const res = await pg.query(sql, params);
    return res.rows as never[];
  };

  const as: TestDb["as"] = async (userId, sql, params = []) => {
    return pg.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [userId ?? ""]);
      await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
      const res = await tx.query(sql, params);
      return res.rows as never[];
    });
  };

  const rpc: TestDb["rpc"] = async (userId, fn, args = {}) => {
    const keys = Object.keys(args);
    const call = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
    const rows = await as<{ result: unknown }>(
      userId,
      `select public.${fn}(${call}) as result`,
      keys.map((k) => args[k]),
    );
    return rows[0]?.result as never;
  };

  let counter = 0;
  const createUser: TestDb["createUser"] = async (name, overrides = {}) => {
    counter += 1;
    const seed: UserSeed = {
      gender: "woman",
      city: "Lisbon",
      birthDate: "1992-05-10",
      intentions: ["casual", "open_to_more"],
      onboarded: true,
      role: "user",
      status: "active",
      lat: null,
      lng: null,
      ...overrides,
    };
    const email = `${name.toLowerCase().replace(/\W/g, "")}${counter}@example.test`;
    const [{ id }] = await admin<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data)
       values ($1, jsonb_build_object('display_name', $2::text, 'age_confirmed', true)) returning id`,
      [email, name],
    );
    await admin(
      `update public.profiles set birth_date = $2, gender = $3, city = $4, intentions = $5,
              role = $6, status = $7, lat = $8, lng = $9 where id = $1`,
      [id, seed.birthDate, seed.gender, seed.city, seed.intentions, seed.role, seed.status, seed.lat, seed.lng],
    );
    if (seed.onboarded) {
      await admin(
        `insert into public.profile_photos (user_id, storage_path, position, is_primary)
         values ($1, $2, 0, true)`,
        [id, `${id}/main.jpg`],
      );
      await admin(
        `update public.profiles set onboarding_completed_at = now(), onboarding_step = 6,
                last_active_at = now() where id = $1`,
        [id],
      );
    }
    return id;
  };

  return { pg, admin, as, rpc, createUser, close: () => pg.close() };
}

/** Assert that a promise rejects with a Postgres error whose message matches. */
export async function expectDenied(promise: Promise<unknown>, pattern?: RegExp): Promise<void> {
  let error: Error | null = null;
  try {
    await promise;
  } catch (err) {
    error = err as Error;
  }
  if (!error) throw new Error("Expected the query to be rejected, but it succeeded");
  if (pattern && !pattern.test(error.message)) {
    throw new Error(`Expected error matching ${pattern}, got: ${error.message}`);
  }
}
