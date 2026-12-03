// 결과 표: ① 칸 정확도·일관성·사건 시점·효율, ② 트리거 잡은 수·잘못 고른 수·효율. 비율은 A(27B 줄글) = 1.0.
//   node --import tsx code/summarize.mts → runs/summary.md, runs/summary.json
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ARMS, ROOT, type Arm } from "./common.mts";

const SLOTS = ["person", "posture", "cup_place", "holding_bottle", "pouring", "drinking"] as const;
const tagIdx = process.argv.indexOf("--tag");
const TAG = tagIdx >= 0 ? `-${process.argv[tagIdx + 1]}` : "";
const V1 = TAG && existsSync(join(ROOT, "runs", "summary.json")) ? JSON.parse(readFileSync(join(ROOT, "runs", "summary.json"), "utf8")) : null;
const G = JSON.parse(readFileSync(join(ROOT, "runs", `graded${TAG}.json`), "utf8")) as { key: any[]; rows: any[]; graderCost: number };
const KEY = JSON.parse(readFileSync(join(ROOT, "data", "answer_key.json"), "utf8"));
const arms = (Object.keys(ARMS) as Arm[]);
const order: Arm[] = ["A", "C", "D", "B"];
const label: Record<Arm, string> = { A: "A 27B 줄글", C: "C 27B 온톨로지", D: "D 9B 줄글", B: "B 9B 온톨로지" };
const keyAt = (t: number) => G.key.find((k) => Math.abs(k.t - t) < 0.01);
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const r2 = (x: number) => Math.round(x * 100) / 100;

const S: any = { describe: {} };
for (const arm of arms) {
  const rows = G.rows.filter((r) => r.arm === arm);
  if (!rows.length) continue;
  const r1 = rows.filter((r) => r.rep === 1 && r.slots);
  const bySlot: Record<string, { ok: number; n: number; unknown: number }> = {};
  for (const s of SLOTS) bySlot[s] = { ok: 0, n: 0, unknown: 0 };
  for (const r of r1) {
    const k = keyAt(r.t);
    for (const s of SLOTS) {
      if (!k || k[s] === "skip") continue;
      bySlot[s]!.n++;
      if (r.slots[s] === k[s]) bySlot[s]!.ok++;
      else if (r.slots[s] === "unknown") bySlot[s]!.unknown++;
    }
  }
  const total = Object.values(bySlot).reduce((a, b) => ({ ok: a.ok + b.ok, n: a.n + b.n, unknown: a.unknown + b.unknown }), { ok: 0, n: 0, unknown: 0 });
  // 일관성: 같은 사진 1회·2회 칸 값이 같은 비율(정답 skip 포함 전부)
  let same = 0, pairs = 0;
  for (const a of r1) {
    const b = rows.find((x) => x.rep === 2 && x.i === a.i && x.slots);
    if (!b) continue;
    for (const s of SLOTS) { pairs++; if (a.slots[s] === b.slots[s]) same++; }
  }
  // 사건 시점: 정답 시작 3초 전 ~ 10초 뒤 안에서 처음 그 값이 나온 사진 시각
  const first = (slot: string, value: string, truth: number) => r1.filter((r) => r.t >= truth - 3 && r.t <= truth + 10 && r.slots[slot] === value).map((r) => r.t).sort((x, y) => x - y)[0];
  const events = {
    "따르기(정답 15초)": first("pouring", "yes", 15),
    "마시기(정답 23초)": first("drinking", "yes", 23),
    "컵 싱크대 안(정답 46초)": first("cup_place", "in_sink", 46),
  };
  const ok = rows.filter((r) => r.usage);
  const onto = ARMS[arm].mode === "onto";
  const graderAgree = onto ? (() => { let s = 0, n = 0; for (const r of r1) if (r.graderSlots) for (const k of SLOTS) { n++; if (r.graderSlots[k] === r.slots[k]) s++; } return n ? s / n : NaN; })() : null;
  S.describe[arm] = {
    model: ARMS[arm].model, mode: ARMS[arm].mode,
    slots: bySlot, total, consistency: pairs ? same / pairs : NaN, events,
    failed: rows.filter((r) => r.error).length, invalidJson: rows.filter((r) => r.invalid).length,
    droppedByServerParse: rows.filter((r) => r.rep === 1).reduce((a, r) => a + (r.dropped ?? 0), 0),
    graderAgree,
    eff: { in: mean(ok.map((r) => r.usage.prompt)), out: mean(ok.map((r) => r.usage.completion)), ms: mean(ok.map((r) => r.ms)), cost: mean(ok.map((r) => r.usage.cost ?? 0)) },
  };
}
// ② 트리거(trigger = World State 꼴 단순판, trigger2 = 사진별 답만)
const events = KEY.events as { trigger: string; start: number; end: number; main?: boolean }[];
for (const prefix of TAG ? [`trigger2${TAG}`] : ["trigger", "trigger2"]) {
 S[prefix] = {};
 for (const arm of arms) {
  const f = join(ROOT, "runs", `${prefix}-${arm}.jsonl`);
  if (!existsSync(f)) continue;
  const picks = readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  const chosen = picks.filter((p) => p.trigger !== "none" && p.trigger !== "seat out of view");
  const inWin = (p: any, e: any) => p.trigger === e.trigger && p.t >= e.start - 2 && p.t <= e.end + 8;
  const main = events.filter((e) => e.main !== false);
  const caught = main.map((e) => ({ ...e, hit: chosen.filter((p) => inWin(p, e)).map((p) => p.t) }));
  const wrong = chosen.filter((p) => !events.some((e) => inWin(p, e)));
  const leftSeat = events.filter((e) => e.main === false).map((e) => ({ ...e, hit: chosen.filter((p) => inWin(p, e)).map((p) => p.t) }));
  const ok = picks.filter((p) => p.usage);
  S[prefix][arm] = {
    caught: caught.filter((c) => c.hit.length).length, of: main.length, detail: caught.map((c) => `${c.trigger}@${c.start}${c.hit.length ? ` ✓${c.hit[0]}s` : " ✗"}`),
    wrong: wrong.length, wrongList: wrong.map((p) => `${p.t}s ${p.trigger}`), leftSeat: leftSeat.map((c) => (c.hit.length ? `✓${c.hit[0]}s` : "✗")),
    rejected: picks.reduce((a, p) => a + (p.rejected?.length ?? 0), 0),
    eff: { in: mean(ok.map((p) => p.usage.prompt)), out: mean(ok.map((p) => p.usage.completion)), ms: mean(ok.map((p) => p.ms)), cost: mean(ok.map((p) => p.usage.cost ?? 0)) },
  };
 }
}
writeFileSync(join(ROOT, "runs", `summary${TAG}.json`), JSON.stringify(S, null, 1));

