/**
 * 시간 제한이 있는 SQLite 질문: 따로 띄운 node 프로세스에서 읽기 전용으로 돌리고, 시간이 지나면 그 프로세스를 끝낸다.
 * worker_threads로는 멈출 수 없어서 프로세스를 쓴다. Node 22의 node:sqlite는 질문이 SQLite 안에서 도는 동안
 * worker.terminate()가 듣지 않고, 멈추지 않은 worker 때문에 프로세스도 끝나지 않는다
 * (직접 확인: 끝없는 WITH RECURSIVE를 500밀리초에 terminate해도 20초 동안 안 끝남).
 * 측정용 질문(timeoutMs = Infinity)은 이 길을 타지 않고 같은 스레드에서 돈다.
 */
import { spawn } from "node:child_process";
import type { Row } from "../questions";

/** 따로 띄운 프로세스가 돌리는 코드: 표준 입력으로 {file, text, params}를 받아 행을 JSON으로 낸다 */
const CHILD = `
const { DatabaseSync } = require("node:sqlite");
let input = "";
process.stdin.setEncoding("utf8").on("data", (d) => { input += d; }).on("end", () => {
  const { file, text, params } = JSON.parse(input);
  try {
    const db = new DatabaseSync(file, { readOnly: true });
    process.stdout.write(JSON.stringify(db.prepare(text).all(params)));
  } catch (e) {
    process.stderr.write(String((e && e.message) || e));
    process.exitCode = 1;
  }
});`;

/** 시간이 지나 멈춘 질문의 오류 */
export class QueryTimeout extends Error {
  override name = "QueryTimeout";
  constructor(ms: number) { super(`timeout: ${ms}밀리초 안에 끝나지 않아 멈췄다`); }
}

/** 따로 띄운 프로세스가 낼 수 있는 출력 글자 수 상한(전부 쏟아 내는 질문이 메모리를 다 쓰지 않게) */
export const MAX_OUT_CHARS = 50_000_000;

export function runWithTimeout(file: string, text: string, params: Record<string, unknown>, timeoutMs: number, maxOutChars = MAX_OUT_CHARS): Promise<Row[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["--no-warnings", "-e", CHILD], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "", timedOut = false, tooBig = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    child.stdout.setEncoding("utf8").on("data", (d: string) => {
      if (tooBig) return;
      out += d;
      if (out.length > maxOutChars) { tooBig = true; out = ""; child.kill(); }
    });
    child.stderr.setEncoding("utf8").on("data", (d: string) => { if (err.length < 10_000) err += d; });
    child.on("error", (e) => { clearTimeout(timer); reject(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (timedOut) return reject(new QueryTimeout(timeoutMs));
      if (tooBig) return reject(new Error(`질문 결과가 ${maxOutChars.toLocaleString("en-US")}글자를 넘어 멈췄다`));
      if (code !== 0) return reject(new Error(err || `질문 프로세스가 ${code}로 끝났다`));
      try { resolve(JSON.parse(out) as Row[]); } catch (e) { reject(new Error(`질문 결과를 읽지 못했다: ${String((e as Error).message ?? e)}`)); }
    });
    child.stdin.end(JSON.stringify({ file, text, params }));
  });
}
