// 사진 1장에서 키워드(관계·보이는 물건)를 뽑는다. 저장소의 VLM(src/infer/vlm.ts)을 그대로 쓰고, 문장·사진은 남기지 않는다.
// 답은 목록(src/brain/keyword/lists.ts) 안에서만 받는다: JSON Schema enum으로 묶고, 그래도 목록 밖 말이 오면 버린다.
import type { VlmClient } from "../../infer/vlm.js";
import { OBJECTS, RELATIONS, type Keywords } from "./lists.js";

const RELATION_NAMES: readonly string[] = Object.values(RELATIONS).flat();
const OBJECT_NAMES: readonly string[] = OBJECTS;

export const KEYWORD_PROMPT = [
  "사진을 보고 두 가지를 답하라. 보이지 않는 것은 짐작해서 적지 않는다.",
  "1. relations: 사진 속 사람과 물건 사이의 관계. rel은 관계 목록에서, obj는 물건 목록에서만 고른다. 한 물건에 관계가 여럿이면 모두 적는다. 사람이 없으면 빈 목록.",
  "2. visible: 사람과 상관없이 사진에 보이는 물건. 물건 목록에서만 고른다.",
  `관계 목록(보는지): ${RELATIONS.보는지.join(", ")}`,
  `관계 목록(어디 있는지): ${RELATIONS.어디.join(", ")}`,
  `관계 목록(닿아 있는지): ${RELATIONS.닿음.join(", ")}`,
  `물건 목록: ${OBJECTS.join(", ")}`,
].join("\n");

export const KEYWORD_SCHEMA = {
  name: "keywords",
  schema: {
    type: "object", additionalProperties: false, required: ["relations", "visible"],
    properties: {
      relations: {
        type: "array",
        items: {
          type: "object", additionalProperties: false, required: ["rel", "obj"],
          properties: { rel: { type: "string", enum: RELATION_NAMES }, obj: { type: "string", enum: OBJECT_NAMES } },
        },
      },
      visible: { type: "array", items: { type: "string", enum: OBJECT_NAMES } },
    },
  },
};

interface Raw { relations: { rel: string; obj: string }[]; visible: string[] }

function parseRaw(text: string): Raw {
  const v = JSON.parse(text) as Partial<Raw>;
  if (!Array.isArray(v.relations) || !Array.isArray(v.visible)) throw new Error("relations·visible 칸이 없다");
  return { relations: v.relations, visible: v.visible };
}

/** 목록 밖 말을 버리고 한 줄 모양으로 만든다. 관계에 나온 물건은 보이는 물건에도 넣는다(앉아 있는 소파는 보이는 것이다). */
export function toKeywords(raw: Raw, t: string): Keywords {
  const rels = raw.relations.filter((r) => RELATION_NAMES.includes(r.rel) && OBJECT_NAMES.includes(r.obj));
  const visible = [...raw.visible.filter((o) => OBJECT_NAMES.includes(o)), ...rels.map((r) => r.obj)];
  return { t, 관계: [...new Set(rels.map((r) => `사람–${r.rel}–${r.obj}`))], "보이는 물건": [...new Set(visible)] };
}

/** 사진 1장 → 키워드 한 줄. t는 사진을 찍은 시각(ISO 8601). VLM 답이 끝내 틀리거나 끊기면 null. */
export async function extractKeywords(vlm: VlmClient, photo: Buffer, t: string, signal?: AbortSignal): Promise<Keywords | null> {
  const r = await vlm.json({ prompt: KEYWORD_PROMPT, images: [photo], schema: KEYWORD_SCHEMA, parse: parseRaw, signal });
  return r.value ? toKeywords(r.value, t) : null;
}
