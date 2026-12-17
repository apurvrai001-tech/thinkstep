import { EventEmitter } from "node:events";
import type { Pool } from "pg";
import { describe, expect, it, vi } from "vitest";
import { guardedTransaction } from "./transport";

const idleTimeout = () => Object.assign(new Error("private connection detail"), {code:"25P03",severity:"FATAL"});

function fakePool(query: (sql: string, client: EventEmitter) => unknown) {
  const client = Object.assign(new EventEmitter(), {
    release:vi.fn(),
    query:vi.fn(async (sql: string) => query(sql,client)),
  });
  return { client, pool:{waitingCount:0,connect:async () => client} as unknown as Pool };
}

describe("guarded transaction connection lifecycle", () => {
  it("discards an idle-timeout connection without attempting ROLLBACK", async () => {
    const {client,pool}=fakePool(sql => {
      if (sql === "SELECT fixture") throw idleTimeout();
      return {command:sql};
    });
    await expect(guardedTransaction(pool)("SELECT fixture",[],x=>x)).rejects.toMatchObject({
      code:"unavailable",message:"unavailable",
    });
    expect(client.query).not.toHaveBeenCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledExactlyOnceWith(true);
    expect(client.listenerCount("error")).toBe(0);
  });

  it("captures an asynchronous checked-out connection error and preserves unknown COMMIT outcome", async () => {
    const {client,pool}=fakePool((sql,emitter) => {
      if (sql === "SELECT fixture") return {rows:[{result:42}]};
      if (sql === "COMMIT") emitter.emit("error",idleTimeout());
      return {command:sql};
    });
    await expect(guardedTransaction(pool)("SELECT fixture",[],x=>x)).rejects.toMatchObject({
      code:"outcome_unknown",message:"outcome_unknown",
    });
    expect(client.query).not.toHaveBeenCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledExactlyOnceWith(true);
    expect(client.listenerCount("error")).toBe(0);
  });

  it("rolls back ordinary SQL failures and detaches the listener before reuse", async () => {
    const {client,pool}=fakePool(sql => {
      if (sql === "SELECT fixture") throw Object.assign(new Error("private SQL detail"),{code:"42501",severity:"ERROR"});
      return {command:sql};
    });
    await expect(guardedTransaction(pool)("SELECT fixture",[],x=>x)).rejects.toMatchObject({code:"denied",message:"denied"});
    expect(client.query).toHaveBeenCalledWith("ROLLBACK");
    expect(client.release).toHaveBeenCalledExactlyOnceWith(false);
    expect(client.listenerCount("error")).toBe(0);
  });
});
