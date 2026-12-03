/**
 * 결과 한 장(설계 7.1절 표 모양). 실행 폴더의 파일을 읽어 report.md를 쓴다.
 *   samples.jsonl   잰 시간 한 줄에 하나(measure.ts Sample)
 *   same-answer.json 기간마다 같은 답 검사(SameAnswer[])
 *   resources.json  저장소·기간마다 넣는 시간, 디스크, 메모리(Resource[])
 *   code-length.json 저장소·질문마다 질문 글 길이(CodeLen[])
 *   ai.json         AI가 짠 질문으로 맞힌 횟수(AiResult[], 있으면). ai/ai-test.ts가 끝날 때 쓴다: ai-test의 --out에 이 실행 폴더를 준다
 *   load.jsonl      YOLO 부하 컨테이너 로그(load/yolo-load.ts의 줄들, 있으면). 조건 줄에 요약을 적는다
 *   run-meta.json   조건(Meta). 생성 폴더의 meta.json과 이름을 달리 해 --out이 생성 폴더여도 덮어쓰지 않는다
 * 보고서에는 컴퓨터 경로를 적지 않는다.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { QName } from "./questions";
import type { StoreName } from "./stores/store";
import { BUDGET_MS, summarize, type Sample } from "./measure";

export interface Mismatch { store: StoreName; q: QName; depth: number | null; params: unknown; want: unknown; got: unknown }
/** 기간 하나의 같은 답 검사. months 0은 시험용 일 수(--days) 기간이다 */
export interface SameAnswer { months: number; days: number; ok: boolean; stores: StoreName[]; checked: number; mismatches: Mismatch[] }
/**
 * 읽은 메모리. anonBytes = 프로그램 메모리(cgroup 2판은 anon, 1판은 rss), fileBytes = 파일 캐시(2판 file, 1판 cache).
 * cgroup: 읽은 판. 옛 파일에는 없다
 */
export interface MemRead { anonBytes: number; fileBytes: number; cgroup?: 1 | 2; swapBytes?: number | null }
/** mem·baseMem은 시간을 잰 기간에만 있다. baseMem은 아무것도 열지 않은 같은 이미지 컨테이너(SQLite만) */
export interface Resource { store: StoreName; months: number; loadMs: number; diskBytes: number; mem: MemRead | null; baseMem: MemRead | null }
export interface CodeLen { store: StoreName; q: QName; lines: number; chars: number }
export interface AiResult { store: StoreName; q: QName; correct: number; tries: number }
export interface Meta {
  seed: number;
  /** 생성한 기록 전체 줄 수와 날 수 */
  lineCount: number; genDays: number;
  periods: { months: number; days: number; lines: number }[];
  stores: StoreName[];
  count: number; warmup: number; n: number;
  /** memGiB: 메모리(2^30바이트 단위로 반올림) */
  machine: { cores: number; mhz: number; memGiB: number; os: string; node: string };
  /** `docker info`의 CPU 수·메모리·서버 버전. 못 읽으면 null. 옛 파일에는 없다 */
  docker?: { cpus: number; memBytes: number; serverVersion: string } | null;
  /** 측정 코드가 컨테이너 안에서 돌았나(/.dockerenv가 있나). 옛 파일에는 없다 */
  inContainer?: boolean;
  /** Neo4j 메모리 설정 글. Neo4j를 재지 않았으면 null */
  neo4jMemory: string | null;
  /** Neo4j 페이지 캐시 설정(바이트). Neo4j를 재지 않았거나 설정 값을 읽지 못했으면 null */
  neo4jPageCacheBytes: number | null;
  /** 기간마다 넣기 전에 Neo4j를 새 저장소로 되돌렸나(--neo4j-fresh) */
  neo4jFresh: boolean;
  /** 조건 이름(idle = 놀 때, yolo = 로봇 부하를 건 채). 옛 파일에는 없다 */
  cond: string;
  /** 잰 질문(--qs). 옛 파일에는 없다 */
  qs: QName[];
  /** 기간·질문·깊이마다 시작점 묶음: 개수(0이면 재지 못함), 서로 다른 개수, 정답이 빈 답(답 없음, 0, 빈 목록)인 개수. 저장소와 상관없다 */
  sets: { months: number; q: QName; depth: number | null; count: number; distinct: number; empty: number }[];
  /** 저장소·기간·회마다 시간 재기 구간의 달력 시각(밀리초). 부하 실행에서 구간별 초당 장 수를 맞춰 보는 데 쓴다. 옛 파일에는 없다 */
  windows?: { store: StoreName; months: number; trial: number; startMs: number; endMs: number }[];
  /** 부하 프로그램이 일을 시작한 달력 시각(밀리초): 부하 줄의 t(초)는 이 시각부터 센다. 부하가 없으면 null */
  loadStartMs?: number | null;
  /** 부하를 걸어서 메모리를 재지 않았나. 옛 파일에는 없다 */
  memSkippedForLoad?: boolean;
  /** 측정 중 스왑(/proc/vmstat의 pswpin·pswpout, 쪽 수). 읽지 못했으면 null. 옛 파일에는 없다 */
  swap?: { inStart: number; outStart: number; inEnd: number; outEnd: number } | null;
  /** 측정 프로그램 자신의 최대 메모리(KiB). 옛 파일에는 없다 */
  benchPeakRssKiB?: number;
}

