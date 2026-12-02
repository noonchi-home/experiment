import { describe, it, expect } from "vitest";
import { CATALOG } from "../scripts/graphdb-bench/catalog";
import { rng } from "../scripts/graphdb-bench/rng";
import { arrowKey } from "../scripts/graphdb-bench/records";

describe("graphdb-bench 고정 목록", () => {
  it("has 40 activities, 25 with help", () => { expect(CATALOG.activities).toHaveLength(40); expect(CATALOG.activities.filter(a => a.help)).toHaveLength(25); });
  it("starts from the robot's 10 activities", () => { for (const n of ["drinking","eating","cooking","washing_dishes","watching_tv","using_phone","using_laptop","reading","grooming","resting"]) expect(CATALOG.activities.map(a => a.name)).toContain(n); });
  it("signal names are unique across activities", () => { const s = CATALOG.activities.flatMap(a => [a.startSignal, a.stopSignal, ...(a.help ? [a.help.finishSignal] : [])]); expect(new Set(s).size).toBe(s.length); });
  it("finishing map covers every help activity", () => { expect(CATALOG.finishing).toHaveLength(25); });
  it("rng is deterministic", () => { const a = rng(7), b = rng(7); expect([a.next(), a.next()]).toEqual([b.next(), b.next()]); });
  it("arrowKey joins four parts", () => { expect(arrowKey({ from: "x ongoing", signal: "Timeout", to: "x done", action: "clear cup" })).toBe("x ongoing|Timeout|x done|clear cup"); });
});
