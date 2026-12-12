/**
 * 저장소 다: Neo4j(Docker 컨테이너). toGraph 결과만 넣는다(나 SQLite 점·선 표와 같은 점·선).
 * 점 이름표 = 점 종류(NodeType), 관계 종류 = 선 종류(EdgeType). 점의 id와 props는 점 속성, 선의 from·to와 props는 관계 속성이다.
 * Neo4j는 null 속성을 저장하지 않는다: 끝 줄이 없는 구간의 to, 물건 없는 로봇 행동의 object 등은 「속성 없음」(읽으면 null)이다.
 * 시각(밀리초)은 2^31보다 크다. 넣을 때와 매개변수는 정수면 Neo4j 정수로 보내고, 읽은 Neo4j 정수는 number로 바꾼다.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import neo4j, { type Driver, type Record as NeoRecord, type ResultSummary, type Session } from "neo4j-driver";
import type { Catalog } from "../catalog";
import type { Line } from "../records";
import type { QName, Row } from "../questions";
import { toGraph, type GEdge, type GNode, type NodeType } from "../graph-shape";
import { NEO4J_QUERIES } from "./neo4j-queries";
import { QueryTimeout } from "./sqlite-worker";
import type { Store } from "./store";

const run = promisify(execFile);
const BATCH = 5_000;
/** 시간 제한 있는 질문(AI가 짠 질문)이 낼 수 있는 행 수 상한 */
export const MAX_ROWS = 1_000_000;
const LABELS: NodeType[] = ["Record", "Person", "Object", "Container", "Room", "Run", "Version", "Arrow", "Drop", "Robot", "Fire", "Action"];

// 점마다 id 유일 제약(선을 넣을 때 양 끝을 id로 찾는다). 넣은 뒤 만드는 색인은 질문이 거르는 값이다.
// 나 저장소 색인과 맞춘 것: 기록의 (시각, 줄 번호) 복합 색인(나의 (type, 시각, 줄 번호) 식 색인), 로봇 행동·울림·판본의 시각.
// 기록 시각 단독 색인, 판본 번호, 화살표·뺀 화살표 key, 실행의 활동 이름은 브리프 목록이다.
// 기록의 (신호 이름, 시각)은 2판 질문 다듬기에서 더했다(E, D가 쓴다). 가 기록 표의 (kind, subject, at_ms) 색인과 같은 성격이다.
const INDEXES = [
  "CREATE INDEX record_t FOR (n:Record) ON (n.t)",
  "CREATE INDEX record_t_line FOR (n:Record) ON (n.t, n.line)",
  "CREATE INDEX robot_t FOR (n:Robot) ON (n.t)",
  "CREATE INDEX fire_t FOR (n:Fire) ON (n.t)",
  "CREATE INDEX version_t FOR (n:Version) ON (n.t)",
  "CREATE INDEX version_version FOR (n:Version) ON (n.version)",
  "CREATE INDEX arrow_key FOR (n:Arrow) ON (n.key)",
  "CREATE INDEX drop_key FOR (n:Drop) ON (n.key)",
  "CREATE INDEX run_activity FOR (n:Run) ON (n.activity)",
  "CREATE INDEX record_name_t FOR (n:Record) ON (n.name, n.t)",
];

/** 정수 number → Neo4j 정수(소수는 그대로). null 속성은 뺀다 */
const toNeo = (v: unknown): unknown => (typeof v === "number" && Number.isInteger(v) ? neo4j.int(v) : v);
function neoProps(p: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(p)) if (v !== null && v !== undefined) out[k] = toNeo(v);
  return out;
}
/** 읽은 값의 Neo4j 정수 → number(안전한 범위 밖이면 던진다). 목록·묶음 안까지 바꾸고, 점·관계는 속성 묶음으로 바꾼다 */
function fromNeo(v: unknown): unknown {
  if (neo4j.isInt(v)) {
    if (!neo4j.integer.inSafeRange(v)) throw new Error(`number로 바꿀 수 없는 정수: ${v.toString()}`);
    return v.toNumber();
  }
  if (Array.isArray(v)) return v.map(fromNeo);
  if (neo4j.isNode(v) || neo4j.isRelationship(v)) return fromNeo(v.properties);
  if (v !== null && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype) {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromNeo(x)]));
  }
  return v;
}
const ms = (v: unknown): number => (neo4j.isInt(v) ? v.toNumber() : Number(v ?? 0));

