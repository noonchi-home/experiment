/**
 * 저장소 다(Neo4j)의 질문 글 8개. 사람이 손으로 쓴 Cypher이고, 나(graph-sqlite-queries.ts)와 같은 점·선을 같은 뜻으로 묻는다.
 * 점 이름표와 속성은 graph-shape.ts의 설명을 따른다(id는 점 속성). 선의 from·to·line·endLine은 관계 속성이다.
 * - 「그 뒤」는 (시각 t, 줄 번호 line) 순서다.
 * - 구간 선(PLACED, INSIDE, IN_ROOM)은 [from, to)이고 끝 줄이 없으면 to가 없다(null).
 *   끝이 $t 뒤인 구간은 $t에 아직 안 끝난 것이다. 시각 x ≤ $t가 구간 안인가는 「from ≤ x AND (to IS NULL OR x < to)」다.
 * - 질문 시각 $t 뒤의 점·선은 보지 않는다.
 */
import type { QName } from "../questions";

export const NEO4J_QUERIES: Record<QName, string> = {
  // A: 물건에서 나가는 놓임 선 중 $t 이하에 시작한 마지막 것의 칸
  A: `
MATCH (:Object {id: $object})-[p:PLACED]->(c)
WHERE p.from <= $t
RETURN c.id AS container
ORDER BY p.from DESC, p.line DESC
LIMIT 1`,

  // B: A의 칸에서 $t에 열려 있는 안에 있음(INSIDE) 선을 끝까지 따라가고, 가장 바깥 칸의 있는 방(IN_ROOM)
  B: `
MATCH (:Object {id: $object})-[p:PLACED]->(first)
WHERE p.from <= $t
WITH first ORDER BY p.from DESC, p.line DESC LIMIT 1
MATCH path = (first)-[ins:INSIDE*0..]->(top)
WHERE all(r IN ins WHERE r.from <= $t AND (r.to IS NULL OR r.to > $t))
  AND NOT EXISTS { MATCH (top)-[r:INSIDE]->() WHERE r.from <= $t AND (r.to IS NULL OR r.to > $t) }
OPTIONAL MATCH (top)-[r:IN_ROOM]->(room:Room)
WHERE r.from <= $t AND (r.to IS NULL OR r.to > $t)
UNWIND range(1, length(path) + 1) AS depth
RETURN depth, nodes(path)[depth - 1].id AS container, room.name AS room`,

  // C: 지난 30일에 끝난 $from 실행마다, 그 끝 기록 뒤 $withinSec초 안에(그리고 $t까지) 시작한 $to 실행이 있으면 센다.
  //    $to 실행은 그 시간 안의 기록(기록 시각 색인)에서 실행 시작(RUN_START) 선을 거슬러 찾는다($to 실행 전체를 훑지 않게).
  //    시작 기록의 t·line은 그 실행의 start·startLine과 같다
  C: `
MATCH (p:Run {activity: $from})
WHERE p.end >= $t - $windowMs AND p.end <= $t
  AND EXISTS {
    MATCH (r:Record)<-[:RUN_START]-(q:Run)
    USING INDEX r:Record(t)
    WHERE r.t >= p.end AND r.t <= p.end + $withinSec * 1000 AND r.t <= $t
      AND r.line > p.endLine AND q.activity = $to
  }
RETURN count(p) AS n`,

  // D: 지난 30일, $activity 실행 안의 자리 떠남 기록마다 그 뒤 처음 앉음·사람 나타남까지의 초. 실행이 끝나기 전에 돌아온 것만
  D: `
MATCH (run:Run {activity: $activity})
WHERE run.start <= $t AND (run.end IS NULL OR run.end > $t - $windowMs)
WITH run, CASE WHEN run.end <= $t THEN run.end END AS endMs
MATCH (l:Record)
WHERE l.t >= run.start AND l.t >= $t - $windowMs AND l.t <= coalesce(endMs, $t)
  AND l.kind = 'signal' AND l.name = 'left seat'
CALL (l) {
  // 자리 떠남 뒤 처음 앉음·사람 나타남. (시각, 줄 번호) 색인 순서로 읽다가 첫 것에서 멈춘다
  // (지정하지 않으면 (신호 이름, 시각) 색인으로 $t까지 모두 읽은 뒤 줄 세웠다)
  MATCH (b:Record)
  USING INDEX b:Record(t, line)
  WHERE b.t >= l.t AND b.t <= $t AND b.line > l.line
    AND b.kind = 'signal' AND b.name IN ['sat down', 'person appeared']
  RETURN b.t AS backMs
  ORDER BY b.t, b.line
  LIMIT 1
}
WITH (backMs - l.t) / 1000.0 AS sec, backMs, endMs
WHERE endMs IS NULL OR backMs < endMs
RETURN count(sec) AS n, avg(sec) AS mean_sec, percentileCont(sec, 0.5) AS median_sec`,

  // E: 지난 30일의 사람 마무리 신호(로봇 행동 목록 점 Action의 finishSignal) 중, 그 활동 실행 안(시작 ≤ 신호 < 끝)에 나왔고
  //    실행 시작부터 그 신호까지 같은 행동·같은 물건의 로봇 행동 점이 없는 것.
  //    로봇 행동마다 지난 30일과 겹치는 실행을 먼저 모으고, 마무리 신호 기록은 (신호 이름, 시각) 색인으로 그 이름만 찾는다
  E: `
MATCH (a:Action)
CALL (a) {
  MATCH (run:Run {activity: a.activity})
  WHERE run.start <= $t AND (run.end IS NULL OR run.end > $t - $windowMs)
  RETURN collect(run) AS runs
}
MATCH (s:Record)
WHERE s.name = a.finishSignal AND s.t >= $t - $windowMs AND s.t <= $t AND s.kind = 'signal'
UNWIND runs AS run
WITH a, s, run
WHERE run.start <= s.t AND (run.end IS NULL OR s.t < run.end)
  AND NOT EXISTS {
    MATCH (b:Robot)
    WHERE b.t >= run.start AND b.t <= s.t
      AND b.action = a.name AND coalesce(b.object, '') = coalesce(s.object, '')
  }
RETURN s.t AS t, a.activity AS activity, a.name AS action, s.object AS object`,

  // F: 밤 시각이 지난 30일 안인 판본마다, 출발 ≠ 도착인 화살표별 울림 수와 헛울림 수(울림 뒤 처음 나온 활동 기록의 상태 ≠ 도착)
  F: `
MATCH (v:Version)-[:HAS]->(a:Arrow)<-[:FIRED]-(f:Fire)
WHERE v.t >= $t - $windowMs AND v.t <= $t AND a.from <> a.to AND f.t <= $t
WITH v, a, f, COLLECT {
  MATCH (n:Record)
  WHERE n.t >= f.t AND n.t <= $t AND n.line > f.line AND n.kind = 'activity'
  RETURN n.activity + CASE n.edge WHEN 'start' THEN ' ongoing' ELSE ' done' END
  ORDER BY n.t, n.line
  LIMIT 1
} AS next
RETURN v.version AS version, a.key AS arrow, count(f) AS fires,
  sum(CASE WHEN size(next) > 0 AND next[0] <> a.to THEN 1 ELSE 0 END) AS false_fires`,

  // G: 오늘 판본(시각 $t 이하의 마지막 판본)에 없는 도움 화살표를, 다음 밤(NEXT_NIGHT) 선을 거슬러 가며 뺀 판본을 찾고 그 근거 기록까지
  G: `
MATCH (today:Version)
WHERE today.t <= $t
WITH today ORDER BY today.t DESC, today.line DESC LIMIT 1
WITH today, $activity + ' ongoing|Timeout|' + $activity + ' done|' + $action AS key
WHERE NOT EXISTS { MATCH (today)-[:HAS]->(:Arrow {key: key}) }
MATCH path = (v:Version)-[:NEXT_NIGHT*0..]->(today)
WHERE EXISTS { MATCH (v)-[:DROPPED]->(:Drop {key: key}) }
WITH v, key, length(path) AS hops
ORDER BY hops
LIMIT 1
MATCH (v)-[:DROPPED]->(d:Drop {key: key})
OPTIONAL MATCH (d)-[:EVIDENCE]->(r:Record)
RETURN v.version AS drop_version, hops, r.line AS evidence`,

  // H: 물건이 마지막으로 보인 지 $unseenMin분이 넘었으면, 지난 30일 같은 칸에 같이 놓여 있던 시간이 가장 긴 물건 3개와 그 물건의 지금 칸
  H: `
// 마지막으로 보인 지 $unseenMin분이 넘었다 = 그 전에 보인 적이 있고, 최근 $unseenMin분(양 끝 포함) 안에는 보인 적이 없다.
// 최근 몇 분은 기록 시각 색인으로 보고, 그 전에 보인 적은 첫 것만 찾는다(그 물건의 장면 선을 모두 읽지 않게)
MATCH (o:Object {id: $object})
WHERE EXISTS { MATCH (o)<-[s:ABOUT]-(:Record {kind: 'scene'}) WHERE s.from < $t - $unseenMin * 60000 }
  AND NOT EXISTS {
    MATCH (r:Record)-[:ABOUT]->(o)
    USING INDEX r:Record(t)
    WHERE r.t >= $t - $unseenMin * 60000 AND r.t <= $t AND r.kind = 'scene'
  }
// $object의 놓임 선을 지난 30일로 자른 것을 칸마다 모은다(칸마다 다른 물건의 놓임 선을 한 번만 펼친다)
MATCH (o)-[mine:PLACED]->(c)
WHERE mine.from <= $t AND (mine.to IS NULL OR mine.to > $t - $windowMs)
WITH o, c, collect([
  CASE WHEN mine.from > $t - $windowMs THEN mine.from ELSE $t - $windowMs END,
  CASE WHEN mine.to IS NULL OR mine.to > $t THEN $t ELSE mine.to END]) AS mines
// 같은 칸에 들어온 다른 물건의 놓임 선과 겹친 밀리초(지난 30일과 겹칠 수 없는 선은 먼저 거른다)
MATCH (other)-[p:PLACED]->(c)
WHERE other <> o AND p.from < $t AND (p.to IS NULL OR p.to > $t - $windowMs)
UNWIND mines AS m
WITH other,
  CASE WHEN p.to IS NULL OR p.to > m[1] THEN m[1] ELSE p.to END
    - CASE WHEN p.from > m[0] THEN p.from ELSE m[0] END AS ms
WHERE ms > 0
WITH other, sum(ms) AS total
ORDER BY total DESC, other.id
LIMIT 3
RETURN other.id AS object, total / 1000.0 AS overlap_sec,
  COLLECT {
    MATCH (other)-[q:PLACED]->(x)
    WHERE q.from <= $t
    RETURN x.id ORDER BY q.from DESC, q.line DESC LIMIT 1
  }[0] AS container`,
};