const A = S.describe.A ?? V1?.describe?.A;
const ratio = (x: number, base: number) => (base ? r2(x / base) : NaN);
const md: string[] = ["# 결과 요약 (자동 생성)", "", "## ① 사진 설명 (1회차 정확도, 1·2회차 일관성)", "",
  "| 방법 | 맞은 칸 / 채점 칸 | person | posture | cup_place | holding_bottle | pouring | drinking | 답 없음(unknown) | 일관성 | 형식 오류 | 서버가 버릴 관찰 |",
  "|---|---|---|---|---|---|---|---|---|---|---|---|",
  ...order.filter((a) => S.describe[a]).map((a) => { const d = S.describe[a]; return `| ${label[a]} | ${d.total.ok}/${d.total.n} | ${SLOTS.map((s) => `${d.slots[s].ok}/${d.slots[s].n}`).join(" | ")} | ${d.total.unknown} | ${r2(d.consistency * 100)}% | ${d.invalidJson} | ${d.droppedByServerParse} |`; }),
  "", "| 방법 | 따르기(정답 15초) | 마시기(정답 23초) | 컵 싱크대 안(정답 46초) |", "|---|---|---|---|",
  ...order.filter((a) => S.describe[a]).map((a) => `| ${label[a]} | ${Object.values(S.describe[a].events).map((v) => (v === undefined ? "못 잡음" : `${v}초`)).join(" | ")} |`),
  "", "### 효율 (호출당 평균, A = 1.0)", "", "| 방법 | 입력 토큰 | 출력 토큰 | 시간(ms, API) | 비용($) | 출력 비율 | 시간 비율 | 비용 비율 |", "|---|---|---|---|---|---|---|---|",
  ...order.filter((a) => S.describe[a]).map((a) => { const e = S.describe[a].eff; return `| ${label[a]} | ${Math.round(e.in)} | ${Math.round(e.out)} | ${Math.round(e.ms)} | ${e.cost.toFixed(5)} | ${ratio(e.out, A.eff.out)} | ${ratio(e.ms, A.eff.ms)} | ${ratio(e.cost, A.eff.cost)} |`; }),
  "", ...order.filter((a) => S.describe[a]?.graderAgree !== null && S.describe[a]).map((a) => `- ${label[a]}: 코드 읽기와 채점 모델 읽기가 같은 칸 ${r2(S.describe[a].graderAgree * 100)}%`),
  ...(TAG ? [[`trigger2${TAG}`, `②′ 트리거 뽑기(${TAG.slice(1)}): 사진별 답만`]] : [["trigger", "② 트리거 뽑기: World State 꼴 판단 글(start·end, 단순판)"], ["trigger2", "②′ 트리거 뽑기: 사진별 답만(줄마다 한 시점)"]]).flatMap(([p, title]) => [
    "", `## ${title} (같은 27B, 정답 FSM 3)`, "",
    "| 방법 | 잡은 사건 | 잘못 고른 트리거 | 거부(코드 검사) | left seat(따로) | 입력 토큰/호출 | 시간 비율 | 비용 비율 |", "|---|---|---|---|---|---|---|---|",
    ...order.filter((a) => S[p][a]).map((a) => { const t = S[p][a]; const b = (S[p].A ?? V1?.trigger2?.A)?.eff; return `| ${label[a]} | ${t.caught}/${t.of} | ${t.wrong} | ${t.rejected} | ${t.leftSeat.join(",")} | ${Math.round(t.eff.in)} | ${b ? ratio(t.eff.ms, b.ms) : "-"} | ${b ? ratio(t.eff.cost, b.cost) : "-"} |`; }),
    "", ...order.filter((a) => S[p][a]).map((a) => `- ${label[a]}: ${S[p][a].detail.join(", ")}${S[p][a].wrongList.length ? ` · 잘못: ${S[p][a].wrongList.join(", ")}` : ""}`),
  ]),
  "", `채점 모델 비용 $${G.graderCost.toFixed(4)}`,
];
writeFileSync(join(ROOT, "runs", `summary${TAG}.md`), md.join("\n") + "\n");
console.log(md.join("\n"));