/** 명령 하나를 돌린다(시험에서 바꿔 끼운다) */
export type Exec = (cmd: string, args: string[]) => Promise<unknown>;
/** 컨테이너와 같은 이미지. 지우기 컨테이너를 돌리는 데 쓴다(이미 받아 둔 이미지라 새로 받지 않는다) */
export const NEO4J_IMAGE = "neo4j:5.26";

/**
 * 새 저장소로 되돌리는 docker 명령들. 컨테이너를 멈추고, 같은 볼륨을 붙인 임시 컨테이너로
 * neo4j 데이터베이스의 저장 파일과 거래 기록을 지우고, 다시 켠다(system 데이터베이스는 둔다).
 * 켜지면 Neo4j가 빈 neo4j 데이터베이스를 새로 만든다.
 */
export function freshCommands(container: string): string[][] {
  return [
    ["stop", "-t", "120", container],
    ["run", "--rm", "--volumes-from", container, "--entrypoint", "rm", NEO4J_IMAGE, "-rf", "/data/databases/neo4j", "/data/transactions/neo4j"],
    ["start", container],
  ];
}
/** freshCommands를 차례로 돌린다. Bolt가 답할 때까지 기다리는 것은 부르는 쪽(저장소의 fresh)이 한다 */
export async function resetNeo4j(container: string, exec: Exec = (cmd, args) => run(cmd, args)): Promise<void> {
  for (const args of freshCommands(container)) await exec("docker", args);
}

