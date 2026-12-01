// A/B (사용자 결정 2026-12-02 둘째): 같은 녹화 사진·같은 5장 창으로 gpt-5.5에 A(지금 스키마)와 B(낱말장 장면 그래프)를 묻는다.
// 실행: node --env-file=<.env 경로> --import tsx ab.mts run   (키 파일은 경로로만 넘긴다)
//       node --import tsx ab.mts analyze
import { DatabaseSync } from "node:sqlite";
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// NOONCHI_DIR: noonchi 저장소 작업 트리, SESSION_DIR: 녹화 실행 폴더(사진 캐시가 있는 곳, 이 저장소에는 넣지 않음)
const repo = pathToFileURL((process.env.NOONCHI_DIR ?? "noonchi") + "/").href;
const { VlmClient } = await import(repo + "src/infer/vlm.ts");
const { analyzeScene, frameCaptions } = await import(repo + "src/observe/scene.ts");
const { accepts } = await import(repo + "src/world/index.ts");

const here = fileURLToPath(new URL(".", import.meta.url));
const session = process.env.SESSION_DIR ?? "resident-run-aapAOk";
const TAKES = [
  { name: "04", ref: "44fd268a9ac74ea9320b61001fed991ba016a125af5e78d6ab269c55cb4f9021", cache: "production-mixed-recovery", from: 20000, to: 45000 },
  { name: "07", ref: "5e5973df75e773e61b03a0a3939240ad6dfd8d9cbc94e3abb30037f9ad4c8b71", cache: "production-mixed-recovery", from: 45000, to: 75000 },
  { name: "02", ref: "9ecb462fa9f44d2d4f003b06785ab615a38f0dffd4daba84cecf219fdb1f2579", cache: "production-scenes", from: 15000, to: 25000 },
];

// --- B: vocabulary-only scene graph (every value an enum, no free text) ---
const ENTITIES = ["person_1", "person_2", "camera_holder", "cup_1", "cup_2", "cup_3", "bottle_1", "tv_1", "remote_1", "book_1",
  "chair", "dining_table", "couch", "sink", "counter", "coffee_table", "floor", "shelf", "refrigerator"] as const;
const RELATIONS = ["sitting_on", "standing_at", "walking_toward", "walking_away_from", "holding", "mouth_on", "pouring_into",
  "looking_at", "placed_on", "inside", "screen_on", "screen_off"] as const;
const PLACES = ["dining_table", "sink", "counter", "couch", "coffee_table", "floor", "shelf", "hand", "tv_stand", "none", "unknown"] as const;
const OBJECTS = [...ENTITIES, "none"] as const;
const B_SCHEMA = { type: "object", additionalProperties: false, required: ["relations"], properties: {
  relations: { type: "array", items: { type: "object", additionalProperties: false, required: ["subject", "relation", "object", "place"], properties: {
    subject: { type: "string", enum: ENTITIES }, relation: { type: "string", enum: RELATIONS },
    object: { type: "string", enum: OBJECTS }, place: { type: "string", enum: PLACES } } } } } };
const B_PROMPT = [
  "You see photos from a handheld phone camera in a home, oldest first. Describe ONLY the CURRENT (last) photo as a scene graph.",
  "Each relation is {subject, relation, object, place} using only the given words. No free text.",
  "person_1 is the resident in view; camera_holder is the person holding the phone (their hand may enter the photo).",
  "cup_1 is the resident's drinking cup (the cup on the dining table or in the resident's hand); other cups are cup_2, cup_3 only if a second distinct cup is clearly visible.",
  "Atomic facts only: sitting_on (chair/couch), standing_at, walking_toward / walking_away_from (the place the person moves relative to), holding (object in hand),",
  "mouth_on (the rim of that cup touches the person's lips in CURRENT), pouring_into (a visible liquid stream from the held vessel into that cup), looking_at,",
  "placed_on (object resting on a furnishing), inside (object inside the sink), screen_on / screen_off (tv_1, object none).",
  "place is where the subject is. Report every person, cup, bottle and TV visible in CURRENT. If nothing applies, return an empty list.",
].join(" ");
type Rel = { subject: string; relation: string; object: string; place: string };
const parseB = (raw: string) => {
  const v = JSON.parse(raw) as { relations: Rel[] };
  if (!Array.isArray(v.relations)) throw Error("relations");
  for (const r of v.relations) if (!ENTITIES.includes(r.subject as never) || !RELATIONS.includes(r.relation as never) ||
    !OBJECTS.includes(r.object as never) || !PLACES.includes(r.place as never)) throw Error("vocabulary");
  return v;
};

