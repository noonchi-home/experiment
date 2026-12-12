/**
 * 저장소 나: SQLite에 점 표(nodes) 하나와 선 표(edges) 하나. toGraph 결과만 넣는다(다 Neo4j와 같은 점·선).
 * 시작·끝 줄 짝짓기(놓임·칸 관계 구간, 활동 실행)는 toGraph가 하고, 그 시간은 넣는 시간에 들어간다.
 * SQLite는 가와 같은 node:sqlite, 같은 설정(WAL, synchronous FULL)이다.
 */
import { existsSync, rmSync, statSync } from "node:fs";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { Catalog } from "../catalog";
import type { Line } from "../records";
import type { QName, Row } from "../questions";
import { toGraph } from "../graph-shape";
import { GRAPH_SQLITE_QUERIES } from "./graph-sqlite-queries";
import { runWithTimeout } from "./sqlite-worker";
import type { Store } from "./store";

// 선 색인은 설계(3절 나)의 (src, type), (dst, type), (type, from_ms)에 시각을 붙인 것이다(「물건의 마지막 놓임」, 「마지막으로 보인 때」를
// 시각 순서로 바로 찾는다. 안 붙이면 12달 H가 70밀리초로 예산 50을 넘었다). 마지막 색인은 시각이 있는 점(기록, 로봇 행동, 울림, 판본)의
// (시각, 줄 번호) 색인이다. 「그 뒤 첫 기록」(ORDER BY 시각, 줄 번호 LIMIT 1)에 쓴다(줄 번호가 없으면 45일 F가 180밀리초, 있으면 97).
// 끝의 부분 색인 둘은 2판 질문 다듬기에서 더했다(C, E가 쓰고 D도 쓴다). 실행 점의 (활동, 끝 시각)은 다 Neo4j의 실행 활동 색인(run_activity)과,
// 기록 점의 (신호 이름, 시각)은 가 기록 표의 (kind, subject, at_ms) 색인과 같은 성격이다.
const SCHEMA = `
CREATE TABLE nodes (id TEXT PRIMARY KEY, type TEXT NOT NULL, props TEXT NOT NULL);
CREATE TABLE edges (src TEXT NOT NULL, dst TEXT NOT NULL, type TEXT NOT NULL, from_ms INTEGER, to_ms INTEGER, props TEXT NOT NULL);
CREATE INDEX idx_edges_src_type ON edges(src, type, from_ms);
CREATE INDEX idx_edges_dst_type ON edges(dst, type, from_ms);
CREATE INDEX idx_edges_type_from ON edges(type, from_ms);
CREATE INDEX idx_nodes_type ON nodes(type);
CREATE INDEX idx_nodes_type_t ON nodes(type, json_extract(props, '$.t'), json_extract(props, '$.line'));
CREATE INDEX idx_run_activity_end ON nodes(json_extract(props, '$.activity'), json_extract(props, '$.end')) WHERE type = 'Run';
CREATE INDEX idx_record_name_t ON nodes(json_extract(props, '$.name'), json_extract(props, '$.t')) WHERE type = 'Record';
`;

export function graphSqliteStore(file: string): Store {
  let db: DatabaseSync | null = null;
  /** 같은 질문 글은 한 번만 준비한다(가와 같다) */
  let prepared = new Map<string, StatementSync>();

  const open = (): DatabaseSync => {
    const d = new DatabaseSync(file);
    d.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL;");
    return d;
  };
  const shut = (): void => { db?.close(); db = null; prepared = new Map(); };
  const conn = (): DatabaseSync => db ?? (db = open());

  return {
    name: "graph-sqlite",

    async load(lines: Line[], catalog: Catalog) {
      shut();
      for (const f of [file, `${file}-wal`, `${file}-shm`]) rmSync(f, { force: true });
      // 앞 실행의 파일을 지우는 시간은 넣는 시간에 넣지 않는다(가와 같다). 그래프 모양 변환부터 넣는 시간이다
      const t0 = performance.now();
      const { nodes, edges } = toGraph(lines, catalog);
      const d = conn();
      d.exec(SCHEMA);
      const addNode = d.prepare("INSERT INTO nodes (id, type, props) VALUES (?, ?, ?)");
      const addEdge = d.prepare("INSERT INTO edges (src, dst, type, from_ms, to_ms, props) VALUES (?, ?, ?, ?, ?, ?)");
      d.exec("BEGIN");
      for (const n of nodes) addNode.run(n.id, n.type, JSON.stringify(n.props));
      for (const e of edges) addEdge.run(e.src, e.dst, e.type, e.from, e.to, JSON.stringify(e.props));
      d.exec("COMMIT");
      // 가와 같게 넣은 뒤 한 번 통계를 만든다(넣는 시간에 들어간다)
      d.exec("ANALYZE");
      d.exec("PRAGMA wal_checkpoint(TRUNCATE)");
      return { ms: performance.now() - t0 };
    },

    queryText: (q: QName) => GRAPH_SQLITE_QUERIES[q],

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
