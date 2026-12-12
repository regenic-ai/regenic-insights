import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import { openStore } from "../src/store.mjs";

describe("openStore", () => {
  it("rebuilds a database left half-reset, instead of crashing on the leftover meta table", async () => {
    const root = await mkdtemp(join(tmpdir(), "insights-store-"));
    const path = join(root, "insights.sqlite");
    try {
      const broken = new DatabaseSync(path);
      broken.exec(`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)`);
      broken.close();
      const store = openStore(path);
      assert.equal(store.meta("schema_version"), "2");
      assert.equal(store.meta("epoch"), null);
      store.database.close();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
