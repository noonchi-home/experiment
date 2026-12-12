/**
 * 저장소 나(SQLite 점 표 + 선 표)의 질문 글 8개. 사람이 손으로 쓴 SQL이고 nodes, edges 두 표만 쓴다.
 * 표: nodes(id, type, props), edges(src, dst, type, from_ms, to_ms, props). 점·선의 종류와 값은 graph-shape.ts의 설명을 따른다.
 * - 기록 점(type 'Record')의 props는 줄의 값 그대로이고 props.line이 줄 번호다. 「그 뒤」는 (시각, 줄 번호) 순서다.
 * - 구간 선(PLACED, INSIDE, IN_ROOM)은 [from_ms, to_ms)이고 끝 줄이 없으면 to_ms가 null이다.
 *   끝이 $t 뒤인 구간은 $t에 아직 안 끝난 것이다. 시각 x ≤ $t가 구간 안인가는 「from_ms ≤ x AND (to_ms IS NULL OR x < to_ms)」다.
 * - 질문 시각 $t 뒤의 점·선은 보지 않는다.
 */
import type { QName } from "../questions";

export const GRAPH_SQLITE_QUERIES: Record<QName, string> = {
  // A: 물건에서 나가는 놓임 선 중 $t 이하에 시작한 마지막 것의 칸
  A: `
SELECT dst AS container
FROM edges
WHERE type = 'PLACED' AND src = $object AND from_ms <= $t
ORDER BY from_ms DESC, json_extract(props, '$.line') DESC
LIMIT 1`,

  // B: A의 칸에서 시작해 $t에 열려 있는 안에 있음(INSIDE)·있는 방(IN_ROOM) 선을 따라 방까지
  B: `
WITH RECURSIVE chain(depth, id) AS (
  SELECT 1, (
    SELECT dst FROM edges
    WHERE type = 'PLACED' AND src = $object AND from_ms <= $t
    ORDER BY from_ms DESC, json_extract(props, '$.line') DESC LIMIT 1)
  UNION ALL
  SELECT depth + 1, (
    SELECT e.dst FROM edges e
    WHERE e.src = chain.id AND e.type IN ('INSIDE', 'IN_ROOM')
      AND e.from_ms <= $t AND (e.to_ms IS NULL OR e.to_ms > $t)
    ORDER BY e.from_ms DESC, json_extract(e.props, '$.line') DESC LIMIT 1)
  FROM chain JOIN nodes n ON n.id = chain.id
  WHERE n.type = 'Container'
)
SELECT c.depth, c.id AS container,
  (SELECT json_extract(r.props, '$.name') FROM chain x JOIN nodes r ON r.id = x.id WHERE r.type = 'Room') AS room
FROM chain c JOIN nodes n ON n.id = c.id
WHERE n.type = 'Container'`,

  // C: 지난 30일에 끝난 $from 실행마다, 그 끝 기록 뒤 $withinSec초 안에(그리고 $t까지) 시작한 $to 실행이 있으면 센다
  //    $from 실행 점은 (활동, 끝 시각) 색인으로 바로 찾는다. 실행 점의 end·endLine은 그 실행의 끝 선(RUN_END) 시각·줄 번호와 같다
  C: `
SELECT COUNT(*) AS n
FROM nodes p
WHERE p.type = 'Run' AND json_extract(p.props, '$.activity') = $from
  AND json_extract(p.props, '$.end') BETWEEN $t - $windowMs AND $t
  AND EXISTS (
    SELECT 1 FROM edges s JOIN nodes q ON q.id = s.src
    WHERE s.type = 'RUN_START'
      AND s.from_ms BETWEEN json_extract(p.props, '$.end') AND min(json_extract(p.props, '$.end') + $withinSec * 1000, $t)
      AND json_extract(s.props, '$.line') > json_extract(p.props, '$.endLine')
      AND json_extract(q.props, '$.activity') = $to)`,

  // D: 지난 30일, $activity 실행 안의 자리 떠남 기록마다 그 뒤 처음 앉음·사람 나타남까지의 초. 실행이 끝나기 전에 돌아온 것만
  D: `
WITH runs AS MATERIALIZED (
  -- 지난 30일과 겹치는 $activity 실행. 끝이 $t 뒤면 아직 안 끝남(null)
  SELECT json_extract(props, '$.start') AS start_ms,
    CASE WHEN json_extract(props, '$.end') <= $t THEN json_extract(props, '$.end') END AS end_ms
  FROM nodes
  WHERE type = 'Run' AND json_extract(props, '$.activity') = $activity
    AND json_extract(props, '$.start') <= $t
    AND (json_extract(props, '$.end') IS NULL OR json_extract(props, '$.end') > $t - $windowMs)
),
trips AS MATERIALIZED (
  SELECT json_extract(l.props, '$.t') AS left_ms, runs.end_ms,
    -- 자리 떠남 뒤 처음 앉음·사람 나타남
    (SELECT json_extract(b.props, '$.t') FROM nodes b
     WHERE b.type = 'Record' AND json_extract(b.props, '$.t') BETWEEN json_extract(l.props, '$.t') AND $t
       AND json_extract(b.props, '$.kind') = 'signal' AND json_extract(b.props, '$.name') IN ('sat down', 'person appeared')
       AND json_extract(b.props, '$.line') > json_extract(l.props, '$.line')
     ORDER BY json_extract(b.props, '$.t'), json_extract(b.props, '$.line') LIMIT 1) AS back_ms
  FROM runs JOIN nodes l
    ON l.type = 'Record' AND json_extract(l.props, '$.t') BETWEEN max(runs.start_ms, $t - $windowMs) AND coalesce(runs.end_ms, $t)
  WHERE json_extract(l.props, '$.kind') = 'signal' AND json_extract(l.props, '$.name') = 'left seat'
),
secs AS (
  -- 실행이 끝나기 전에 돌아온 것만(그래서 끝 시각에 딱 자리를 뜬 것도 빠진다)
  SELECT (back_ms - left_ms) / 1000.0 AS sec FROM trips
  WHERE back_ms IS NOT NULL AND (end_ms IS NULL OR back_ms < end_ms)
),
ranked AS (
  SELECT sec, ROW_NUMBER() OVER (ORDER BY sec) AS i, COUNT(*) OVER () AS cnt FROM secs
)
SELECT COUNT(*) AS n, AVG(sec) AS mean_sec,
  AVG(CASE WHEN i IN ((cnt + 1) / 2, (cnt + 2) / 2) THEN sec END) AS median_sec
FROM ranked`,

  // E: 지난 30일, 활동 실행 안에 나온 사람의 마무리 신호(로봇 행동 목록 점 Action의 finishSignal) 중
  //    실행 시작부터 그 신호까지 같은 행동·같은 물건의 로봇 행동 점이 없는 것
  E: `
WITH runs AS MATERIALIZED (
  -- 도움이 있는 활동의 실행 중 지난 30일과 겹치는 것(신호 시각은 $t 이하라 끝이 $t 뒤여도 「신호 < 끝」으로 그대로 본다)
  SELECT json_extract(r.props, '$.start') AS start_ms, json_extract(r.props, '$.end') AS end_ms,
    json_extract(a.props, '$.activity') AS activity, json_extract(a.props, '$.name') AS action,
    json_extract(a.props, '$.finishSignal') AS signal
  FROM nodes r JOIN nodes a ON a.type = 'Action' AND json_extract(a.props, '$.activity') = json_extract(r.props, '$.activity')
  WHERE r.type = 'Run' AND json_extract(r.props, '$.start') <= $t
    AND (json_extract(r.props, '$.end') IS NULL OR json_extract(r.props, '$.end') > $t - $windowMs)
),
finishes AS (
  -- 지난 30일의 마무리 신호 기록 중 그 활동 실행 안(시작 ≤ 신호 < 끝)인 것.
  -- 실행마다 (신호 이름, 시각) 색인으로 그 신호 기록만 찾는다. CROSS JOIN은 실행을 바깥에 두라는 SQLite 순서 지정이다
  -- (그냥 JOIN이면 SQLite가 30일 기록 전체를 바깥에서 훑는 순서를 골랐다)
  SELECT runs.start_ms, runs.activity, runs.action,
    json_extract(s.props, '$.t') AS t, json_extract(s.props, '$.object') AS object
  FROM runs CROSS JOIN nodes s
    ON s.type = 'Record' AND json_extract(s.props, '$.name') = runs.signal
      AND json_extract(s.props, '$.t') BETWEEN max(runs.start_ms, $t - $windowMs) AND $t
      AND (runs.end_ms IS NULL OR json_extract(s.props, '$.t') < runs.end_ms)
  WHERE json_extract(s.props, '$.kind') = 'signal'
)
SELECT t, activity, action, object
FROM finishes f
WHERE NOT EXISTS (
  SELECT 1 FROM nodes b
  WHERE b.type = 'Robot' AND json_extract(b.props, '$.t') BETWEEN f.start_ms AND f.t
    AND json_extract(b.props, '$.action') = f.action AND json_extract(b.props, '$.object') IS f.object)`,

  // F: 밤 시각이 지난 30일 안인 판본마다, 출발 ≠ 도착인 화살표별 울림 수와 헛울림 수(울림 뒤 처음 나온 활동 기록의 상태 ≠ 도착)
  F: `
WITH arrows AS (
  SELECT json_extract(v.props, '$.version') AS version, a.id, json_extract(a.props, '$.key') AS arrow,
    json_extract(a.props, '$.to') AS to_state
  FROM nodes v JOIN edges h ON h.src = v.id AND h.type = 'HAS' JOIN nodes a ON a.id = h.dst
  WHERE v.type = 'Version' AND json_extract(v.props, '$.t') BETWEEN $t - $windowMs AND $t
    AND json_extract(a.props, '$.from') <> json_extract(a.props, '$.to')
),
fires AS MATERIALIZED (
  SELECT x.version, x.arrow, x.to_state,
    (SELECT json_extract(n.props, '$.activity') || CASE json_extract(n.props, '$.edge') WHEN 'start' THEN ' ongoing' ELSE ' done' END
     FROM nodes n
     WHERE n.type = 'Record' AND json_extract(n.props, '$.t') BETWEEN json_extract(f.props, '$.t') AND $t
       AND json_extract(n.props, '$.kind') = 'activity' AND json_extract(n.props, '$.line') > json_extract(f.props, '$.line')
     ORDER BY json_extract(n.props, '$.t'), json_extract(n.props, '$.line') LIMIT 1) AS next_state
  FROM arrows x JOIN edges w ON w.dst = x.id AND w.type = 'FIRED' JOIN nodes f ON f.id = w.src
  WHERE w.from_ms <= $t
)
SELECT version, arrow, COUNT(*) AS fires,
  SUM(next_state IS NOT NULL AND next_state <> to_state) AS false_fires
FROM fires
GROUP BY version, arrow`,

  // G: 오늘 판본(시각 $t 이하의 마지막 판본)에 없는 도움 화살표를, 다음 밤(NEXT_NIGHT) 선을 거슬러 가며 뺀 판본을 찾고 그 근거 기록까지
  G: `
WITH RECURSIVE wanted(key) AS (
  SELECT $activity || ' ongoing|Timeout|' || $activity || ' done|' || $action
),
today AS (
  SELECT id FROM nodes
  WHERE type = 'Version' AND json_extract(props, '$.t') <= $t
  ORDER BY json_extract(props, '$.t') DESC, json_extract(props, '$.line') DESC LIMIT 1
),
dropped AS (
  -- 판본 → 그 판본이 뺀 화살표(key가 wanted인 것)
  SELECT x.src AS version_id, d.id AS drop_id
  FROM edges x JOIN nodes d ON d.id = x.dst, wanted
  WHERE x.type = 'DROPPED' AND json_extract(d.props, '$.key') = wanted.key
),
back(id, hops) AS (
  -- 오늘 판본에 그 화살표가 있으면 시작하지 않는다
  SELECT today.id, 0 FROM today
  WHERE NOT EXISTS (
    SELECT 1 FROM edges h JOIN nodes a ON a.id = h.dst, wanted
    WHERE h.src = today.id AND h.type = 'HAS' AND json_extract(a.props, '$.key') = wanted.key)
  UNION ALL
  -- 뺀 판본에 닿을 때까지 한 밤씩 거슬러 간다
  SELECT e.src, back.hops + 1
  FROM back JOIN edges e ON e.dst = back.id AND e.type = 'NEXT_NIGHT'
  WHERE back.id NOT IN (SELECT version_id FROM dropped)
)
SELECT json_extract(v.props, '$.version') AS drop_version, back.hops, json_extract(r.props, '$.line') AS evidence
FROM back JOIN dropped ON dropped.version_id = back.id JOIN nodes v ON v.id = back.id
  LEFT JOIN edges ev ON ev.src = dropped.drop_id AND ev.type = 'EVIDENCE'
  LEFT JOIN nodes r ON r.id = ev.dst`,

  // H: 물건이 마지막으로 보인 지 $unseenMin분이 넘었으면, 지난 30일 같은 칸에 같이 놓여 있던 시간이 가장 긴 물건 3개와 그 물건의 지금 칸
  H: `
WITH seen AS (
  -- 마지막으로 보인 때: 그 물건을 가리키는(ABOUT) 장면 기록의 가장 늦은 시각
  SELECT a.from_ms AS at_ms
  FROM edges a JOIN nodes r ON r.id = a.src
  WHERE a.type = 'ABOUT' AND a.dst = $object AND a.from_ms <= $t AND json_extract(r.props, '$.kind') = 'scene'
  ORDER BY a.from_ms DESC LIMIT 1
),
mine AS (
  -- $object의 놓임 선을 지난 30일로 자른 것. 끝이 없거나 $t 뒤면 $t까지
  SELECT dst AS container, max(from_ms, $t - $windowMs) AS from_ms, min(coalesce(to_ms, $t), $t) AS to_ms
  FROM edges
  WHERE type = 'PLACED' AND src = $object AND from_ms <= $t AND (to_ms IS NULL OR to_ms > $t - $windowMs)
),
together AS (
  -- 같은 칸에 들어온 다른 물건의 놓임 선과 겹친 밀리초
  SELECT o.src AS object, min(mine.to_ms, coalesce(o.to_ms, $t)) - max(mine.from_ms, o.from_ms) AS ms
  FROM mine JOIN edges o ON o.dst = mine.container AND o.type = 'PLACED'
  WHERE o.src <> $object AND o.from_ms < mine.to_ms
)
SELECT object, SUM(ms) / 1000.0 AS overlap_sec,
  (SELECT p.dst FROM edges p
   WHERE p.type = 'PLACED' AND p.src = together.object AND p.from_ms <= $t
   ORDER BY p.from_ms DESC, json_extract(p.props, '$.line') DESC LIMIT 1) AS container
FROM together
WHERE ms > 0 AND (SELECT $t - at_ms FROM seen) > $unseenMin * 60000
GROUP BY object
ORDER BY SUM(ms) DESC, object
LIMIT 3`,
};
