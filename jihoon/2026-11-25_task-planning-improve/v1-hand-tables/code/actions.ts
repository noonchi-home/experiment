// 기본 동작 12개의 전제→결과 표(PDDL식 행동 정의, EAI 모듈 ④ 상태 변화 표현).
// 어느 물건·어느 일에도 같은 표를 쓴다. 인자는 물건 이름이 아니라 종류 속성(kinds.ts)으로만 제한한다.
// ko는 눈치서버 단계 동작 어휘(src/act/labels.ts STEP_ACTS)와 맞춘 이름이다.
import { fact, find, lit, type Literal, type State } from "./facts.ts";
import type { Prop } from "./kinds.ts";
import type { World } from "./home.ts";

export interface ActionDef {
  name: string;
  ko: string;
  params: { name: string; needs: Prop[] }[];
  /** 전제(모두 참이어야 한다). */
  pre: (a: string[], s: State, w: World) => Literal[];
  /** 결과: 더할 사실, 뺄 사실. */
  eff: (a: string[], s: State, w: World) => { add: string[]; del: string[] };
  /** 계획 모델에 보여 줄 한 줄 설명. */
  doc: string;
}

const openable = (w: World, id: string) => w.entities.get(id)?.props.includes("openable") ?? false;
/** 물건이 놓인 면(없으면 null). */
const surfaceOf = (s: State, o: string) => find(s, "on", 1, o)[0]?.[2] ?? null;
const userSeat = (s: State) => find(s, "user_at", 0, "user_at")[0]?.[1] ?? "?";

