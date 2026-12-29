// The site's own Postgres database (Neon, connected through Vercel).
import pg from "pg";
import schema from "@/db/schema.sql?raw";

// Dates travel to the browser as text and counts as numbers, the way the screens expect them.
pg.types.setTypeParser(pg.types.builtins.TIMESTAMPTZ, (value) => new Date(value).toISOString());
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);
pg.types.setTypeParser(pg.types.builtins.INT8, Number);

export type Client = pg.PoolClient;

let pool: pg.Pool | undefined;
let ready: Promise<void> | undefined;

function getPool() {
  pool ??= new pg.Pool({
    connectionString: process.env["DATABASE_URL"] || process.env["POSTGRES_URL"],
    max: 3,
    idleTimeoutMillis: 10_000,
  });
  return pool;
}

async function run<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  const c = await getPool().connect();
  try {
    await c.query("begin");
    const result = await fn(c);
    await c.query("commit");
    return result;
  } catch (error) {
    await c.query("rollback").catch(() => {});
    throw error;
  } finally {
    c.release();
  }
}

/** Creates the tables in an empty database. An existing one is left alone. */
async function prepare(c: Client) {
  await c.query("select pg_advisory_xact_lock(727300)");
  const { rows } = await c.query("select to_regclass('public.clients') is not null as made");
  if (!rows[0].made) await c.query(schema);
}

/** Runs work in one transaction: it all saves, or none of it does. */
export async function tx<T>(fn: (c: Client) => Promise<T>): Promise<T> {
  ready ??= run(prepare).catch((error) => {
    ready = undefined;
    throw error;
  });
  await ready;
  return run(fn);
}

/** One query, all rows. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function rows<T = any>(sql: string, values: unknown[] = []): Promise<T[]> {
  return tx(async (c) => (await c.query(sql, values)).rows as T[]);
}

/** One query, first row or null. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function row<T = any>(sql: string, values: unknown[] = []): Promise<T | null> {
  return (await rows<T>(sql, values))[0] ?? null;
}

const pgCode = (error: unknown) =>
  typeof error === "object" && error !== null && "code" in error ? String(error.code) : "";

export const isDuplicate = (error: unknown) => pgCode(error) === "23505";

/** Messages raised by the order rules are written for people. Other database errors are not. */
export const isRuleMessage = (error: unknown): error is Error =>
  error instanceof Error && pgCode(error) === "P0001";

export const isDatabaseError = (error: unknown) => /^[0-9A-Z]{5}$/.test(pgCode(error));
