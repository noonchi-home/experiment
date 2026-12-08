// 판정 AI 신호만 모드(12-08 결정: 정오 설계대로 판정 AI는 상태를 답하지 않고 지금 상태도 보지 않음).
// 앱 영어판 지시문에서 상태를 고르는 부분과 [Current state] 입력을 빼고, 답은 트리거·증거·볼 것만 받는다.
// 나머지 문장(트리거 목록·근거 규칙·기억은 참고)은 한 글자도 안 바꾼다. 바꿀 자리를 못 찾으면 멈춘다.

const LOOK = [
  "# Looking at the photo",
  "- The photo AI that writes the observation sometimes makes mistakes, and some things cannot be written in its words.",
  "  If a line looks wrong (a relation that ends and starts again within a few seconds, an object that vanishes and comes back,",
  "  an object whose kind changes, lines that contradict each other), or you need something the lines cannot show to pick",
  '  the trigger, write "look": one short question about the latest photo. Otherwise "look": null.',
  "- Looking at the photo is slow. Ask only when the answer could change the trigger you pick.",
  "",
  "# Answer",
  "- Answer with one JSON object only (no explanation, no markdown):",
  '{"trigger": "<trigger or none>", "evidence": <evidence or null>, "look": "<question or null>"}',
].join("\n");

function swap(s: string, from: string, to: string): string {
  if (!s.includes(from)) throw new Error(`지시문에 «${from.slice(0, 60)}»이 없다`);
  return s.replace(from, to);
}

export function signalOnly(system: string, user: string): { system: string; user: string } {
  let s = swap(system, "pick the person's current state for each activity and the one change (trigger) that just happened.",
    "pick the one change (trigger) that just happened.");
  s = swap(s, "decides that from the state and trigger you pick.", "decides that from the trigger you pick.");
  const input = s.match(/^- \[Current state\]:.*\n/m);
  if (!input) throw new Error("지시문에 [Current state] 입력 설명이 없다");
  s = s.replace(input[0], "");
  const t1 = s.indexOf("# Task 1: pick the current state"), t2 = s.indexOf("# Task 2: pick the trigger");
  if (t1 < 0 || t2 < t1) throw new Error("지시문에 할 일 1(상태)·2(트리거) 절이 없다");
  s = s.slice(0, t1) + s.slice(t2);
  s = swap(s, "# Task 2: pick the trigger", "# Task 1: pick the trigger");
  s = swap(s, "# Task 3: write the evidence", "# Task 2: write the evidence");
  const at = s.indexOf("# Answer");
  if (at < 0) throw new Error("지시문에 # Answer 절이 없다");
  s = s.slice(0, at) + LOOK;
  const lines = user.split("\n");
  if (!lines[0].startsWith("[Current state]")) throw new Error("보내는 글 첫 줄이 [Current state]가 아니다");
  return { system: s, user: lines.slice(1).join("\n") };
}