export function neo4jStore(url: string, container: string): Store & { fresh(): Promise<void> } {
  let driver: Driver | null = null;

  /** 접속될 때까지 기다린다(컨테이너를 막 켠 뒤에는 몇 초 걸린다) */
  const conn = async (): Promise<Driver> => {
    if (driver) return driver;
    const d = neo4j.driver(url);
    const until = Date.now() + 120_000;
    for (;;) {
      const s = d.session();
      try { await s.run("RETURN 1"); break; } catch (e) {
        if (Date.now() > until) { await d.close(); throw e; }
        await new Promise((r) => setTimeout(r, 500));
      } finally { await s.close(); }
    }
    return (driver = d);
  };
  const shut = async (): Promise<void> => { const d = driver; driver = null; await d?.close(); };
  /** 컨테이너를 다시 켜고 접속될 때까지 기다린다 */
  const reopen = async (): Promise<void> => {
    await shut();
    await run("docker", ["restart", "-t", "120", container]); // 끄기를 120초까지 기다린다
    await conn();
  };

  /** 묶음 5,000개씩 UNWIND로 넣는다 */
  async function batches(s: Session, text: string, rows: unknown[]): Promise<void> {
    for (let i = 0; i < rows.length; i += BATCH) await s.run(text, { rows: rows.slice(i, i + BATCH) });
  }

  return {
    name: "neo4j",

    async load(lines: Line[], catalog: Catalog) {
      const s = (await conn()).session();
      try {
        // 비우기: 점·선을 묶음으로 지우고, 제약과 색인도 지운다(이름표·관계 종류 찾기 색인은 Neo4j 기본이라 둔다).
        // 앞 실행의 자료를 지우는 시간이라 넣는 시간에 넣지 않는다(45일을 지우는 데 약 8초. SQLite는 파일 지우기라 거의 0)
        await s.run("MATCH (n) CALL (n) { DETACH DELETE n } IN TRANSACTIONS OF 10000 ROWS");
        for (const r of (await s.run("SHOW CONSTRAINTS YIELD name")).records) await s.run(`DROP CONSTRAINT \`${r.get("name")}\``);
        for (const r of (await s.run("SHOW INDEXES YIELD name, type WHERE type <> 'LOOKUP'")).records) await s.run(`DROP INDEX \`${r.get("name")}\``);

        // 여기부터 넣는 시간: 그래프 모양 변환(나와 같다), 제약, 점, 선, 색인
        const t0 = performance.now();
        const { nodes, edges } = toGraph(lines, catalog);
        for (const l of LABELS) await s.run(`CREATE CONSTRAINT ${l.toLowerCase()}_id FOR (n:${l}) REQUIRE n.id IS UNIQUE`);

        // 점: 이름표마다
        const typeOf = new Map<string, NodeType>();
        const byLabel = new Map<NodeType, GNode[]>();
        for (const n of nodes) {
          typeOf.set(n.id, n.type);
          (byLabel.get(n.type) ?? byLabel.set(n.type, []).get(n.type)!).push(n);
        }
        for (const [label, ns] of byLabel) {
          await batches(s, `UNWIND $rows AS row CREATE (n:${label}) SET n = row`, ns.map((n) => neoProps({ id: n.id, ...n.props })));
        }
        // 선: (선 종류, 앞 점 이름표, 뒤 점 이름표)마다. 양 끝은 id 유일 제약의 색인으로 찾는다
        const byKind = new Map<string, GEdge[]>();
        for (const e of edges) {
          const k = `${e.type}|${typeOf.get(e.src)}|${typeOf.get(e.dst)}`;
          (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(e);
        }
        for (const [k, es] of byKind) {
          const [type, src, dst] = k.split("|");
          await batches(s,
            `UNWIND $rows AS row MATCH (a:${src} {id: row.src}) MATCH (b:${dst} {id: row.dst}) CREATE (a)-[r:${type}]->(b) SET r = row.props`,
            es.map((e) => ({ src: e.src, dst: e.dst, props: neoProps({ from: e.from, to: e.to, ...e.props }) })));
        }
        // 질문 색인을 만들고 모두 쓸 수 있게 될 때까지 기다린다(결정 18: 통계 단계에 해당, 넣는 시간에 들어간다)
        for (const q of INDEXES) await s.run(q);
        await s.run("CALL db.awaitIndexes(600)");
        return { ms: performance.now() - t0 };
      } finally {
        await s.close();
      }
    },

    queryText: (q: QName) => NEO4J_QUERIES[q],

    async runRaw(text: string, params: Record<string, unknown>, timeoutMs: number) {
      // 시간 제한 있는 질문(AI가 짠 질문)은 가·나처럼 읽기 전용으로 돌린다: 쓰기(CREATE, SET, DELETE …)는 Neo4j가 거절한다
      const s = (await conn()).session(timeoutMs === Infinity ? {} : { defaultAccessMode: neo4j.session.READ });
      try {
        const p = Object.fromEntries(Object.entries(params).map(([k, v]) => [k, toNeo(v)]));
        let records: NeoRecord[], summary: ResultSummary;
        if (timeoutMs === Infinity) {
          ({ records, summary } = await s.run(text, p));
        } else {
          // 시간 제한 있는 질문은 한 줄씩 받아 MAX_ROWS를 넘으면 멈춘다(전부 쏟아 내는 질문이 메모리를 다 쓰지 않게)
          const it = s.run(text, p, { timeout: timeoutMs })[Symbol.asyncIterator]();
          records = [];
          for (;;) {
            const n = await it.next();
            if (n.done) { summary = n.value; break; }
            if (records.push(n.value) > MAX_ROWS) {
              await it.return?.();
              throw new Error(`행이 ${MAX_ROWS.toLocaleString("en-US")}개를 넘어 멈췄다`);
            }
          }
        }
        const rows: Row[] = records.map((r) => Object.fromEntries(r.keys.map((k) => [k, fromNeo(r.get(k))])));
        return { rows, innerMs: ms(summary.resultAvailableAfter) + ms(summary.resultConsumedAfter) };
      } catch (e) {
        // 클라이언트가 정한 시간이 지나 Neo4j가 멈춘 질문
        if (timeoutMs !== Infinity && /TransactionTimedOut/.test(String((e as { code?: string }).code))) throw new QueryTimeout(timeoutMs);
        throw e;
      } finally {
        await s.close();
      }
    },

    reopen,

    async close() { await shut(); },

    /**
     * 빈 저장소에서 다시 시작한다: 접속을 끊고 resetNeo4j로 저장 파일·거래 기록을 지운 뒤 Bolt가 답할 때까지 기다린다.
     * DETACH DELETE로는 저장 파일이 줄지 않아 디스크가 앞 자료에 따라 달라진다. 지우는 시간이라 넣는 시간에 넣지 않는다.
     */
    async fresh() {
      await shut();
      await resetNeo4j(container);
      await conn();
    },

    /**
     * 데이터베이스 저장 파일만 잰다. 거래 기록(/data/transactions)은 넣고 지울 때마다 쌓여 자료 크기와 상관없이 커진다.
     * 재기 전에 컨테이너를 다시 켠다: 정상 종료 때 체크포인트를 해서 바뀐 페이지가 저장 파일에 쓰인다
     * (SQLite의 TRUNCATE 체크포인트에 해당. Community 판에는 db.checkpoint()가 없다). 넣는 시간에 들어가지 않는다.
     */
    async size() {
      await reopen();
      const { stdout } = await run("docker", ["exec", container, "du", "-sb", "/data/databases/neo4j"]);
      return { diskBytes: Number(stdout.trim().split(/\s+/)[0]) };
    },
  };
}
