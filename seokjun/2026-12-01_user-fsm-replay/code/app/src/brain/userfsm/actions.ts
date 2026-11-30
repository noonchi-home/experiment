// 사용자 FSM(새 방식)만 쓰는 로봇 행동. 정오 쪽 목록(src/act/tasks.ts)에는 넣지 않는다.
import type { TaskSpec } from "../../act/tasks.js";

export const USER_FSM_TASKS: Record<string, TaskSpec> = {
  "TV 켜기": {
    completion: "device", name: "TV 켜기", description: "TV 전원을 켠다.",
    allow: { kinds: ["device", "say"], need: ["device"], devices: { kinds: ["tv"], tools: ["turn_on"] } },
  },
  "TV 끄기": {
    completion: "device", name: "TV 끄기", description: "TV 전원을 끈다.",
    allow: { kinds: ["device", "say"], need: ["device"], devices: { kinds: ["tv"], tools: ["turn_off"] } },
  },
};
