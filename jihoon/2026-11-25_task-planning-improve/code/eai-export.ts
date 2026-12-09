// 실행: node --experimental-strip-types code/eai-export.ts <RUN> <out.json>
// runs/<RUN>.json의 계획(첫 계획·자동 고침·다시 받은 것)과 EAI 정답 PDDL 계획을 우리 검사기 판정과 함께 내보낸다(EAI 파이썬 채점기 비교용).
import { readFileSync, writeFileSync } from "node:fs";
const base = decodeURIComponent(new URL("../", import.meta.url).pathname);
const { loadAll } = await import(base + "code/eai-tasks.ts");
const { repair, run, parseSteps } = await import(base + "code/simulate.ts");
const R = JSON.parse(readFileSync(base + `runs/${process.argv[2]}.json`, "utf8"));
const all = new Map(loadAll().map((t: any) => [t.id, t]));
const out: any[] = [];
for (const r of R.results) {
  if (r.error) continue;
  const t: any = all.get(r.id);
  const lastJson = r.table.log.at(-1).steps; const lp = parseSteps(lastJson); const last = typeof lp === "string" ? null : lp;
  const plans: Record<string, any> = { gold: t.gold, raw: r.table.first, repair: r.table.first ? repair(r.table.first, t.w, t.goal).plan : null, feedback: last };
  for (const [k, p] of Object.entries(plans)) {
    if (!p) continue;
    const c = run(p, t.w, t.goal, "check", false);
    out.push({ id: r.id, task: r.task, kind: k, steps: p.map((s: any) => [s.act, ...s.args]), ours: c.goalOk, oursExec: c.executable });
  }
}
writeFileSync(process.argv[3], JSON.stringify(out));
console.log(out.length);
