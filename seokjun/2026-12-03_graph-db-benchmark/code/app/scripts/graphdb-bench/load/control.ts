/**
 * 부하 컨테이너 켜고 끄기: 시간 재기 직전에 켜고(첫 장이 끝날 때까지 기다린다) 재기가 끝나면 로그를 저장하고 끈다.
 * exec은 시험에서 가짜로 바꿀 수 있다(Docker 없이 시험).
 */
import { execFile } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Exec } from "../stores/neo4j";

const run = promisify(execFile);
const READY_TIMEOUT_MS = 120_000;
const POLL_MS = 1000;
/** 준비된 뒤 이만큼 더 기다렸다가 재기를 시작한다(모델 불러오기·첫 장의 들쭉날쭉이 가라앉게) */
const SETTLE_MS = 60_000;

export interface ControlDeps { sleep: (ms: number) => Promise<void>; now: () => number }

const stdoutOf = (r: unknown): string => {
  const o = r as { stdout?: unknown } | string | null | undefined;
  return typeof o === "string" ? o : String(o?.stdout ?? "");
};

export function loadControl(
  container: string, out: string, exec: Exec = (cmd, args) => run(cmd, args),
  deps: ControlDeps = { sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: () => Date.now() },
): { start(): Promise<void>; stop(): Promise<void>; loadStartMs(): number | null } {
  let since = "0";
  let startMs: number | null = null;
  const logs = async (): Promise<string> => stdoutOf(await exec("docker", ["logs", "--since", since, container]));
  return {
    async start() {
      // docker logs --since는 유닉스 시각(초)을 받는다. 켜기 직전에 적어 둔다
      const t0 = deps.now();
      since = String(t0 / 1000);
      await exec("docker", ["start", container]);
      let text = await logs();
      while (!text.includes('"ready":true')) {
        if (deps.now() - t0 > READY_TIMEOUT_MS) throw new Error(`부하 컨테이너 ${container}가 120초 안에 준비되지 않았다`);
        await deps.sleep(POLL_MS);
        text = await logs();
      }
      // 부하 줄의 t(초)는 컨테이너 안 루프가 시작한 시각부터 센다: 준비 줄에 적힌 그 시각을 쓴다(없으면 켠 시각)
      const m = /"ready":true,"startMs":(\d+)/.exec(text);
      startMs = m ? Number(m[1]) : t0;
      await deps.sleep(SETTLE_MS);
    },
    loadStartMs: () => startMs,
    async stop() {
      // 재는 동안 부하 컨테이너가 죽었는지: 죽었으면 로그는 남기되 실행을 실패로 알린다(부하 없이 yolo로 적히지 않게)
      let died = false;
      try { died = stdoutOf(await exec("docker", ["inspect", "-f", "{{.State.Running}}", container])).trim() === "false"; } catch { /* 확인 못 하면 죽은 것으로 보지 않는다 */ }
      try {
        writeFileSync(join(out, "load.jsonl"), await logs());
      } finally {
        // 로그를 못 읽어도 컨테이너는 끈다
        await exec("docker", ["stop", "-t", "10", container]);
      }
      if (died) throw new Error(`부하 컨테이너 ${container}가 시간을 재는 도중에 멈췄다: 이 실행은 YOLO 부하 조건이 아니다`);
    },
  };
}
