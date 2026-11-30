// 키워드 뽑기: 사진 1장을 VLM에 보내 관계·보이는 물건을 목록 안에서만 받는다. 모델 자리는 가짜 서버다.
import { afterEach, describe, expect, it } from "vitest";
import { startFakeOpenAI, type FakeServer } from "../scripts/fake-openai.js";
import { extractKeywords, KEYWORD_SCHEMA } from "../src/brain/keyword/extract.js";
import { OBJECTS } from "../src/brain/keyword/lists.js";
import { VlmClient } from "../src/infer/vlm.js";

let f: FakeServer | undefined;
afterEach(async () => { await f?.close(); f = undefined; });
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
const T = "2026-11-30T14:03:24+09:00";
const vlmAt = (url: string) => new VlmClient({ baseUrl: `${url}/v1`, model: "m", apiKey: "", extraBody: {} });
const reply = (v: unknown) => () => JSON.stringify(v);

describe("키워드 뽑기", () => {
  it("사진 한 장과 목록으로 묶은 형식을 보내고, 답을 「사람–관계–물건」 한 줄로 만든다", async () => {
    f = await startFakeOpenAI({ reply: reply({ relations: [{ rel: "앉아 있음", obj: "소파" }, { rel: "보고 있음", obj: "TV" }], visible: ["소파", "TV", "탁자"] }) });
    const k = await extractKeywords(vlmAt(f.url), JPEG, T);
    expect(k).toEqual({ t: T, 관계: ["사람–앉아 있음–소파", "사람–보고 있음–TV"], "보이는 물건": ["소파", "TV", "탁자"] });
    const body = f.requests.at(-1)!.body;
    expect(body.response_format.json_schema).toMatchObject({ name: "keywords", strict: true });
    const content = body.messages[0].content as { type: string }[];
    expect(content.filter((p) => p.type === "image_url")).toHaveLength(1);
    expect(KEYWORD_SCHEMA.schema.properties.visible.items.enum).toEqual(OBJECTS);
  });

  it("목록에 없는 관계·물건은 버린다", async () => {
    f = await startFakeOpenAI({ reply: reply({ relations: [{ rel: "날아감", obj: "소파" }, { rel: "들고 있음", obj: "리모컨" }, { rel: "들고 있음", obj: "컵/잔/병" }], visible: ["리모컨", "냉장고"] }) });
    const k = await extractKeywords(vlmAt(f.url), JPEG, T);
    expect(k).toEqual({ t: T, 관계: ["사람–들고 있음–컵/잔/병"], "보이는 물건": ["냉장고", "컵/잔/병"] });
  });

  it("사람이 없으면 관계는 빈 목록이고 보이는 물건은 남는다", async () => {
    f = await startFakeOpenAI({ reply: reply({ relations: [], visible: ["소파", "TV"] }) });
    expect(await extractKeywords(vlmAt(f.url), JPEG, T)).toEqual({ t: T, 관계: [], "보이는 물건": ["소파", "TV"] });
  });

  it("관계에 나온 물건은 보이는 물건에 빠져 있어도 넣는다", async () => {
    f = await startFakeOpenAI({ reply: reply({ relations: [{ rel: "앉아 있음", obj: "의자" }], visible: [] }) });
    expect(await extractKeywords(vlmAt(f.url), JPEG, T)).toMatchObject({ "보이는 물건": ["의자"] });
  });

  it("형식이 두 번 틀리면 null", async () => {
    f = await startFakeOpenAI({ reply: () => "not json" });
    expect(await extractKeywords(vlmAt(f.url), JPEG, T)).toBeNull();
  });
});
