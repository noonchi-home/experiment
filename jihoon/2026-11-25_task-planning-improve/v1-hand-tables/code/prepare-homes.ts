// twin-studio 집 데이터 → data/homes/<집>.json (가구·가전마다 id·종류·방·이름·좌표·방향·바닥 크기).
// 실행: node --experimental-strip-types code/prepare-homes.ts <twin-studio 폴더>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const studio = process.argv[2];
if (!studio) throw new Error("twin-studio 폴더를 주세요");
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));

for (const home of ["mokryeon_180b", "oneroom"]) {
  const dir = join(studio, "data/homes", home);
  const footprint = (type: string): [number, number] | null => {
    for (const p of [join(dir, "catalog", `${type}.json`), join(studio, "data/catalog", `${type}.json`), join(studio, "data/catalog", `${type.replace(/_\d+$/, "")}.json`)]) {
      if (existsSync(p)) return read(p).footprint ?? null;
    }
    return null;
  };
  const items: Record<string, unknown>[] = [];
  for (const o of read(join(dir, "placement.json")).items) {
    items.push({ id: o.id, type: o.type, room: o.room ?? null, label: o.label ?? null, position: o.position, facing_deg: o.facing_deg ?? 0, footprint: footprint(o.type) });
  }
  const fx = join(dir, "drawn_fixtures.json");
  if (existsSync(fx)) {
    for (const o of read(fx).items) {
      items.push({ id: o.id, type: o.kind ?? o.type, room: o.room ?? null, label: o.label ?? null, position: o.position, facing_deg: o.facing_deg ?? 0, footprint: o.footprint ?? null });
    }
  }
  const out = { home, source: `twin-studio data/homes/${home} (placement.json, drawn_fixtures.json, catalog)`, items };
  writeFileSync(new URL(`../data/homes/${home}.json`, import.meta.url), JSON.stringify(out, null, 1) + "\n");
  console.log(home, items.length, "개, 크기 모름:", items.filter((i) => !i.footprint).map((i) => i.id).join(", ") || "없음");
}
