// 공통: 경로, 사진 목록, OpenRouter 호출(키는 환경 변수 OPENROUTER_API_KEY, 찍지 않는다).
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** PR #7까지 들어간 noonchi 작업 트리(feat/keyword-scene-graph, 081bdd55). 읽기·import만 한다. */
if (!process.env.NOONCHI_DIR) throw new Error("NOONCHI_DIR가 필요하다: noonchi 저장소를 feat/keyword-scene-graph(081bdd55) 상태로 받아 둔 폴더");
export const NOONCHI = process.env.NOONCHI_DIR;
export const STEP_S = 1.5;
export const WINDOW = 6;

export const MODELS = { big: "qwen/qwen3.5-27b", small: "qwen/qwen3.5-9b", grader: "qwen/qwen3.7-flash" } as const;
/** 2×2: A 27B 줄글(기준), C 27B 온톨로지, D 9B 줄글, B 9B 온톨로지. */
export const ARMS = {
  A: { model: MODELS.big, mode: "free" },
  C: { model: MODELS.big, mode: "onto" },
  D: { model: MODELS.small, mode: "free" },
  B: { model: MODELS.small, mode: "onto" },
} as const;
export type Arm = keyof typeof ARMS;

export interface Frame { i: number; t: number; file: string; jpeg: Buffer }
export function frames(): Frame[] {
  const dir = join(ROOT, "data", "frames");
  return readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort().map((f, i) => ({ i, t: i * STEP_S, file: f, jpeg: readFileSync(join(dir, f)) }));
}

export type Part = { type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail?: string } };
export interface Call { text: string; ms: number; usage: { prompt: number; completion: number; reasoning: number; cost: number | null }; model: string }

export async function chat(o: {
  model: string; content: Part[] | string; system?: string; schema?: { name: string; schema: Record<string, unknown> }; json?: boolean; temperature?: number; timeoutMs?: number;
}): Promise<Call> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY 없음");
  const body: Record<string, unknown> = {
    model: o.model,
    messages: [...(o.system ? [{ role: "system", content: o.system }] : []), { role: "user", content: o.content }],
    reasoning: { enabled: false },
    usage: { include: true },
    ...(o.temperature !== undefined ? { temperature: o.temperature } : {}),
    ...(o.schema ? { response_format: { type: "json_schema", json_schema: { name: o.schema.name, strict: true, schema: o.schema.schema } } } : o.json ? { response_format: { type: "json_object" } } : {}),
  };
  for (let attempt = 1; ; attempt++) {
    const t0 = Date.now();
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), o.timeoutMs ?? 120_000);
    try {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", signal: ac.signal,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const ms = Date.now() - t0;
      const j = (await r.json().catch(() => null)) as any;
      if (!r.ok || !j?.choices?.[0]) {
        const msg = `HTTP ${r.status} ${JSON.stringify(j?.error ?? j)?.slice(0, 200)}`;
        if (attempt < 2 && (r.status === 429 || r.status >= 500 || !j?.choices)) { await new Promise((s) => setTimeout(s, 3000)); continue; }
        throw new Error(msg);
      }
      const u = j.usage ?? {};
      return {
        text: j.choices[0].message?.content ?? "", ms, model: j.model ?? o.model,
        usage: { prompt: u.prompt_tokens ?? 0, completion: u.completion_tokens ?? 0, reasoning: u.completion_tokens_details?.reasoning_tokens ?? 0, cost: typeof u.cost === "number" ? u.cost : null },
      };
    } catch (e) {
      if (attempt < 2 && (e as Error).name === "AbortError") continue;
      throw e;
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