const STORES: StoreName[] = ["events", "graph-sqlite", "neo4j"];
export const QS: QName[] = ["A", "B", "C", "D", "E", "F", "G", "H"];
export const Q_NAME: Record<QName, string> = {
  A: "한 칸 찾기", B: "여러 겹 칸", C: "이어진 활동 세기", D: "자리 떠난 시간", E: "놓친 도움", F: "트리거 점검", G: "「왜」 거슬러 찾기", H: "같이 있던 물건",
};
const DEPTHS: Partial<Record<QName, number[]>> = { B: [1, 2, 3, 4, 5, 6], G: [2, 3, 4, 5, 6] };
const IDEAL = [
  "물건 이름이 날마다 이어진다 (어제 컵_2 = 오늘 컵_2)",
  "물건 → 놓인 칸(가구) → 방의 층이 있다",
  "찬장, 서랍, 상자 같은 «안쪽» 칸이 있고 여러 겹일 수 있다",
  "안 보이게 된 물건도 영원히 기억한다",
  "활동의 끝 시각이 정확하다",
  "켜진 활동 목록: 여러 활동이 동시에 켜질 수 있다. 낮 AI는 활동마다 따로 말하고, 말한 활동만 맞춘다. 「끝」은 「안 하고 있음」이 아니라 「마무리했음」이다",
  "로봇 행동이 탄 화살표, 트리거 울림, 밤 판본이 쓴 근거 기록이 기록으로 남는다",
  "밤 판본은 기록을 만드는 쪽이 정한 규칙으로 만든다. 밤 AI가 만들지 않는다",
];
const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧"];

const readJson = <T>(f: string): T => JSON.parse(readFileSync(f, "utf8")) as T;
/** ai.jsonl → 저장소·질문마다 맞힌 수와 부른 수 */
export function aiResults(file: string): AiResult[] {
  const out: AiResult[] = [];
  for (const r of readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { store: StoreName; q: QName; ok: boolean })) {
    let x = out.find((y) => y.store === r.store && y.q === r.q);
    if (!x) out.push((x = { store: r.store, q: r.q, correct: 0, tries: 0 }));
    x.tries++;
    if (r.ok) x.correct++;
  }
  return out;
}

const readJsonl = <T>(f: string): T[] => (existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T) : []);

/** 밀리초: 크기에 맞게 자릿수를 줄인다 */
export function fmt(x: number): string {
  if (x >= 100) return Math.round(x).toLocaleString("en-US");
  if (x >= 10) return x.toFixed(1);
  if (x >= 1) return x.toFixed(2);
  return x.toFixed(3);
}
const times = (r: number): string => `×${r.toFixed(1)}`;
/** MiB(2^20바이트) */
export const mib = (b: number): string => (b / 2 ** 20).toFixed(1);

/** load.jsonl의 한 줄: 초마다 낸 부하 요약 */
export interface LoadLine { t?: number; frames?: number; poses?: number; medianMs?: number; cpuPct?: number; partial?: boolean }
/**
 * YOLO 부하 로그 읽기. 컨테이너 로그 그대로라 JSON이 아닌 줄(npm·tsx 안내 등)이 섞일 수 있다: 못 읽는 줄은 건너뛴다.
 * 파일이 없으면 빈 목록.
 */
