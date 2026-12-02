import { afterEach, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { eventsStore } from "../scripts/graphdb-bench/stores/events";
import { QueryTimeout } from "../scripts/graphdb-bench/stores/sqlite-worker";
import type { Store } from "../scripts/graphdb-bench/stores/store";
import { expectHandFixtures, expectSameAsOracle } from "./graphdb-bench-helpers";

let n = 0;
const opened: { store: Store; file: string }[] = [];
/** 시험마다 임시 폴더에 새 DB 파일. 시험이 끝나면 닫고 지운다. */
function tmpStore(): Store {
  const file = join(tmpdir(), `graphdb-bench-events-${process.pid}-${Date.now()}-${n++}.db`);
  const store = eventsStore(file);
  opened.push({ store, file });
  return store;
}
afterEach(async () => {
  for (const { store, file } of opened.splice(0)) {
    await store.close();
    for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
  }
});

describe("graphdb-bench 저장소 가: 로봇 기록 표(events) 그대로", () => {
  it("answers like the oracle on hand-made edge cases", async () => {
    await expectHandFixtures(tmpStore());
  });

  it("events store answers all 8 questions like the oracle (seed 2, 45 days)", async () => {
    await expectSameAsOracle(tmpStore(), 2, 45);
  }, 300_000);

  it("runRaw stops a runaway query at timeoutMs", async () => {
    const s = tmpStore();
    await s.load([], CATALOG);
    // 시간 제한이 있어도 보통 질문은 답한다
    expect((await s.runRaw("SELECT $t + 1 AS n", { t: 41, object: "안 쓰는 값" }, 10_000)).rows).toEqual([{ n: 42 }]);
    const t0 = performance.now();
    await expect(s.runRaw("WITH RECURSIVE x(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM x) SELECT COUNT(*) AS n FROM x", {}, 500))
      .rejects.toBeInstanceOf(QueryTimeout);
    expect(performance.now() - t0).toBeLessThan(5_000);
  }, 30_000);
});
