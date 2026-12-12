// 판정 AI 신호만 모드(12-08 결정: 정오 설계대로 판정 AI는 상태를 답하지 않고 지금 상태도 보지 않음).
// 앱 영어판 지시문에서 상태를 고르는 부분과 [Current state] 입력을 빼고, 답은 트리거·증거·볼 것만 받는다.
// 나머지 문장(트리거 목록·근거 규칙·기억은 참고)은 한 글자도 안 바꾼다. 바꿀 자리를 못 찾으면 멈춘다.
// many(12-08 준비 작업 8번): 한 번에 변화 하나만 고르면 같은 순간의 둘째 변화(98초 소파에서 일어나며 TV 그만 봄)를 놓친다 →
// 새 변화마다 신호 하나씩 시각 차례로 모두 적은 목록을 받는다. 시험용 앱 사본(judge-app.patch의 pick.ts)이 목록을 하나씩 검사한다.
// line(12-08 준비 작업 9번, many와 함께): 근거를 JSON(관계·속성 꼴) 대신 «(new)» 줄을 그대로 베껴 적게 한다 — JSON 근거는 칸 비움·꼴 틀림(subject 대신 class)이
// 판단 151번에 8~16번 나옴. 말 Trigger도 새로 들어온 «사람이 말함» 줄을 베껴야 받는다(말 없이 고른 other request가 4번 나옴).

const LOOK_LINES = (what: string) => [
  "# Looking at the photo",
  "- The photo AI that writes the observation sometimes makes mistakes, and some things cannot be written in its words.",
  "  If a line looks wrong (a relation that ends and starts again within a few seconds, an object that vanishes and comes back,",
  "  an object whose kind changes, lines that contradict each other), or you need something the lines cannot show to pick",
  `  ${what}, write "look": one short question about the latest photo. Otherwise "look": null.`,
  `- Looking at the photo is slow. Ask only when the answer could change ${what} you pick.`,
  "",
];
const LOOK = [...LOOK_LINES("the trigger"),
  "# Answer",
  "- Answer with one JSON object only (no explanation, no markdown):",
  '{"trigger": "<trigger or none>", "evidence": <evidence or null>, "look": "<question or null>"}',
].join("\n");
const LOOK_MANY = [...LOOK_LINES("the triggers"),
  "# Answer",
  "- triggers: one item for each \"(new)\" change that matches a trigger, in time order; [] if nothing matches.",
  "- Answer with one JSON object only (no explanation, no markdown):",
  '{"triggers": [{"trigger": "<trigger>", "evidence": <evidence or null>}], "look": "<question or null>"}',
].join("\n");
const LOOK_LINE = [...LOOK_LINES("the triggers"),
  "# Answer",
  "- triggers: one item for each \"(new)\" change that matches a trigger, in time order; [] if nothing matches.",
  "- Answer with one JSON object only (no explanation, no markdown):",
  '{"triggers": [{"trigger": "<trigger>", "line": "<the (new) line, copied>"}], "look": "<question or null>"}',
].join("\n");
const EVIDENCE_LINE = [
  "# Task 2: write the evidence",
  "- For each trigger, copy the \"(new)\" line you picked it from into \"line\", exactly as it is written. For a change written on two lines (person appeared), copy either line.",
  "- For a trigger from spoken words, copy the \"(new)\" line with the words the person said. With no such line, do not pick a trigger from spoken words.",
  "- The robot's code checks the line against the trigger. A trigger whose line is not a \"(new)\" line or does not show that trigger's change is dropped.",
  "",
].join("\n");
const PICK_ONE = /^- If several "\(new\)" lines match triggers, pick one\..*$/m;
const PICK_ALL = "- Pick every \"(new)\" change that matches a trigger: one trigger for each change, in time order. Several can come at once, " +
  "e.g. the person stands up from the sofa and stops looking at the TV, or lets go of a cup that is now in the sink (put down cup and put cup in sink). " +
  "If nothing matches, the list is empty.";

function swap(s: string, from: string, to: string): string {
  if (!s.includes(from)) throw new Error(`지시문에 «${from.slice(0, 60)}»이 없다`);
  return s.replace(from, to);
}

export function signalOnly(system: string, user: string, o: { many?: boolean; line?: boolean } = {}): { system: string; user: string } {
  const many = o.many ?? false;
  if (o.line && !many) throw new Error("근거 줄(line)은 여러 신호(many)와 함께만 쓴다");
  let s = swap(system, "pick the person's current state for each activity and the one change (trigger) that just happened.",
    many ? "pick the changes (triggers) that just happened." : "pick the one change (trigger) that just happened.");
  s = swap(s, "decides that from the state and trigger you pick.", many ? "decides that from the triggers you pick." : "decides that from the trigger you pick.");
  const input = s.match(/^- \[Current state\]:.*\n/m);
  if (!input) throw new Error("지시문에 [Current state] 입력 설명이 없다");
  s = s.replace(input[0], "");
  const t1 = s.indexOf("# Task 1: pick the current state"), t2 = s.indexOf("# Task 2: pick the trigger");
  if (t1 < 0 || t2 < t1) throw new Error("지시문에 할 일 1(상태)·2(트리거) 절이 없다");
  s = s.slice(0, t1) + s.slice(t2);
  s = swap(s, "# Task 2: pick the trigger", many ? "# Task 1: pick the triggers" : "# Task 1: pick the trigger");
  s = swap(s, "# Task 3: write the evidence", "# Task 2: write the evidence");
  if (many) {
    s = swap(s, '- One trigger from this list, or "none". The text in brackets is how to recognise it in the observation.',
      "- Triggers only from this list. The text in brackets is how to recognise each in the observation.");
    if (!PICK_ONE.test(s)) throw new Error("지시문에 «If several (new) lines match triggers, pick one» 줄이 없다");
    s = s.replace(PICK_ONE, PICK_ALL);
    s = swap(s, "- For a camera trigger, write the change you picked it from", "- For each camera trigger, write the change you picked it from");
    s = swap(s, "- For none or a trigger from spoken words, the evidence is null.", "- For a trigger from spoken words, the evidence is null.");
  }
  if (o.line) {
    const e1 = s.indexOf("# Task 2: write the evidence"), e2 = s.indexOf("\n# ", e1 + 1);
    if (e1 < 0 || e2 < 0) throw new Error("지시문에 근거 절(# Task 2: write the evidence)이 없다");
    s = s.slice(0, e1) + EVIDENCE_LINE + s.slice(e2);
  }
  const at = s.indexOf("# Answer");
  if (at < 0) throw new Error("지시문에 # Answer 절이 없다");
  s = s.slice(0, at) + (o.line ? LOOK_LINE : many ? LOOK_MANY : LOOK);
  const lines = user.split("\n");
  if (!lines[0].startsWith("[Current state]")) throw new Error("보내는 글 첫 줄이 [Current state]가 아니다");
  return { system: s, user: lines.slice(1).join("\n") };
}
