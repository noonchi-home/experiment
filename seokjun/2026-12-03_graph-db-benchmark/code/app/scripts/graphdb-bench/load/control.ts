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

export interface ControlDeps { sleep: (ms: number) => Promise<void>; now: () => number }

const stdoutOf = (r: unknown): string => {
  const o = r as { stdout?: unknown } | string | null | undefined;
  return typeof o === "string" ? o : String(o?.stdout ?? "");
};

export function loadControl(
  container: string, out: string, exec: Exec = (cmd, args) => run(cmd, args),
  deps: ControlDeps = { sleep: (ms) => new Promise((r) => setTimeout(r, ms)), now: () => Date.now() },
): { start(): Promise<void>; stop(): Promise<void> } {
  let since = "0";
  const logs = async (): Promise<string> => stdoutOf(await exec("docker", ["logs", "--since", since, container]));
  return {
    async start() {
      // docker logs --since는 유닉스 시각(초)을 받는다. 켜기 직전에 적어 둔다
      const t0 = deps.now();
      since = String(t0 / 1000);
      await exec("docker", ["start", container]);
      while (!(await logs()).includes('"ready":true')) {
        if (deps.now() - t0 > READY_TIMEOUT_MS) throw new Error(`부하 컨테이너 ${container}가 120초 안에 준비되지 않았다`);
        await deps.sleep(POLL_MS);
      }
    },
    async stop() {
      try {
        writeFileSync(join(out, "load.jsonl"), await logs());
      } finally {
        // 로그를 못 읽어도 컨테이너는 끈다
        await exec("docker", ["stop", "-t", "10", container]);
      }
    },
  };
}