export const ACTIONS: ActionDef[] = [
  {
    name: "go", ko: "가기", params: [{ name: "x", needs: ["place"] }],
    pre: () => [],
    eff: ([x], s) => ({ add: [fact("near", x!)], del: find(s, "near", 0, "near").map((p) => p.join(" ")).filter((f) => f !== fact("near", x!)) }),
    doc: "go(x): x 앞으로 간다. 결과: near x",
  },
  {
    name: "open", ko: "열기", params: [{ name: "c", needs: ["openable"] }],
    pre: ([c]) => [lit(fact("near", c!)), lit(fact("closed", c!))],
    eff: ([c]) => ({ add: [], del: [fact("closed", c!)] }),
    doc: "open(c): 전제 near c, closed c. 결과: not closed c",
  },
  {
    name: "close", ko: "닫기", params: [{ name: "c", needs: ["openable"] }],
    pre: ([c]) => [lit(fact("near", c!)), lit(fact("closed", c!), true)],
    eff: ([c]) => ({ add: [fact("closed", c!)], del: [] }),
    doc: "close(c): 전제 near c, not closed c. 결과: closed c",
  },
  {
    name: "pick", ko: "들기", params: [{ name: "o", needs: ["graspable"] }, { name: "s", needs: ["surface"] }],
    pre: ([o, sf]) => [lit(fact("near", sf!)), lit(fact("on", o!, sf!)), lit("handempty")],
    eff: ([o, sf]) => ({ add: [fact("holding", o!)], del: [fact("on", o!, sf!), "handempty"] }),
    doc: "pick(o, s): 면 s 위의 o를 든다. 전제 near s, on o s, handempty. 결과: holding o",
  },
  {
    name: "take_out", ko: "꺼내기", params: [{ name: "o", needs: ["graspable"] }, { name: "c", needs: ["container"] }],
    pre: ([o, c], _s, w) => [lit(fact("near", c!)), ...(openable(w, c!) ? [lit(fact("closed", c!), true)] : []), lit(fact("inside", o!, c!)), lit("handempty")],
    eff: ([o, c]) => ({ add: [fact("holding", o!)], del: [fact("inside", o!, c!), "handempty"] }),
    doc: "take_out(o, c): 그릇 c 안의 o를 꺼낸다. 전제 near c, (문이 있으면) not closed c, inside o c, handempty. 결과: holding o",
  },
  {
    name: "place", ko: "놓기", params: [{ name: "o", needs: ["graspable"] }, { name: "s", needs: ["surface"] }],
    pre: ([o, sf]) => [lit(fact("near", sf!)), lit(fact("holding", o!))],
    eff: ([o, sf]) => ({ add: [fact("on", o!, sf!), "handempty"], del: [fact("holding", o!)] }),
    doc: "place(o, s): 든 o를 면 s 위에 놓는다. 전제 near s, holding o. 결과: on o s, handempty",
  },
  {
    name: "put_in", ko: "넣기", params: [{ name: "o", needs: ["graspable"] }, { name: "c", needs: ["container"] }],
    pre: ([o, c], _s, w) => [lit(fact("near", c!)), ...(openable(w, c!) ? [lit(fact("closed", c!), true)] : []), lit(fact("holding", o!))],
    eff: ([o, c]) => ({ add: [fact("inside", o!, c!), "handempty"], del: [fact("holding", o!)] }),
    doc: "put_in(o, c): 든 o를 그릇 c 안에 넣는다. 전제 near c, (문이 있으면) not closed c, holding o. 결과: inside o c, handempty",
  },
  {
    name: "pour", ko: "따르기", params: [{ name: "src", needs: ["pourable"] }, { name: "dst", needs: ["fillable"] }],
    pre: ([src, dst], s) => {
      const sf = surfaceOf(s, dst!);
      return [lit(fact("holding", src!)), sf ? lit(fact("near", sf)) : lit(fact("on", dst!, "(면)")), lit(fact("filled", dst!, src!), true)];
    },
    eff: ([src, dst]) => ({ add: [fact("filled", dst!, src!)], del: [] }),
    doc: "pour(src, dst): 든 src를 면 위에 놓인 컵 dst에 따른다. 전제 holding src, near (dst가 놓인 면), not filled dst src. 결과: filled dst src",
  },
  {
    name: "switch_on", ko: "켜기", params: [{ name: "d", needs: ["device"] }],
    pre: ([d]) => [lit(fact("power_on", d!), true)],
    eff: ([d]) => ({ add: [fact("power_on", d!)], del: [] }),
    doc: "switch_on(d): 가전 연결로 d를 켠다(가까이 갈 필요 없음). 전제 not power_on d. 결과: power_on d",
  },
  {
    name: "switch_off", ko: "끄기", params: [{ name: "d", needs: ["device"] }],
    pre: ([d]) => [lit(fact("power_on", d!))],
    eff: ([d]) => ({ add: [], del: [fact("power_on", d!)] }),
    doc: "switch_off(d): 가전 연결로 d를 끈다. 전제 power_on d. 결과: not power_on d",
  },
  {
    name: "hand_over", ko: "건네기", params: [{ name: "o", needs: ["graspable"] }],
    pre: ([o], s) => [lit(fact("holding", o!)), lit(fact("near", userSeat(s)))],
    eff: ([o]) => ({ add: [fact("has_user", o!), "handempty"], del: [fact("holding", o!)] }),
    doc: "hand_over(o): 든 o를 사용자에게 건넨다. 전제 holding o, near (user_at 자리). 결과: has_user o, handempty",
  },
  {
    name: "look", ko: "보기", params: [{ name: "x", needs: ["place"] }],
    pre: ([x], _s, w) => [lit(fact("near", x!)), ...(openable(w, x!) ? [lit(fact("closed", x!), true)] : [])],
    // 결과: x 위·안에 대한 모르는 사실이 확인된다(simulate.ts가 처리).
    eff: () => ({ add: [], del: [] }),
    doc: "look(x): 카메라로 x 위(문이 있으면 열고 안)를 본다. 전제 near x, (문이 있으면) not closed x. 결과: x 위·안 물건에 대한 모르는 사실이 확인됨",
  },
];

export const ACTION = new Map(ACTIONS.map((a) => [a.name, a]));
