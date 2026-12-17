import "server-only";
import pg, { type Pool as PgPool, type PoolClient } from "pg";
import { PersistenceError } from "./crypto";

export interface GuardedTransaction {
  <T>(sql: string, values: unknown[], parse: (result: unknown) => T): Promise<T>;
}

const SQLSTATE = /^[0-9A-Z]{5}$/;
const brokenConnection = (state: string) => /^(?:08|25P03|57P0[1-5])/.test(state);
const rejectedCommit = (state: string) => state !== "40003" && /^(?:22|23|40|42)/.test(state);

function sqlstate(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error) || !("severity" in error)) return "";
  return typeof error.code === "string" && SQLSTATE.test(error.code) ? error.code : "";
}

function redact(error: unknown, state: string, committing: boolean) {
  if (committing && !rejectedCommit(state)) return new PersistenceError("outcome_unknown");
  if (error instanceof PersistenceError) return error;
  if (state === "40001" || state === "55000") return new PersistenceError("fenced");
  if (state === "42501") return new PersistenceError("denied");
  if (state.startsWith("23")) return new PersistenceError("constraint");
  return new PersistenceError("unavailable");
}

/** A single short explicit transaction. No provider work or process-wide session state. */
export function guardedTransaction(pool: PgPool): GuardedTransaction {
  return async (sql, values, parse) => {
    let client: PoolClient | undefined;
    let committing = false;
    let discard = false;
    let connectionError: Error | undefined;
    const onError = (error: Error) => { connectionError ??= error; };
    try {
      if (pool.waitingCount >= 8) throw new PersistenceError("unavailable");
      client = await pool.connect();
      client.on?.("error", onError);
      await client.query("BEGIN");
      await client.query(`SELECT pg_catalog.set_config('statement_timeout', '3000ms', true),
        pg_catalog.set_config('lock_timeout', '1200ms', true),
        pg_catalog.set_config('idle_in_transaction_session_timeout', '5000ms', true)`);
      const result = await client.query<{ result: unknown }>(sql, values);
      if (result.rows.length !== 1 || !Object.hasOwn(result.rows[0], "result")) throw new PersistenceError("invalid_result");
      const parsed = parse(result.rows[0].result);
      if (connectionError) throw connectionError;
      committing = true;
      const committed = await client.query("COMMIT");
      if (connectionError) throw connectionError;
      if (committed.command === "ROLLBACK") {
        committing = false;
        throw new PersistenceError("constraint");
      }
      if (committed.command !== "COMMIT") throw new PersistenceError("invalid_result");
      return parsed;
    } catch (error) {
      const state = sqlstate(connectionError ?? error);
      discard = Boolean(connectionError) || brokenConnection(state) || (!state && !(error instanceof PersistenceError)) || (committing && !rejectedCommit(state));
      if (client && !discard) {
        try { await client.query("ROLLBACK"); } catch { discard = true; }
      }
      throw redact(error, state, committing);
    } finally {
      client?.removeListener?.("error", onError);
      client?.release(discard || Boolean(connectionError));
    }
  };
}

type Login = "thinkstep11_runtime_login" | "thinkstep11_retention_login" | "thinkstep14_policy_login";

export function restrictedPool(raw: string | undefined, login: Login) {
  try {
    const url = new URL(raw ?? "");
    const database = decodeURIComponent(url.pathname.slice(1));
    const password = decodeURIComponent(url.password);
    if (!["postgres:", "postgresql:"].includes(url.protocol) ||
        !/^ep-[a-z0-9-]+-pooler\.[a-z0-9.-]+\.neon\.tech$/.test(url.hostname) ||
        decodeURIComponent(url.username) !== login || !password || !database || database.includes("/") ||
        (url.port && url.port !== "5432")) throw new PersistenceError("configuration");
    // Assign fields explicitly. URL parameters cannot override TLS verification,
    // role, timeout or connection limits.
    const pool = new pg.Pool({ host: url.hostname, port: 5432, database, user: login, password,
      ssl: { rejectUnauthorized: true }, enableChannelBinding: true,
      max: 3, connectionTimeoutMillis: 5000, idleTimeoutMillis: 10000, query_timeout: 5000 });
    pool.on("error", () => { /* pg discards the failed idle client. No private error data reaches logs. */ });
    return pool;
  } catch {
    throw new PersistenceError("configuration");
  }
}
