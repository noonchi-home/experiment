// 공통: 경로, 사진 목록, 6방식, GPU 서버(vLLM, OpenAI 호환) 호출.
// 키는 환경 변수 LLM_API_KEY(찍지 않는다). 주소는 LLM_BASE_URL(팀 GPU 서버, 예: http://<서버 주소>:8000/v1). 둘 다 저장소에 적지 않는다.
// PR #6(OpenRouter) 코드는 code/pr6/에 그대로 둔다.
import { appendFileSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** PR #7까지 들어간 noonchi 작업 트리(feat/keyword-scene-graph, 081bdd55). 읽기·import만 한다. */
export const NOONCHI = process.env.NOONCHI_DIR ?? resolve(process.env.HOME ?? "", "Desktop/소웨공/오케스트레이션/noonchi-kw");
export const OUT = resolve(ROOT, process.env.OUT_DIR ?? "out");
export const STEP_S = 1.5;
export const WINDOW = 6;

/** 서버 모델 이름(swap.sh --served-model-name). 27B는 FP8(L40S 48GB에 bf16이 안 들어감), 9B는 bf16. */
export const MODELS = { big: "q27", small: "q9" } as const;
export const MODEL_INFO = {
  q27: "Qwen/Qwen3.5-27B-FP8", q9: "Qwen/Qwen3.5-9B", server: "vLLM v0.17.0 (vllm/vllm-openai:v0.17.0), NVIDIA L40S 48GB, g6e.2xlarge 서울",
} as const;
/** 6방식. free = 줄글(뒤에 9B 해석), onto = 서버 키워드 온톨로지 그대로, slim = 얇은 온톨로지(code/slim.mts). */
export const ARMS = {
  F27: { model: MODELS.big, mode: "free" },
  F9: { model: MODELS.small, mode: "free" },
  O27: { model: MODELS.big, mode: "onto" },
  O9: { model: MODELS.small, mode: "onto" },
  S27: { model: MODELS.big, mode: "slim" },
  S9: { model: MODELS.small, mode: "slim" },
} as const;
export type Arm = keyof typeof ARMS;
export type Mode = (typeof ARMS)[Arm]["mode"];
export const ARM_ORDER: Arm[] = ["F27", "F9", "O27", "O9", "S27", "S9"];

/** 출력 상한(토큰). 1,500을 넘으면 어차피 폭주로 표시한다. 상한이 없으면 27B 폭주 한 번이 ~15분이라 시간 제한에 잘려 답이 버려진다. */
export const MAX_TOKENS = Number(process.env.MAX_TOKENS ?? 4096);
/** 호출 시간 제한(ms). 이 안에서 버려지는 답이 없게 넉넉히. */
export const TIMEOUT_MS = Number(process.env.TIMEOUT_MS ?? 600_000);
/** 폭주 기준: 출력 토큰이 이보다 많거나 finish_reason이 length. */
export const RUNAWAY_TOKENS = 1500;

export interface Frame { i: number; t: number; file: string; jpeg: Buffer }
export function frames(): Frame[] {
  const dir = join(ROOT, "data", "frames");
  return readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort().map((f, i) => ({ i, t: i * STEP_S, file: f, jpeg: readFileSync(join(dir, f)) }));
}
export const DETS = JSON.parse(readFileSync(join(ROOT, "data", "detections.json"), "utf8")) as Record<string, { id: string; class: string; box: number[] }[]>;

export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail?: string } };
export interface Usage { prompt: number; completion: number }
export interface Call { text: string; ms: number; usage: Usage; model: string; finish: string | null }

const BASE_URL = (process.env.LLM_BASE_URL ?? "").replace(/\/$/, "");

/** vLLM 호출. 생각 끔(chat_template_kwargs), 온도는 줄 때만(안 주면 모델 기본 설정). 429·5xx·연결 오류는 한 번 다시, 시간 초과는 다시 하지 않는다(오류로 남김). */
export async function chat(o: {
  model: string; content: Part[] | string; system?: string; schema?: { name: string; schema: Record<string, unknown> }; temperature?: number; maxTokens?: number;
}): Promise<Call> {
  const key = process.env.LLM_API_KEY;
  if (!key) throw new Error("LLM_API_KEY 없음");
  if (!BASE_URL) throw new Error("LLM_BASE_URL 없음");
  const body: Record<string, unknown> = {
    model: o.model,
    messages: [...(o.system ? [{ role: "system", content: o.system }] : []), { role: "user", content: o.content }],
    chat_template_kwargs: { enable_thinking: false },
    max_tokens: o.maxTokens ?? MAX_TOKENS,
    ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
    ...(o.schema ? { response_format: { type: "json_schema", json_schema: { name: o.schema.name, strict: true, schema: o.schema.schema } } } : {}),
  };
  for (let attempt = 1; ; attempt++) {
    const t0 = Date.now();
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
    try {
      const r = await fetch(`${BASE_URL}/chat/completions`, {
        method: "POST", signal: ac.signal,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const ms = Date.now() - t0;
      const j = (await r.json().catch(() => null)) as any;
      if (!r.ok || !j?.choices?.[0]) {
        const msg = `HTTP ${r.status} ${JSON.stringify(j?.error ?? j?.message ?? j)?.slice(0, 300)}`;
        if (attempt < 2 && (r.status === 429 || r.status >= 500)) { await new Promise((s) => setTimeout(s, 5000)); continue; }
        throw new Error(msg);
      }
      const u = j.usage ?? {};
      return { text: j.choices[0].message?.content ?? "", ms, model: j.model ?? o.model, finish: j.choices[0].finish_reason ?? null, usage: { prompt: u.prompt_tokens ?? 0, completion: u.completion_tokens ?? 0 } };
    } catch (e) {
      const err = e as Error;
      if (err.name === "AbortError") throw new Error(`timeout ${TIMEOUT_MS}ms`);
      if (attempt < 2 && /fetch failed|ECONNRESET|ETIMEDOUT|socket/i.test(err.message + String((err as any).cause ?? ""))) { await new Promise((s) => setTimeout(s, 5000)); continue; }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
}

/** 동시 n개로 돌린다. */
export async function pool<T, R>(items: readonly T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const k = next++; out[k] = await f(items[k]!); }
  }));
  return out;
}

/** 명령줄 값. */
export const arg = (k: string) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : undefined; };
export const list = (k: string, d: string) => (arg(k) ?? d).split(",").filter(Boolean);

/** 단계 기록(비용 = 단계 벽시계 시간 × 시간당 요금): out/meta.jsonl에 한 줄. */
export function meta(row: Record<string, unknown>): void {
  appendFileSync(join(OUT, "meta.jsonl"), JSON.stringify({ at: new Date().toISOString(), ...row }) + "\n");
}