// --- the same recorded photos and 5-photo window for A and B ---
type Packet = { index: number; offsetMs: number; jpegSha: string; dataSha: string; scene: boolean; width: number; height: number };
function packets(take: typeof TAKES[number]) {
  const dir = join(session, take.cache, take.ref);
  const db = new DatabaseSync(join(dir, "footage.sqlite"), { readOnly: true });
  const all: Packet[] = [];
  for (const row of db.prepare("SELECT result FROM blocks ORDER BY first").all() as { result: string }[]) all.push(...JSON.parse(row.result).packets);
  db.close();
  const scenes = all.filter(p => p.scene);
  return scenes.filter(p => p.offsetMs >= take.from && p.offsetMs <= take.to).map(p => {
    const saved = JSON.parse(readFileSync(join(dir, "packets", p.index + ".json"), "utf8"));
    const listed: number[] | undefined = saved.sceneInputs?.map((x: { offsetMs: number }) => x.offsetMs);
    const window = (listed ?? scenes.filter(s => s.offsetMs >= saved.firstOffsetMs && s.offsetMs <= p.offsetMs).map(s => s.offsetMs)).slice(-5);
    const photos = window.map(ms => all.find(x => x.offsetMs === ms)!).filter(Boolean);
    const frames = photos.map(x => {
      const jpeg = readFileSync(join(dir, "packets", x.index + ".jpg"));
      return { id: "source-" + x.index, capturedAtMs: x.offsetMs, latestAtMs: x.offsetMs, width: x.width, height: x.height, jpeg,
        sha256: createHash("sha256").update(jpeg).digest("hex"), eye: null, view: null };
    });
    const dets = saved.detection.detections.filter(accepts).map((d: { label: string; box: number[]; score: number; foot?: number[] }, i: number) =>
      ({ id: "d" + (i + 1), class: d.label, box: d.box, score: d.score, foot: d.foot }));
    return { offsetMs: p.offsetMs, frames, dets };
  });
}

// --- calls: latency and tokens per answer ---
function client(effort: string, log: { tokens: number; reasoning: number; status: number }[]) {
  const fetchImpl: typeof fetch = async (url, init) => {
    const res = await fetch(url, init);
    const body = await res.clone().json().catch(() => null) as { usage?: { completion_tokens?: number; completion_tokens_details?: { reasoning_tokens?: number } } } | null;
    log.push({ status: res.status, tokens: body?.usage?.completion_tokens ?? 0, reasoning: body?.usage?.completion_tokens_details?.reasoning_tokens ?? 0 });
    return res;
  };
  return new VlmClient({ baseUrl: "https://api.openai.com/v1", model: "gpt-5.5", apiKey: process.env.OPENAI_API_KEY ?? "",
    extraBody: { reasoning_effort: effort, max_completion_tokens: 6500 } }, { fetchImpl, timeoutMs: 180000 });
}
async function lowestEffort() {
  for (const effort of ["none", "minimal", "low"]) {
    const log: { tokens: number; reasoning: number; status: number }[] = [];
    const r = await client(effort, log).json({ prompt: 'Reply {"ok":true}.', images: [], schema: { name: "probe", schema:
      { type: "object", additionalProperties: false, required: ["ok"], properties: { ok: { type: "boolean" } } } }, parse: JSON.parse, maxAttempts: 1 });
    if (r.value) return effort;
  }
  throw Error("no reasoning effort accepted");
}
async function pool<T>(jobs: (() => Promise<T>)[], width: number) {
  let next = 0;
  await Promise.all(Array.from({ length: width }, async () => { while (next < jobs.length) await jobs[next++]!(); }));
}

// One extra range with one schema and effort: run-range <take> <from> <to> <A|B> <effort>
if (process.argv[2] === "run-range") {
  const [, , , name, from, to, schema, effort] = process.argv;
  const base = TAKES.find(t => t.name === name)!;
  const take = { ...base, from: +from!, to: +to! };
  const out = join(here, "results", `${name}-${schema}-${effort}-${from}-${to}.jsonl`);
  const jobs = packets(take).map(p => async () => {
    const log: { tokens: number; reasoning: number; status: number }[] = [];
    const vlm = client(effort!, log);
    const started = Date.now();
    const r = await vlm.json({ prompt: B_PROMPT, texts: [`Detections: ${JSON.stringify(p.dets.map((d: { id: string; class: string; box: number[] }) => ({ id: d.id, class: d.class, box: d.box.map(Math.round) })))}`],
      images: p.frames.map(f => f.jpeg), captions: frameCaptions(p.frames), schema: { name: "scene_graph", schema: B_SCHEMA }, parse: parseB });
    appendFileSync(out, JSON.stringify({ take: name, schema, effort, offsetMs: p.offsetMs, photos: p.frames.map(f => f.capturedAtMs),
      latencyMs: Date.now() - started, calls: log, answer: r.value, error: r.error ?? null }) + "\n");
  });
  await pool(jobs, 6);
  console.log("done", jobs.length);
}

