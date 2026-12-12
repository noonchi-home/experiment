// 사진 읽기 비교 예열 요청 만들기(12-09): 앱(666cefb9) 키워드 모드와 같은 지시문·답 형식(strict json_schema)에 kw-water2 24초 사진 한 장.
// 서버가 첫 답 형식 준비를 측정 전에 끝내게 run.sh가 한 번 보낸다.   cd <앱> && node --import tsx warmup.mts <앱> <사진.jpg> <결과 폴더>
import { readFileSync, writeFileSync } from "node:fs";
const [app, img, out] = process.argv.slice(2);
const m = await import(`file:///${app}/src/observe/scene.ts`);
const b64 = readFileSync(img).toString("base64");
const content = [{ type: "text", text: m.KEYWORD_SCENE_PROMPT }, { type: "text", text: "Detections: none" }, { type: "text", text: "t-0s" },
  { type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}`, detail: "high" } }];
const base = { model: "q35", messages: [{ role: "user", content }], max_completion_tokens: 600, chat_template_kwargs: { enable_thinking: false } };
writeFileSync(`${out}/schema.json`, JSON.stringify({ ...base, response_format: { type: "json_schema", json_schema: { name: "scene", strict: true, schema: m.KEYWORD_SCENE_JSON_SCHEMA } } }));
writeFileSync(`${out}/plain.json`, JSON.stringify(base));
console.log("스키마 글자 수", JSON.stringify(m.KEYWORD_SCENE_JSON_SCHEMA).length, "지시문 글자 수", m.KEYWORD_SCENE_PROMPT.length);
