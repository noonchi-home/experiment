// 실험 뒤에 더한 셈(호출 없음). 기본 점수(summarize.mts, RULES.md)는 그대로 두고 옆에 적는다.
//   ① 같은 사진 3번에 답이 바뀐 칸 전부(방식·칸별)
//   ② 트리거를 「고른 것 하나 = 사건 하나」로 다시 센 수(같은 이름 사건 창이 겹쳐 두 번 세지는 것을 뺌)
//   ③ 속도: 처리량(동시 16) vs 한 장 지연(혼자), 사건 → 트리거 확정까지 대략 시간
//   ④ 1시간 영상(사진 2,400장) 비용
//   쓰는 법: npx tsx code/extra.mts  →  out/extra.md
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { OUT, ROOT, STEP_S } from "./common.mts";
import { SLOTS, fromOnto, fromSlim, slotsFromInterpret, slotsOf } from "./facts.mts";

const key = JSON.parse(readFileSync(join(ROOT, "data", "answer_key.json"), "utf8"));
const rows = (f: string) => existsSync(join(OUT, f)) ? readFileSync(join(OUT, f), "utf8").trim().split("\n").map((l) => JSON.parse(l)).sort((a, b) => a.i - b.i) : null;
const summary = JSON.parse(readFileSync(join(OUT, "summary.json"), "utf8"));
const META = readFileSync(join(OUT, "meta.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const REPS: Record<string, number[]> = { F27: [1, 2, 3], F9: [1, 2, 3], O27: [1], O9: [1], S27: [1, 2, 3], S9: [1, 2, 3] };
const ARMS = Object.keys(REPS);
const fid = (i: number) => `f${String(i + 1).padStart(2, "0")}`;
const avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const r1 = (x: number) => Math.round(x * 10) / 10;
const KO: Record<string, string> = { posture: "자세", holding_bottle: "병 들기", pouring: "따르기", drinking: "마시기", cup_place: "컵 자리" };

function slotsAt(arm: string, rep: number): (Record<string, string> | null)[] {
  const d = rows(`describe-${arm}-r${rep}.jsonl`)!;
  if (arm.startsWith("F")) return rows(`interpret-${arm}-r${rep}.jsonl`)!.map((r) => r.error ? null : slotsFromInterpret(String(r.text)));
  return d.map((r) => {
    if (r.error) return null;
    const p = arm.startsWith("O") ? fromOnto(String(r.text), `f${String(r.i + 1).padStart(2, "0")}.jpg`) : fromSlim(String(r.text));
    return p.facts ? slotsOf(p.facts) : null;
  });
}

const md: string[] = ["# 더한 셈 (자동 생성, code/extra.mts)", "", "기본 점수는 `summary.md`(RULES.md 규칙). 여기 숫자는 실험 뒤에 더한 셈이고, 기본 점수를 바꾸지 않는다.", ""];

// ① 바뀐 칸
md.push("## ① 같은 사진 3번에 답이 바뀐 칸 (정답 있는 칸만, 답 비움 = unknown/없음도 값 하나)", "");
md.push("| 방식 | 바뀐 칸 / 채점 칸 | " + SLOTS.map((s) => KO[s]).join(" | ") + " |", "|---|---|" + SLOTS.map(() => "---|").join(""));
const lists: string[] = [];
for (const arm of ARMS.filter((a) => REPS[a]!.length === 3)) {
  const S = REPS[arm]!.map((r) => slotsAt(arm, r));
  const by: Record<string, number> = {}; let n = 0, tot = 0; const ex: string[] = [];
  for (let i = 0; i < key.frames.length; i++) for (const s of SLOTS) {
    if (key.frames[i][s] === "skip") continue; tot++;
    const vs = S.map((x) => x[i]?.[s] ?? "(없음)");
    if (new Set(vs).size > 1) { n++; by[s] = (by[s] ?? 0) + 1; ex.push(`${fid(i)}(${r1(i * STEP_S)}초) ${KO[s]}: ${vs.join(" → ")} (정답 ${key.frames[i][s]})`); }
  }
  md.push(`| ${arm} | ${n} / ${tot} | ` + SLOTS.map((s) => by[s] ?? 0).join(" | ") + " |");
  lists.push(`**${arm}** (${n}칸)`, ...ex.map((e) => `- ${e}`), "");
}
md.push("", "바뀐 칸 전부 (1회 → 2회 → 3회):", "", ...lists);

// ② 트리거 다시 세기
md.push("## ② 트리거: 고른 것 하나 = 사건 하나로 다시 세기", "", "기본 규칙(창 안에서 같은 이름이면 잡음)에서는 같은 이름 사건(put down cup@18·@28, picked up cup@12·@22·@32)의 창이 겹치면 한 번 고른 것이 두 사건으로 세질 수 있다. 여기서는 시간 순으로 사건마다 아직 안 쓴 고름 하나만 쓴다.", "");
md.push("| 방식 | 기본(회차별) | 한 고름 = 한 사건(회차별) |", "|---|---|---|");
const events = (key.events as { trigger: string; start: number; end: number; main?: boolean }[]).filter((e) => e.main !== false && e.trigger !== "left seat");
const win = (t: number, e: { start: number; end: number }) => e.start - 2 <= t && t <= e.end + 8;
for (const arm of ARMS) {
  const a: number[] = [], b: number[] = [];
  for (const rep of REPS[arm]!) {
    const P: { t: number; n: string }[] = []; let prev: string | null = null;
    for (const r of rows(`trigger-${arm}-r${rep}.jsonl`)!) {
      const t = r.trigger && !["none", "seat out of view"].includes(r.trigger) ? r.trigger : null;
      if (t && t !== prev) P.push({ t: r.t, n: t }); prev = t;
    }
    a.push(events.filter((e) => P.some((p) => p.n === e.trigger && win(p.t, e))).length);
    const used = new Set<number>(); let c = 0;
    for (const e of [...events].sort((x, y) => x.start - y.start)) {
      const k = P.findIndex((p, j) => !used.has(j) && p.n === e.trigger && win(p.t, e));
      if (k >= 0) { used.add(k); c++; }
    }
    b.push(c);
  }
  md.push(`| ${arm} | ${a.join(" · ")} (평균 ${r1(avg(a))}) | ${b.join(" · ")} (평균 ${r1(avg(b))}) |`);
}

// ③ 속도
md.push("", "## ③ 속도: 따라가기(처리량)와 늦게 나옴(지연)", "", "사진은 1.5초마다 한 장. 처리량 = 동시 16개로 보낸 단계의 걸린 시간 ÷ 호출 수(서버가 한 장을 소화하는 평균 간격). 지연 = 한 장을 혼자 보냈을 때 답이 올 때까지.", "");
md.push("| 단계 | 방식 | 호출 | 걸린 시간 | 처리량(초/장) |", "|---|---|---|---|---|");
for (const m of META.filter((m) => m.conc > 1 && !/test/.test(m.step))) md.push(`| ${m.step} | ${m.arms.join(",")} r${m.reps.join(",")} | ${m.n} | ${Math.round(m.wallMs / 1000)}초 | ${(m.wallMs / 1000 / m.n).toFixed(2)} |`);
md.push("", "사건 → 트리거 확정까지 대략 시간(초). 사진 설명·해석은 혼자 보낸 값(태그 lat), 트리거 판단은 본 실행(14줄 동시)에서 한 번 부른 평균. 「사건이 사진에 드러날 때까지」는 기본 표의 평균 지연(영상 시간).", "");
md.push("| 방식 | 사건이 드러날 때까지 | 사진 설명 | 해석(F) | 트리거 판단 | 합계(대략) |", "|---|---|---|---|---|---|");
for (const arm of ARMS) {
  const lat = rows(`describe-lat-${arm}-r1.jsonl`)!.map((r) => r.ms as number);
  const il = arm.startsWith("F") ? rows(`interpret-lat-${arm}-r1.jsonl`)!.map((r) => r.ms as number) : [];
  const tr = REPS[arm]!.flatMap((rep) => rows(`trigger-${arm}-r${rep}.jsonl`)!.map((r) => r.ms as number).filter((x) => x > 0));
  const d = avg((summary.trigger[arm] as { delays: number[] }[]).flatMap((x) => x.delays));
  const parts = [d, avg(lat) / 1000, il.length ? avg(il) / 1000 : 0, avg(tr) / 1000];
  md.push(`| ${arm} | ${isNaN(d) ? "(summary 참고)" : r1(d)} | ${r1(parts[1]!)} | ${il.length ? r1(parts[2]!) : "-"} | ${r1(parts[3]!)} | ${r1(parts.filter((x) => !isNaN(x)).reduce((x, y) => x + y, 0))} |`);
}

// ③-2 서버가 한 장에 쓰는 시간(설명 + 해석 + 트리거). 1.5초보다 크면 GPU 한 대로 카메라 1대를 실시간으로 못 따라간다(추정).
md.push("", "서버가 사진 한 장에 쓰는 GPU 시간(초) = 한 장 비용 ÷ 시간당 값. 동시 16 본 실행의 걸린 시간을 방식별 호출 시간 비율로 나눈 값이라 대략이다. 사진이 1.5초마다 오므로 합계가 1.5초를 넘으면 지금 설정의 GPU 한 대로는 카메라 1대를 실시간으로 못 따라간다(추정). 27B와 9B는 한 GPU에 같이 못 올리므로(한 번에 모델 하나) F9·S9·O9도 트리거(27B)용 서버가 따로 있어야 한다.", "");
md.push("| 방식 | 설명(+해석) | 트리거 | 합계 | 1.5초 대비 |", "|---|---|---|---|---|");
const PRICE = 2.75652;
for (const arm of ARMS) {
  const a = summary.eff[arm].costPerPhoto / PRICE * 3600, t = summary.eff[arm].triggerCostPerPhoto / PRICE * 3600;
  md.push(`| ${arm} | ${a.toFixed(2)} | ${t.toFixed(2)} | ${(a + t).toFixed(2)} | ${((a + t) / 1.5).toFixed(1)}배 |`);
}
const tout = ARMS.flatMap((arm) => REPS[arm]!.flatMap((rep) => rows(`trigger-${arm}-r${rep}.jsonl`)!.map((r) => r.usage)).filter(Boolean));
md.push("", `트리거 판단 한 번: 입력 평균 ${Math.round(avg(tout.map((u) => u.prompt)))}토큰, 출력 평균 ${Math.round(avg(tout.map((u) => u.completion)))}토큰(최대 ${Math.max(...tout.map((u) => u.completion))}).`);

// ④ 1시간 비용
md.push("", "## ④ 1시간 영상(1.5초마다 한 장 = 2,400장) 비용", "", "summary.md의 한 장 비용(설명 + F는 해석)과 트리거 비용을 2,400배. GPU 서버 시간당 $2.75652 기준. 서버를 꽉 채워 쓴다고 본 값이다. 합계가 $2.76을 넘으면 GPU 한 대가 1시간 안에 못 끝낸다는 뜻이기도 하다(위 표).", "");
md.push("| 방식 | 설명(+해석) | 트리거 | 합계 |", "|---|---|---|---|");
for (const arm of ARMS) {
  const a = summary.eff[arm].costPerPhoto, t = summary.eff[arm].triggerCostPerPhoto;
  if (typeof a !== "number") { md.push(`| ${arm} | (summary 참고) | | |`); continue; }
  md.push(`| ${arm} | $${(a * 2400).toFixed(2)} | $${(t * 2400).toFixed(2)} | $${((a + t) * 2400).toFixed(2)} |`);
}
writeFileSync(join(OUT, "extra.md"), md.join("\n") + "\n");
console.log(md.join("\n"));
