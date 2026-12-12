/**
 * 저장소 가(로봇 기록 표 events 그대로)의 질문 글 8개. 사람이 손으로 쓴 SQL이다.
 * 표: events(id, at_ms, day, kind, subject, text, data). 기록 줄 하나가 한 행이고 data는 줄 전체 JSON이다.
 * 넣을 때 짝짓지 않았으므로 놓임·칸 관계·활동 구간은 질문할 때 시작 줄과 그 뒤 첫 끝 줄을 짝지어 만든다.
 * 「그 뒤」는 id 순서다(같은 밀리초의 줄도 순서가 있다). 질문 시각 $t 뒤의 줄은 보지 않는다.
 */
import type { QName } from "../questions";

export const EVENTS_QUERIES: Record<QName, string> = {
  // A: 물건이 시각 $t에 마지막으로 놓인 칸
  A: `
SELECT json_extract(data, '$.target') AS container
FROM events
WHERE kind = 'scene' AND json_extract(data, '$.relation') = 'placed_at'
  AND subject = $object AND json_extract(data, '$.edge') = 'start' AND at_ms <= $t
ORDER BY at_ms DESC, id DESC
LIMIT 1`,

  // B: A의 칸에서 시작해, $t에 열려 있는 칸 관계(시작 줄 뒤에 같은 짝의 끝 줄이 아직 없음)를 따라 방까지
  B: `
WITH RECURSIVE chain(depth, container) AS (
  SELECT 1, (
    SELECT json_extract(data, '$.target') FROM events
    WHERE kind = 'scene' AND json_extract(data, '$.relation') = 'placed_at'
      AND subject = $object AND json_extract(data, '$.edge') = 'start' AND at_ms <= $t
    ORDER BY at_ms DESC, id DESC LIMIT 1)
  UNION ALL
  SELECT depth + 1, (
    SELECT json_extract(s.data, '$.outer') FROM events s
    WHERE s.kind = 'container' AND s.subject = chain.container
      AND json_extract(s.data, '$.edge') = 'start' AND s.at_ms <= $t
      AND NOT EXISTS (
        SELECT 1 FROM events e
        WHERE e.kind = 'container' AND e.subject = s.subject
          AND e.at_ms BETWEEN s.at_ms AND $t AND e.id > s.id
          AND json_extract(e.data, '$.edge') = 'end'
          AND json_extract(e.data, '$.outer') = json_extract(s.data, '$.outer'))
    ORDER BY s.at_ms DESC, s.id DESC LIMIT 1)
  FROM chain
  WHERE container IS NOT NULL AND container NOT LIKE 'room:%'
)
SELECT depth, container,
  (SELECT substr(container, 6) FROM chain WHERE container LIKE 'room:%') AS room
FROM chain
WHERE container IS NOT NULL AND container NOT LIKE 'room:%'`,

  // C: 지난 30일의 「$from 끝」 줄마다, 그 뒤 「$to 시작」 줄이 $withinSec초 안에(그리고 $t까지) 있으면 센다
  C: `
SELECT COUNT(*) AS n
FROM events e
WHERE e.kind = 'activity' AND e.subject = $from AND json_extract(e.data, '$.edge') = 'end'
  AND e.at_ms BETWEEN $t - $windowMs AND $t
  AND EXISTS (
    SELECT 1 FROM events s
    WHERE s.kind = 'activity' AND s.subject = $to AND json_extract(s.data, '$.edge') = 'start'
      AND s.at_ms BETWEEN e.at_ms AND min(e.at_ms + $withinSec * 1000, $t) AND s.id > e.id)`,

  // D: 지난 30일, $activity 실행 안에서 자리를 뜬 뒤 처음 앉거나 나타나기까지의 초. 실행이 끝나기 전에 돌아온 것만
  D: `
WITH leaves AS (
  -- 자리 떠남마다 그 시각 이하의 마지막 $activity 줄: 시작 줄이면 실행 안이다
  SELECT l.id, l.at_ms,
    (SELECT a.id FROM events a
     WHERE a.kind = 'activity' AND a.subject = $activity AND a.at_ms <= l.at_ms
     ORDER BY a.at_ms DESC, a.id DESC LIMIT 1) AS last_line
  FROM events l
  WHERE l.kind = 'signal' AND l.subject = 'left seat' AND l.at_ms BETWEEN $t - $windowMs AND $t
),
trips AS (
  SELECT lv.at_ms AS left_ms,
    -- 그 실행의 끝: 시작 줄 뒤 첫 끝 줄($t 뒤면 아직 안 끝남)
    (SELECT e.at_ms FROM events e
     WHERE e.kind = 'activity' AND e.subject = $activity AND json_extract(e.data, '$.edge') = 'end'
       AND e.at_ms BETWEEN run.at_ms AND $t AND e.id > run.id
     ORDER BY e.at_ms, e.id LIMIT 1) AS end_ms,
    -- 자리 떠남 뒤 처음 앉음·사람 나타남
    (SELECT b.at_ms FROM events b
     WHERE b.kind = 'signal' AND b.subject IN ('sat down', 'person appeared')
       AND b.at_ms BETWEEN lv.at_ms AND $t AND b.id > lv.id
     ORDER BY b.at_ms, b.id LIMIT 1) AS back_ms
  FROM leaves lv JOIN events run ON run.id = lv.last_line
  WHERE json_extract(run.data, '$.edge') = 'start'
),
secs AS (
  SELECT (back_ms - left_ms) / 1000.0 AS sec FROM trips
  WHERE back_ms IS NOT NULL AND (end_ms IS NULL OR back_ms < end_ms)
),
ranked AS (
  SELECT sec, ROW_NUMBER() OVER (ORDER BY sec) AS i, COUNT(*) OVER () AS cnt FROM secs
)
SELECT COUNT(*) AS n, AVG(sec) AS mean_sec,
  AVG(CASE WHEN i IN ((cnt + 1) / 2, (cnt + 2) / 2) THEN sec END) AS median_sec
FROM ranked`,

  // E: 지난 30일, 활동 실행 안에 나온 사람의 마무리 신호 중 실행 시작부터 그 신호까지 같은 행동·같은 물건의 로봇 줄이 없는 것
  E: `
WITH finishing AS (
  -- 고정 목록의 「마무리 신호 ↔ 활동, 로봇 행동」 대응표
  SELECT json_extract(f.value, '$.signal') AS signal, json_extract(f.value, '$.activity') AS activity,
    json_extract(f.value, '$.action') AS action
  FROM events c, json_each(c.data, '$.finishing') f
  WHERE c.kind = 'catalog'
),
finishes AS (
  SELECT l.at_ms, f.activity, f.action, json_extract(l.data, '$.object') AS object,
    -- 신호 시각 이하의 마지막 그 활동 줄: 시작 줄이면 실행 안이다
    (SELECT a.id FROM events a
     WHERE a.kind = 'activity' AND a.subject = f.activity AND a.at_ms <= l.at_ms
     ORDER BY a.at_ms DESC, a.id DESC LIMIT 1) AS last_line
  FROM events l JOIN finishing f ON f.signal = l.subject
  WHERE l.kind = 'signal' AND l.at_ms BETWEEN $t - $windowMs AND $t
)
SELECT x.at_ms AS t, x.activity, x.action, x.object
FROM finishes x JOIN events run ON run.id = x.last_line
WHERE json_extract(run.data, '$.edge') = 'start'
  AND NOT EXISTS (
    SELECT 1 FROM events r
    WHERE r.kind = 'robot' AND r.subject = x.action AND r.at_ms BETWEEN run.at_ms AND x.at_ms
      AND json_extract(r.data, '$.object') IS x.object)`,

  // F: 밤 줄이 지난 30일 안인 판본마다, 출발 ≠ 도착인 화살표별 울림 수와 헛울림 수(울림 뒤 처음 나온 활동 줄의 상태 ≠ 도착)
  F: `
WITH versions AS (
  SELECT json_extract(data, '$.version') AS version, data FROM events
  WHERE kind = 'night' AND at_ms BETWEEN $t - $windowMs AND $t
),
arrows AS MATERIALIZED (
  SELECT v.version, json_extract(a.value, '$.key') AS arrow, json_extract(a.value, '$.to') AS to_state
  FROM versions v, json_each(v.data, '$.arrows') a
  WHERE json_extract(a.value, '$.from') <> json_extract(a.value, '$.to')
),
fires AS MATERIALIZED (
  SELECT a.version, a.arrow, a.to_state,
    (SELECT n.subject || CASE json_extract(n.data, '$.edge') WHEN 'start' THEN ' ongoing' ELSE ' done' END
     FROM events n
     WHERE n.kind = 'activity' AND n.at_ms BETWEEN f.at_ms AND $t AND n.id > f.id
     ORDER BY n.at_ms, n.id LIMIT 1) AS next_state
  FROM events f JOIN arrows a ON a.version = json_extract(f.data, '$.version') AND a.arrow = f.subject
  WHERE f.kind = 'fire' AND f.at_ms <= $t
)
SELECT version, arrow, COUNT(*) AS fires,
  SUM(next_state IS NOT NULL AND next_state <> to_state) AS false_fires
FROM fires
GROUP BY version, arrow`,

  // G: 오늘 판본(시각 $t 이하의 마지막 밤 줄)에 없는 도움 화살표를 뺀 가장 최근 판본과, 그 판본이 적은 근거 줄
  G: `
WITH wanted AS (
  SELECT $activity || ' ongoing|Timeout|' || $activity || ' done|' || $action AS arrow
),
today AS (
  SELECT id, json_extract(data, '$.version') AS version, data FROM events
  WHERE kind = 'night' AND at_ms <= $t
  ORDER BY at_ms DESC, id DESC LIMIT 1
),
dropped AS (
  -- 시각 조건(at_ms <= $t)은 n.id <= today.id와 같은 밤 줄을 고르지만, 이것이 있어야 시각 색인으로 $t부터 거꾸로 읽는다
  -- (없으면 기록 맨 끝 줄부터 거꾸로 읽었다)
  SELECT json_extract(n.data, '$.version') AS version, d.value AS item
  FROM events n, json_each(n.data, '$.dropped') d, wanted, today
  WHERE n.kind = 'night' AND n.at_ms <= $t AND n.id <= today.id AND json_extract(d.value, '$.key') = wanted.arrow
  ORDER BY n.at_ms DESC, n.id DESC LIMIT 1
)
SELECT dropped.version AS drop_version, today.version - dropped.version AS hops, ev.value AS evidence
FROM today, dropped LEFT JOIN json_each(dropped.item, '$.evidence') ev
WHERE NOT EXISTS (
  SELECT 1 FROM json_each(today.data, '$.arrows') a, wanted WHERE json_extract(a.value, '$.key') = wanted.arrow)`,

  // H: 물건이 마지막으로 보인 지 $unseenMin분이 넘었으면, 지난 30일 같은 칸에 같이 놓여 있던 시간이 가장 긴 물건 3개와 그 물건의 지금 칸
  H: `
WITH seen AS (
  -- 마지막으로 보인 때: 그 물건이 주어이거나 대상인 장면 줄의 가장 늦은 시각
  SELECT MAX(at_ms) AS at_ms FROM (
    SELECT MAX(at_ms) AS at_ms FROM events WHERE kind = 'scene' AND subject = $object AND at_ms <= $t
    UNION ALL
    SELECT MAX(at_ms) FROM events WHERE kind = 'scene' AND json_extract(data, '$.target') = $object AND at_ms <= $t)
),
-- 창 시작 때 놓여 있었을 수 있는 것: 물건마다 창 전 마지막 놓임 시작 줄(물건은 한 번에 한 곳에만 놓인다)
before AS (
  SELECT (
    SELECT p.id FROM events p
    WHERE p.kind = 'scene' AND json_extract(p.data, '$.relation') = 'placed_at' AND p.subject = json_extract(o.value, '$.id')
      AND json_extract(p.data, '$.edge') = 'start' AND p.at_ms < $t - $windowMs
    ORDER BY p.at_ms DESC, p.id DESC LIMIT 1) AS id
  FROM events c, json_each(c.data, '$.objects') o
  WHERE c.kind = 'catalog'
),
-- 물건 $object가 지난 30일에 놓였을 수 있는 칸
mine AS (
  SELECT json_extract(data, '$.target') AS container FROM events
  WHERE kind = 'scene' AND json_extract(data, '$.relation') = 'placed_at' AND subject = $object
    AND json_extract(data, '$.edge') = 'start' AND at_ms BETWEEN $t - $windowMs AND $t
  UNION
  SELECT json_extract(data, '$.target') FROM events WHERE id IN (SELECT id FROM before) AND subject = $object
),
-- 지난 30일과 겹칠 수 있는 놓임 시작 줄: 그 칸들에서 창 안에 시작한 것과 창 시작 때 놓여 있었을 수 있는 것
starts AS (
  SELECT id FROM events
  WHERE kind = 'scene' AND json_extract(data, '$.relation') = 'placed_at'
    AND json_extract(data, '$.target') IN (SELECT container FROM mine)
    AND json_extract(data, '$.edge') = 'start' AND at_ms BETWEEN $t - $windowMs AND $t
  UNION
  SELECT id FROM before
),
-- 놓임 구간 [시작, 끝)을 지난 30일로 자른 것. 끝 = 시작 줄 뒤 같은 짝의 첫 끝 줄, $t까지 없으면 $t
placed AS MATERIALIZED (
  SELECT s.subject AS object, json_extract(s.data, '$.target') AS container,
    max(s.at_ms, $t - $windowMs) AS from_ms,
    coalesce((
      SELECT e.at_ms FROM events e
      WHERE e.kind = 'scene' AND json_extract(e.data, '$.relation') = 'placed_at' AND e.subject = s.subject
        AND json_extract(e.data, '$.edge') = 'end' AND json_extract(e.data, '$.target') = json_extract(s.data, '$.target')
        AND e.at_ms BETWEEN s.at_ms AND $t AND e.id > s.id
      ORDER BY e.at_ms, e.id LIMIT 1), $t) AS to_ms
  FROM events s
  WHERE s.id IN (SELECT id FROM starts)
),
together AS (
  SELECT y.object, min(x.to_ms, y.to_ms) - max(x.from_ms, y.from_ms) AS ms
  FROM placed x JOIN placed y ON y.container = x.container AND y.object <> x.object
  WHERE x.object = $object
)
SELECT object, SUM(ms) / 1000.0 AS overlap_sec,
  (SELECT json_extract(p.data, '$.target') FROM events p
   WHERE p.kind = 'scene' AND json_extract(p.data, '$.relation') = 'placed_at'
     AND p.subject = together.object AND json_extract(p.data, '$.edge') = 'start' AND p.at_ms <= $t
   ORDER BY p.at_ms DESC, p.id DESC LIMIT 1) AS container
FROM together
WHERE ms > 0 AND (SELECT $t - at_ms FROM seen) > $unseenMin * 60000
GROUP BY object
ORDER BY SUM(ms) DESC, object
LIMIT 3`,
};
