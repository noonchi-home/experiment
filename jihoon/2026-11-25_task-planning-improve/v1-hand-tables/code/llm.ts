// OpenRouter 채팅 호출(JSON 답). 키는 환경 변수 OPENROUTER_API_KEY(실행할 때 --env-file로 넣는다. 파일에 적지 않는다).
export interface Msg { role: "system" | "user" | "assistant"; content: string }
export interface LlmResult { text: string; json: unknown; ms: number; usage: { input: number; output: number } | null }

const URL_ = "https://openrouter.ai/api/v1/chat/completions";

export async function chatJson(model: string, messages: Msg[], tries = 3): Promise<LlmResult> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY가 없습니다");
  let last: unknown;
  for (let t = 0; t < tries; t++) {
    const started = Date.now();
    try {
      const res = await fetch(URL_, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "task-planning-experiment" },
        body: JSON.stringify({ model, messages, temperature: 0, max_tokens: 4000, response_format: { type: "json_object" } }),
        signal: AbortSignal.timeout(120_000),
      });
      const body = (await res.json()) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number }; error?: unknown };
      if (!res.ok || !body.choices) throw new Error(`HTTP ${res.status}: ${JSON.stringify(body.error ?? body).slice(0, 300)}`);
      const text = body.choices[0]?.message?.content ?? "";
      return { text, json: parseJson(text), ms: Date.now() - started, usage: body.usage ? { input: body.usage.prompt_tokens, output: body.usage.completion_tokens } : null };
    } catch (e) {
      last = e;
      await new Promise((r) => setTimeout(r, 2000 * (t + 1)));
    }
  }
  throw last;
}

/** 답 글에서 JSON 하나를 꺼낸다(코드 울타리나 앞뒤 글이 붙어도). 못 꺼내면 null. */
export function parseJson(text: string): unknown {
  const s = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return JSON.parse(s); } catch { /* 아래에서 다시 */ }
  const a = s.indexOf("{"), b = s.lastIndexOf("}");
  if (a >= 0 && b > a) { try { return JSON.parse(s.slice(a, b + 1)); } catch { /* 없음 */ } }
  return null;
}