export function readLoadLines(dir: string): LoadLine[] {
  const out: LoadLine[] = [];
  if (!existsSync(join(dir, "load.jsonl"))) return out;
  for (const l of readFileSync(join(dir, "load.jsonl"), "utf8").split(/\r?\n/)) {
    try { const j = JSON.parse(l) as LoadLine | null; if (j && typeof j.frames === "number" && typeof j.medianMs === "number") out.push(j); } catch { /* 건너뜀 */ }
  }
  return out;
}

/** 부하 줄의 CPU 사용률(%) 가운데 값을 문장 뒤에 붙일 글로. 800 = 코어 8개 전부. 없으면 빈 글 */
export function loadCpuText(lines: LoadLine[]): string {
  const cpu = lines.filter((l) => !l.partial && typeof l.cpuPct === "number").map((l) => l.cpuPct!);
  return cpu.length ? `, CPU ${Math.round(summarize(cpu).median)}%(가운데 값, 100% = 코어 1개)` : "";
}

export function writeReport(dir: string): void {
  const samples = readJsonl<Sample>(join(dir, "samples.jsonl"));
  const same = readJson<SameAnswer[]>(join(dir, "same-answer.json"));
  const res = readJson<Resource[]>(join(dir, "resources.json"));
  const code = readJson<CodeLen[]>(join(dir, "code-length.json"));
  // ai.json이 없어도 중간 기록(ai.jsonl)이 있으면 거기서 센다
  const ai = existsSync(join(dir, "ai.json")) ? readJson<AiResult[]>(join(dir, "ai.json"))
    : existsSync(join(dir, "ai.jsonl")) ? aiResults(join(dir, "ai.jsonl")) : null;
  const meta = readJson<Meta>(join(dir, "run-meta.json"));

  const label = (months: number): string => (months > 0 ? `${months}달` : `${meta.periods.find((p) => p.months === months)?.days ?? "?"}일`);
  // 잰 값을 (저장소, 질문, 기간, 깊이)로 묶는다
  const groups = new Map<string, Sample[]>();
  for (const s of samples) {
    const k = `${s.store}|${s.q}|${s.months}|${s.depth}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(s);
  }
  const get = (store: StoreName, q: QName, months: number, depth: number | null = null): Sample[] => groups.get(`${store}|${q}|${months}|${depth}`) ?? [];
  const getPing = (store: StoreName, months: number): Sample[] => groups.get(`${store}|ping|${months}|null`) ?? [];
  const getPingAfter = (store: StoreName, months: number): Sample[] => groups.get(`${store}|ping-after|${months}|null`) ?? [];
  /** 「빈 질문 빼면」에 쓰는 빈 질문: 질문 뒤에 잰 것(데워진 상태). 옛 실행에는 없어 앞에서 잰 것으로 대신한다 */
  const getPingBase = (store: StoreName, months: number): Sample[] => (getPingAfter(store, months).length ? getPingAfter(store, months) : getPing(store, months));
  const median = (xs: Sample[]): number | null => (xs.length ? summarize(xs.map((x) => x.ms)).median : null);
  // 기준 기간: 시간을 잰 가장 긴 기간
  const measured = [...new Set(samples.map((s) => s.months))].sort((a, b) => a - b);
  const main = measured.at(-1);
  const cols = (cell: (s: StoreName) => string): string => STORES.map((s) => (meta.stores.includes(s) ? cell(s) : "—")).join(" | ");
  const qs = QS.filter((q) => (meta.qs ?? QS).includes(q)); // 잰 질문(--qs)
  const rows: string[] = [];
  const row = (what: string, cell: (s: StoreName) => string): void => { rows.push(`| ${what} | ${cols(cell)} |`); };

  // 1. 같은 답
  row("8개 질문 모두 같은 답인가", (s) => {
    const checked = same.filter((p) => p.stores.includes(s));
    if (!checked.length) return "—";
    const bad = checked.map((p) => {
      const m = p.mismatches.filter((x) => x.store === s);
      if (!m.length) return null;
      const byQ = QS.map((q) => [q, m.filter((x) => x.q === q).length] as const).filter(([, n]) => n > 0);
      return `${label(p.months)}: ${byQ.map(([q, n]) => `${q} ${n}곳`).join(", ")}`;
    }).filter(Boolean);
    return bad.length ? `다름 (${bad.join("; ")})` : "같음";
  });

  if (main !== undefined) {
    const at = `${label(main)}`;
    // 2. 빈 질문, 가운데 값·느린 5%, 3번의 가운데 값 범위, Neo4j 안쪽 시간
    const cell = (xs: Sample[], pingMedian: number | null): string => {
      const all = summarize(xs.map((x) => x.ms));
      const trials = [1, 2, 3].map((t) => median(xs.filter((x) => x.trial === t))).filter((x): x is number => x !== null);
      let c = `${fmt(all.median)} / ${fmt(all.p95)} (3번 ${fmt(Math.min(...trials))}~${fmt(Math.max(...trials))})`;
      const inner = xs.map((x) => x.innerMs).filter((x): x is number => x !== null);
      if (inner.length) c += `, 안쪽 ${fmt(summarize(inner).median)}`;
      if (pingMedian !== null) c += `, 빈 질문 빼면 ${fmt(all.median - pingMedian)}`;
      return c;
    };
    row(`빈 질문 (SELECT 1 / RETURN 1), 질문 전: 가운데 값 / 느린 쪽 5% (밀리초, ${at})`, (s) => {
      const xs = getPing(s, main);
      return xs.length ? cell(xs, null) : "—";
    });
    row(`빈 질문 (SELECT 1 / RETURN 1), 질문 뒤: 가운데 값 / 느린 쪽 5% (밀리초, ${at})`, (s) => {
      const xs = getPingAfter(s, main);
      return xs.length ? cell(xs, null) : "—";
    });
    for (const q of qs) {
      row(`${q} ${Q_NAME[q]}: 가운데 값 / 느린 쪽 5% (밀리초, ${at})`, (s) => {
        const xs = get(s, q, main);
        return xs.length ? cell(xs, median(getPingBase(s, main))) : "—";
      });
    }
    // 3. 예산 안 비율
    for (const q of qs) {
      row(`${q}: 예산 ${BUDGET_MS[q].toLocaleString("en-US")}밀리초 안에 든 비율 (%, ${at})`, (s) => {
        const xs = get(s, q, main);
        return xs.length ? `${((100 * xs.filter((x) => x.ms <= BUDGET_MS[q]).length) / xs.length).toFixed(1)}` : "—";
      });
    }
    // 4. 기간별 가운데 값, 3→12달 몇 배
    for (const q of qs) {
      row(`${q}: 기간별 가운데 값 (밀리초), 3→12달 몇 배`, (s) => {
        const ms = measured.map((m) => [m, median(get(s, q, m))] as const).filter(([, v]) => v !== null) as [number, number][];
        if (!ms.length) return "—";
        const m3 = ms.find(([m]) => m === 3)?.[1], m12 = ms.find(([m]) => m === 12)?.[1];
        return ms.map(([m, v]) => `${label(m)} ${fmt(v)}`).join(" · ") + (m3 !== undefined && m12 !== undefined ? ` (${times(m12 / m3)})` : "");
      });
    }
    // 5. B·G 깊이별, 2→6 몇 배
    for (const q of (["B", "G"] as QName[]).filter((x) => qs.includes(x))) {
      const what = q === "B" ? "칸 사슬 길이" : "거슬러 간 판본 수";
      row(`${q}: ${what}별 가운데 값 (밀리초, ${at}), 2→6 몇 배`, (s) => {
        const ds = DEPTHS[q]!.map((d) => [d, median(get(s, q, main, d))] as const).filter(([, v]) => v !== null) as [number, number][];
        if (!ds.length) return "—";
        const d2 = ds.find(([d]) => d === 2)?.[1], d6 = ds.find(([d]) => d === 6)?.[1];
        return ds.map(([d, v]) => `${d}: ${fmt(v)}`).join(" · ") + (d2 !== undefined && d6 !== undefined ? ` (${times(d6 / d2)})` : "");
      });
    }
  }

  // 6. 질문 코드 길이
  for (const q of QS) {
    row(`${q}: 질문 코드 길이 (줄, 글자)`, (s) => {
      const c = code.find((x) => x.store === s && x.q === q);
      return c ? `${c.lines}줄, ${c.chars.toLocaleString("en-US")}자` : "—";
    });
  }
  row("질문 코드 길이 합계 (줄, 글자)", (s) => {
    const cs = code.filter((x) => x.store === s);
    return cs.length ? `${cs.reduce((n, c) => n + c.lines, 0)}줄, ${cs.reduce((n, c) => n + c.chars, 0).toLocaleString("en-US")}자` : "—";
  });

  // 7. AI가 짜서 맞힌 비율
  row("AI가 질문을 짜서 맞힌 비율 (%)", (s) => {
    if (!ai) return "아직 안 함";
    const xs = ai.filter((x) => x.store === s);
    const ok = xs.reduce((n, x) => n + x.correct, 0), all = xs.reduce((n, x) => n + x.tries, 0);
    return all ? `${((100 * ok) / all).toFixed(1)} (${ok}/${all})` : "—";
  });

  // 8. 넣는 시간, 디스크, 메모리: 기준 기간(못 쟀으면 가장 긴 기간)
  const resAt = main ?? Math.max(...meta.periods.map((p) => p.months));
  row(`넣는 시간 (초), 디스크 (MiB), 메모리 (MiB), ${label(resAt)}`, (s) => {
    const r = res.find((x) => x.store === s && x.months === resAt);
    if (!r) return "—";
    // SQLite 메모리에는 빈 컨테이너의 몫이 들어 있다: 뺀 값을 괄호에 같이 적는다
    const mem = r.mem === null ? (meta.memSkippedForLoad ? "부하 실행이라 안 잼" : "—")
      : `프로그램 ${mib(r.mem.anonBytes)} · 파일 캐시 ${mib(r.mem.fileBytes)}`
        + (r.baseMem === null ? "" : ` (빈 컨테이너 빼면 ${mib(r.mem.anonBytes - r.baseMem.anonBytes)} · ${mib(r.mem.fileBytes - r.baseMem.fileBytes)})`);
    return `${(r.loadMs / 1000).toFixed(1)}초, ${mib(r.diskBytes)}MiB, ${mem}`;
  });

  // ── 조건 줄과 이상적 조건 ──
  const m = meta.machine;
  const lineInfo = meta.periods.map((p) => `${label(p.months)} ${p.lines.toLocaleString("en-US")}줄`).join(", ");
  const cgroups = [...new Set(res.flatMap((r) => [r.mem?.cgroup, r.baseMem?.cgroup]).filter((c): c is 1 | 2 => c !== undefined))].sort();
  const cgroupNote = cgroups.length
    ? `이번에 읽은 것은 cgroup ${cgroups.join("판과 ")}판(${cgroups.map((c) => (c === 2 ? "anon·file" : "rss·cache")).join(", ")})`
    : "이번 실행에는 읽은 값이 없다";
  const notes = [
    `- 잰 방법: 질문마다 시작점 ${meta.count}개를 돌려 쓰고, 처음 ${meta.warmup}번은 버리고 ${meta.n}번을 잰다. 저장소를 닫았다 다시 열고(Neo4j는 컨테이너 재시작) 3번 반복한다. 세 저장소에 같은 시작점을 준다(시드 ${meta.seed}).`,
    "- 빈 질문: SQLite 저장소는 `SELECT 1`, Neo4j는 `RETURN 1`을 질문과 같은 방법으로 잰 것이다. 저장소가 하는 일 없이 묻고 답을 받는 왕복 비용만 든다. 회마다 질문 앞(저장소를 막 다시 연 직후, Neo4j는 막 켠 JVM)과 뒤(질문으로 데워진 뒤)에 한 번씩 잰다. 질문 칸의 「빈 질문 빼면」은 같은 저장소·기간의 질문 가운데 값에서 질문 뒤 빈 질문 가운데 값을 뺀 것이다(음수면 그대로 적는다. 옛 실행처럼 질문 뒤 값이 없으면 앞 값).",
    "- 시간은 로봇 쪽에서 묻고 답을 받기까지다. 「3번」은 3번 각각의 가운데 값 중 가장 빠른 값~가장 느린 값, 「안쪽」은 Neo4j가 스스로 알려 주는 계산 시간의 가운데 값이다.",
    "- 3→12달 몇 배 = 12달 가운데 값 ÷ 3달 가운데 값. 2→6 몇 배 = 깊이 6 가운데 값 ÷ 깊이 2 가운데 값. 예산 안 비율 = 잰 값 중 예산 이하의 비율(3번을 합침).",
    `- 디스크: 체크포인트 뒤에 잰다. SQLite는 넣기 끝(넣는 시간 안)에 체크포인트한 DB 파일(-wal은 0바이트), Neo4j는 넣은 뒤 컨테이너를 다시 켜(정상 종료 때 체크포인트, 넣는 시간 밖) 잰 데이터베이스 저장 파일(거래 기록 제외). ${meta.neo4jFresh ? "Neo4j는 기간마다 저장 파일과 거래 기록을 지운 빈 저장소에 넣었다." : "Neo4j는 기간마다 빈 저장소로 되돌리지 않았다(--neo4j-fresh 없음): 지운 앞 자료만큼 저장 파일이 남아 있을 수 있다."}`,
    `- 메모리 자: ${cgroupNote}. 「프로그램」은 프로그램이 잡은 메모리(2판 anon, 1판 rss), 「파일 캐시」는 OS가 파일을 읽어 둔 캐시(2판 file, 1판 cache). 세 저장소 모두 컨테이너의 cgroup \`memory.stat\`로 잰다. SQLite는 그 저장소 파일만 연 새 컨테이너에서 질문마다 시작점을 한 번씩 돌린 뒤 재고(그 전에 그 파일의 OS 캐시를 버린다), 아무것도 열지 않은 같은 이미지 컨테이너의 값을 뺀 것을 괄호에 적는다. Neo4j는 Neo4j 컨테이너를 그대로 잰다. MiB = 2^20바이트.`,
    "- Neo4j의 파일 캐시 칸은 컨테이너를 마지막으로 다시 켠 뒤에 처음 읽힌 쪽만 센다(다시 켜면 새 cgroup이 생기기 때문이다). 그래서 SQLite의 파일 캐시와 같은 뜻의 숫자가 아니다.",
    `- 메모리를 견줄 때: SQLite는 OS 파일 캐시(파일 캐시 칸)에 기대고, Neo4j는 자기 페이지 캐시(설정 ${meta.neo4jPageCacheBytes === null ? "모름" : `${mib(meta.neo4jPageCacheBytes)}MiB`})에 기대며 그것은 프로그램 칸에 들어 있다.`,
    "- 질문 코드 길이: 설명을 지우고 앞뒤 빈칸을 자르고 빈칸 여러 개를 하나로 줄인 뒤, 빈 줄이 아닌 줄 수와 글자 수.",
  ];
  if (meta.memSkippedForLoad) notes.push("- 부하 실행이라 메모리는 재지 않음.");
  if (meta.swap) {
    const din = meta.swap.inEnd - meta.swap.inStart, dout = meta.swap.outEnd - meta.swap.outStart;
    notes.push(`- 측정 중 스왑: 들어옴 ${din.toLocaleString("en-US")}쪽, 나감 ${dout.toLocaleString("en-US")}쪽${din > 0 || dout > 0 ? " (0보다 크다: 메모리가 모자라 디스크로 밀려난 적이 있어 잰 시간이 틀어졌을 수 있다)" : ""}.`);
  }
  if (meta.benchPeakRssKiB) notes.push(`- 측정 프로그램 자신의 최대 메모리: ${(meta.benchPeakRssKiB / 1024).toFixed(0)}MiB.`);
  // 기간마다 Neo4j 저장 파일이 페이지 캐시에 다 들어가는가
  const neoDisk = res.filter((r) => r.store === "neo4j");
  if (neoDisk.length && meta.neo4jPageCacheBytes !== null) {
    const pc = meta.neo4jPageCacheBytes;
    notes.push(`- Neo4j 저장 파일 / 페이지 캐시 ${mib(pc)}MiB: ${neoDisk.map((r) => `${label(r.months)} ${mib(r.diskBytes)}MiB (${((100 * r.diskBytes) / pc).toFixed(0)}%)`).join(", ")}.`);
  }
  const skipped = same.filter((p) => !p.ok).map((p) => label(p.months));
  if (skipped.length) notes.push(`- 같은 답이 아니어서 시간을 재지 않은 기간: ${skipped.join(", ")}.`);
  // 시작점 묶음: 빈 답·겹친 시작점으로 채운 묶음이 보이게 모두 적는다(0개 묶음은 재지 않았다)
  for (const p of meta.periods) {
    const ss = meta.sets.filter((x) => x.months === p.months);
    if (!ss.length) continue;
    notes.push(`- 시작점 개수/서로 다른 개수/정답이 빈 답인 개수 (${label(p.months)}, 0개 묶음은 재지 않음): ${ss.map((x) => `${x.q}${x.depth === null ? "" : ` 깊이 ${x.depth}`} ${x.count}/${x.distinct}/${x.empty}`).join(" · ")}.`);
  }

  // YOLO 부하 요약: 초당 장 수 가운데 값, 관절 돈 장 수 합, 장당 시간 가운데 값
  // load.jsonl은 컨테이너 로그 그대로라 JSON이 아닌 줄(npm·tsx 안내 등)이 섞일 수 있다: 못 읽는 줄은 건너뛴다
  const loadLines = readLoadLines(dir);
  // 마지막 불완전한 초(partial)는 초당 장 수에서 빼고, 관절 합에는 넣는다
  const fullSec = loadLines.filter((l) => !l.partial);
  const loadInfo = loadLines.length
    ? `YOLO 부하: 초당 ${fullSec.length ? Math.round(summarize(fullSec.map((l) => l.frames!)).median) : "?"}장(가운데 값), 관절 돈 장 ${loadLines.reduce((a, l) => a + (l.poses ?? 0), 0)}장, 장당 ${fmt(summarize(loadLines.map((l) => l.medianMs!)).median)}밀리초(가운데 값)${loadCpuText(loadLines)}.`
    : null;
  // 저장소별 재는 구간 안에서의 초당 장 수(가운데 값): 구간에 온전히 든 초만 센다
  if (loadLines.length && meta.windows?.length && typeof meta.loadStartMs === "number") {
    const parts = STORES.filter((s) => meta.stores.includes(s)).map((s) => {
      const ws = meta.windows!.filter((w) => w.store === s);
      const fps = fullSec.filter((l) => typeof l.t === "number" && ws.some((w) => meta.loadStartMs! + (l.t! - 1) * 1000 >= w.startMs && meta.loadStartMs! + l.t! * 1000 <= w.endMs)).map((l) => l.frames!);
      return `${s} ${fps.length ? Math.round(summarize(fps).median) : "?"}장(${fps.length}초)`;
    });
    notes.push(`- 저장소별 재는 동안의 부하 초당 장 수(가운데 값, 구간에 온전히 든 초만): ${parts.join(", ")}. 장 수가 저장소마다 크게 다르면 부하가 같은 조건이 아니었다는 뜻이다.`);
  }

  const md = [
    "# 그래프 DB 비교: 결과 한 장",
    "",
    `조건: ${meta.cond ?? "idle"}. **이상적 조건에서, 1인 가정.** 기록 ${lineInfo} (만든 기록 전체 ${meta.genDays}일 ${meta.lineCount.toLocaleString("en-US")}줄).`,
    `컴퓨터: 논리 코어 ${m.cores}개 ${m.mhz}MHz, 메모리 ${m.memGiB}GiB, ${m.os}, Node ${m.node}. Neo4j 메모리 설정: ${meta.neo4jMemory ?? "Neo4j를 재지 않음"}.`,
    ...(meta.docker ? [`Docker: CPU ${meta.docker.cpus}개, 메모리 ${(meta.docker.memBytes / 2 ** 30).toFixed(1)}GiB, ${meta.inContainer ? "측정 컨테이너 안에서" : "컨테이너 밖에서"}.`] : []),
    ...(loadInfo ? [loadInfo] : []),
    "",
    "이상적 조건(된다고 치는 것):",
    "",
    ...IDEAL.map((x, i) => `${CIRCLED[i]} ${x}`).map((x) => `- ${x}`),
    "",
    "| 무엇 | 가 (기록 표) | 나 (SQLite 점·선 표) | 다 (Neo4j) |",
    "|---|---|---|---|",
    ...rows,
    "",
    ...notes,
    "",
  ].join("\n");
  writeFileSync(join(dir, "report.md"), md);
}