if (process.argv[2] === "run") {
  const lowest = await lowestEffort();
  console.log("lowest accepted reasoning_effort:", lowest);
  const jobs: (() => Promise<void>)[] = [];
  for (const take of TAKES) {
    for (const p of packets(take)) for (const effort of [...new Set([lowest, "low"])]) for (const schema of ["A", "B"] as const) {
      const out = join(here, "results", `${take.name}-${schema}-${effort}.jsonl`);
      jobs.push(async () => {
        const log: { tokens: number; reasoning: number; status: number }[] = [];
        const vlm = client(effort, log);
        const started = Date.now();
        const r = schema === "A" ? await analyzeScene(vlm, p.frames, p.dets, undefined, undefined, p.frames[0]!.capturedAtMs)
          : await vlm.json({ prompt: B_PROMPT, texts: [`Detections: ${JSON.stringify(p.dets.map((d: { id: string; class: string; box: number[] }) => ({ id: d.id, class: d.class, box: d.box.map(Math.round) })))}`],
            images: p.frames.map(f => f.jpeg), captions: frameCaptions(p.frames), schema: { name: "scene_graph", schema: B_SCHEMA }, parse: parseB })
            .then(x => ({ scene: x.value, error: x.error }));
        appendFileSync(out, JSON.stringify({ take: take.name, schema, effort, offsetMs: p.offsetMs, photos: p.frames.map(f => f.capturedAtMs),
          latencyMs: Date.now() - started, calls: log, answer: r.scene, error: (r as { error?: string }).error ?? null }) + "\n");
        process.stdout.write(".");
      });
    }
  }
  console.log("calls", jobs.length);
  await pool(jobs, 6);
  console.log("\ndone");
}

