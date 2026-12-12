/**
 * 저장소 가: 로봇 기록 표(src/brain/history/db.ts의 events)와 같은 칸에 기록 줄을 한 줄씩 그대로 넣는다.
 * 넣을 때 시작·끝 줄을 짝짓지 않는다(구간은 질문할 때 만든다). 고정 목록은 kind='catalog' 한 행이다.
 * SQLite는 로봇과 같은 node:sqlite를 같은 프로그램 안에서 쓴다.
 */
import { existsSync, rmSync, statSync } from "node:fs";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { Catalog } from "../catalog";
import type { Line } from "../records";
import type { QName, Row } from "../questions";
import { seoulDate } from "../life/year";
import { EVENTS_QUERIES } from "./events-queries";
import { runWithTimeout } from "./sqlite-worker";
import type { Store } from "./store";

// 표와 앞의 두 색인은 로봇과 같다. 나머지는 질문이 거르는 값의 색인이다(json_extract 식 색인은 로봇이 이미 쓰는 방식).
const SCHEMA = `
CREATE TABLE events (id INTEGER PRIMARY KEY, at_ms INTEGER NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, subject TEXT, text TEXT NOT NULL, data TEXT);
CREATE INDEX idx_events_at ON events(at_ms);
CREATE INDEX idx_events_day_kind ON events(day, kind);
CREATE INDEX idx_events_kind_subject_at ON events(kind, subject, at_ms);
CREATE INDEX idx_scene_target_at ON events(json_extract(data, '$.target'), at_ms) WHERE kind = 'scene';
CREATE INDEX idx_placed_subject_at ON events(subject, at_ms) WHERE kind = 'scene' AND json_extract(data, '$.relation') = 'placed_at';
CREATE INDEX idx_placed_target_at ON events(json_extract(data, '$.target'), at_ms) WHERE kind = 'scene' AND json_extract(data, '$.relation') = 'placed_at';
CREATE INDEX idx_fire_version_at ON events(json_extract(data, '$.version'), at_ms) WHERE kind = 'fire';
`;

/** subject 칸: 줄 종류마다 그 줄이 무엇에 대한 것인지 */
function subjectOf(l: Line): string {
  switch (l.kind) {
    case "scene": return l.subject;
    case "activity": return l.activity;
    case "signal": return l.name;
    case "container": return l.inner;
    case "robot": return l.action;
    case "fire": return l.arrow;
    case "night": return String(l.version);
  }
}

/** text 칸: 사람이 읽는 한 줄 */
function textOf(l: Line): string {
  switch (l.kind) {
    case "scene": return `${l.subject} ${l.relation} ${l.target} ${l.edge}`;
    case "activity": return `${l.activity} ${l.edge}`;
    case "signal": return l.object ? `${l.name} (${l.object})` : l.name;
    case "container": return `${l.inner} in ${l.outer} ${l.edge}`;
    case "robot": return `${l.action}${l.object ? ` ${l.object}` : ""} by ${l.arrow}`;
    case "fire": return `${l.signal} fired ${l.arrow} (version ${l.version})`;
    case "night": return `night version ${l.version} (${l.day})`;
  }
}

export function eventsStore(file: string): Store {
  let db: DatabaseSync | null = null;
  /** 같은 질문 글은 한 번만 준비한다(Neo4j가 질문 계획을 담아 두는 것과 맞춘다) */
  let prepared = new Map<string, StatementSync>();

  const open = (): DatabaseSync => {
    const d = new DatabaseSync(file);
    d.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;");
    return d;
  };
  const shut = (): void => { db?.close(); db = null; prepared = new Map(); };
  const conn = (): DatabaseSync => db ?? (db = open());

  return {
    name: "events",

    async load(lines: Line[], catalog: Catalog) {
      shut();
      for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
      // 앞 실행의 파일을 지우는 시간은 넣는 시간에 넣지 않는다(다 Neo4j의 비우기와 같게)
      const t0 = performance.now();
      const d = conn();
      d.exec(SCHEMA);
      const insert = d.prepare("INSERT INTO events (id, at_ms, day, kind, subject, text, data) VALUES (?, ?, ?, ?, ?, ?, ?)");
      d.exec("BEGIN");
      for (const l of lines) insert.run(l.id, l.t, seoulDate(l.t).iso, l.kind, subjectOf(l), textOf(l), JSON.stringify(l));
      // 고정 목록: 시각이 없는 한 행(at_ms 0)
      insert.run(null, 0, seoulDate(0).iso, "catalog", null, "catalog", JSON.stringify(catalog));
      d.exec("COMMIT");
      // 통계가 없으면 SQLite가 좁은 부분 색인(놓임, 울림 판본) 대신 넓은 (kind, subject, at_ms) 색인을 골라
      // E가 열 배, F가 이백 배 느려졌다(45일). 넣은 뒤 한 번 통계를 만든다(넣는 시간에 들어간다).
      d.exec("ANALYZE");
      d.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      return { ms: performance.now() - t0 };
    },

    queryText: (q: QName) => EVENTS_QUERIES[q],

    async runRaw(text: string, params: Record<string, unknown>, timeoutMs: number) {
      // node:sqlite는 글에 없는 이름의 매개변수를 받으면 오류를 낸다: 글에 나오는 $이름만 넘긴다
      const used = Object.fromEntries(Object.entries(params).filter(([k]) => new RegExp(`\\$${k}\\b`).test(text))) as Record<string, string | number | null>;
      if (timeoutMs !== Infinity) return { rows: await runWithTimeout(file, text, used, timeoutMs) };
      let st = prepared.get(text);
      if (!st) prepared.set(text, (st = conn().prepare(text)));
      return { rows: st.all(used) as Row[] };
    },

    async reopen() { shut(); conn(); },
    async close() { shut(); },

    async size() {
      let diskBytes = 0;
      for (const f of [file, `${file}-wal`]) if (existsSync(f)) diskBytes += statSync(f).size;
      return { diskBytes };
    },
  };
}