// --- analysis ---
if (process.argv[2] === "analyze") {
  type Row = { take: string; schema: "A" | "B"; effort: string; offsetMs: number; latencyMs: number; calls: { tokens: number; reasoning: number; status: number }[];
    answer: any; error: string | null };
  const rows: Row[] = [];
  for (const take of TAKES) for (const s of ["A", "B"]) for (const e of ["none", "minimal", "low"]) {
    const f = join(here, "results", `${take.name}-${s}-${e}.jsonl`);
    if (existsSync(f)) rows.push(...readFileSync(f, "utf8").trim().split("\n").map(l => JSON.parse(l) as Row));
  }
  const detsAt = new Map<string, Map<number, { id: string; class: string }[]>>();
  for (const take of TAKES) detsAt.set(take.name, new Map(packets(take).map(p => [p.offsetMs, p.dets])));
  const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]! : NaN; };
  // per-photo facts in the same words for both schemas
  type Facts = { present: boolean; sit: boolean; hold: boolean; mouth: boolean; drink: boolean; pour: boolean; cupOnTable: boolean; away: boolean;
    atTable: boolean; tvOn: boolean; tvOff: boolean; cups: number; sig: string };
  function factsA(r: Row): Facts {
    const a = r.answer, h = a?.household ?? {}, dets = detsAt.get(r.take)!.get(r.offsetMs) ?? [];
    const cls = new Map<string, string>([...dets.map(d => [d.id, d.class] as const), ...(a?.objects ?? []).map((o: any) => [o.id, o.cls] as const)]);
    const obs: { object_id: string; state: string }[] = a?.observations ?? [];
    const st = (c: string, s: string) => obs.some(o => cls.get(o.object_id) === c && o.state === s);
    const cupIds = new Set((a?.objects ?? []).filter((o: any) => o.cls === "cup").map((o: any) => o.id));
    const pairs = obs.map(o => `${cls.get(o.object_id) ?? "?"}:${o.state}`);
    const present = (h.people?.length ?? 0) > 0;
    return { present, sit: st("person", "sitting"), hold: st("cup", "in_hand"), mouth: !!h.cup_drinking, drink: !!h.cup_drinking, pour: !!h.cup_pouring,
      cupOnTable: !!h.cup_on_dining_table, away: h.cup_motion?.action === "leave", atTable: present && !!h.cup_on_dining_table,
      tvOn: st("tv", "screen_on"), tvOff: st("tv", "screen_off"), cups: cupIds.size,
      sig: [...new Set([`people:${h.people?.length ?? 0}`, `table_cup:${!!h.cup_on_dining_table}`, `sip:${!!h.cup_drinking}`, `pour:${!!h.cup_pouring}`, ...pairs])].sort().join("|") };
  }
  function factsB(r: Row): Facts {
    const rel: Rel[] = r.answer?.relations ?? [];
    const has = (s: string, rr: string, o?: string) => rel.some(x => x.subject === s && x.relation === rr && (!o || x.object === o));
    const atTable = rel.some(x => x.subject === "person_1" && ["sitting_on", "standing_at", "walking_toward"].includes(x.relation) &&
      (x.place === "dining_table" || x.object === "dining_table" || x.object === "chair"));
    return { present: rel.some(x => x.subject === "person_1"), sit: has("person_1", "sitting_on"), hold: has("person_1", "holding", "cup_1"),
      mouth: has("person_1", "mouth_on", "cup_1"), drink: false, pour: has("person_1", "pouring_into", "cup_1"),
      cupOnTable: rel.some(x => x.subject === "cup_1" && x.relation === "placed_on" && (x.object === "dining_table" || x.place === "dining_table")),
      away: has("person_1", "walking_away_from"), atTable, tvOn: has("tv_1", "screen_on"), tvOff: has("tv_1", "screen_off"),
      cups: new Set(rel.flatMap(x => [x.subject, x.object]).filter(x => /^cup_/.test(x))).size,
      sig: [...new Set(rel.map(x => `${x.subject}|${x.relation}|${x.object}|${x.place}`))].sort().join(";") };
  }
  const series = new Map<string, { row: Row; f: Facts }[]>();
  for (const r of rows) {
    const k = `${r.take}|${r.schema}|${r.effort}`;
    if (!series.has(k)) series.set(k, []);
    series.get(k)!.push({ row: r, f: r.schema === "A" ? factsA(r) : factsB(r) });
  }
  const out: any[] = [];
  for (const [k, list] of series) {
    list.sort((a, b) => a.row.offsetMs - b.row.offsetMs);
    const [take, schema, effort] = k.split("|");
    const t = (x: { row: Row } | undefined) => x ? +(x.row.offsetMs / 1000).toFixed(2) : null;
    // B drinking: sitting, cup in hand and cup at the mouth within the last three photos
    const drinkingAt = (i: number) => schema === "A" ? list[i]!.f.drink :
      list.slice(Math.max(0, i - 2), i + 1).some(x => x.f.mouth && x.f.hold) && list.slice(Math.max(0, i - 2), i + 1).some(x => x.f.sit);
    const drinkIdx = list.findIndex((_, i) => drinkingAt(i));
    const leave = drinkIdx < 0 ? undefined : list.find((x, i) => i > drinkIdx && (schema === "A" ? (x.f.away || (x.f.cupOnTable && !x.f.present)) : (x.f.cupOnTable && (!x.f.present || x.f.away))));
    const ret = list.find(x => x.row.offsetMs >= 49000 && x.f.present && x.f.atTable);
    const reuse = ret ? list.find(x => x.row.offsetMs > ret.row.offsetMs && (x.f.pour || (schema === "A" ? x.f.drink : x.f.hold && x.f.mouth))) : undefined;
    // Unchanged neighbours: photos taken at the same moment (<= 100 ms apart).
    const twins = list.slice(1).map((x, i) => [list[i]!, x] as const).filter(([a, x]) => x.row.offsetMs - a.row.offsetMs <= 100);
    const same = twins.filter(([a, x]) => a.f.sig === x.f.sig).length;
    const lat = list.map(x => x.row.latencyMs), tok = list.map(x => x.row.calls.reduce((a, c) => a + c.tokens, 0)),
      rea = list.map(x => x.row.calls.reduce((a, c) => a + c.reasoning, 0));
    out.push({ take, schema, effort, n: list.length, errors: list.filter(x => !x.row.answer).length,
      latency: { median: q(lat, .5), p90: q(lat, .9) }, outputTokens: { median: q(tok, .5), p90: q(tok, .9) }, reasoningTokens: { median: q(rea, .5) },
      events: take === "02" ? { tvOff: list.filter(x => x.f.tvOff).map(t), tvOnPhotos: list.filter(x => x.f.tvOn).length + "/" + list.length }
        : take === "04" ? { drinking: t(list[drinkIdx]), leave: t(leave) } : { returned: t(ret), reuse: t(reuse) },
      stableSame: `${same}/${twins.length}`,
      extraCups: list.filter(x => x.f.cups > 1).map(t) });
  }
  out.sort((a, b) => (a.take + a.effort + a.schema).localeCompare(b.take + b.effort + b.schema));
  writeFileSync(join(here, "results", "summary.json"), JSON.stringify(out, null, 2));
  for (const o of out) console.log(JSON.stringify(o));
}
