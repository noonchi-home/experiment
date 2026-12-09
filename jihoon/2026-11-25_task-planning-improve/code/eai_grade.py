# 실행: <venv>/bin/python -I code/eai_grade.py <export.json> <out.json> <EAI 저장소 src 폴더>  (venv: pip install networkx numpy)
# 우리 계획(PDDL 동작)을 EAI 행동 순서 채점기(evaluate_results.py와 같은 절차)에 넣는다. 입력: export-plans.ts가 낸 JSON. 출력: 계획마다 EAI 판정.
import json, sys, copy, os.path as osp, logging
sys.path.insert(0, sys.argv[3])
logging.disable(logging.CRITICAL)
import virtualhome_eval.simulation.evolving_graph.utils as utils
from virtualhome_eval.simulation.evolving_graph.eval_utils import *
from virtualhome_eval.simulation.evolving_graph.checker import TemporalOrderChecker

ROOT = osp.join(sys.argv[3], "virtualhome_eval")
res = osp.join(ROOT, "resources", "virtualhome")
data_dir = osp.join(ROOT, "dataset", "programs_processed_precond_nograb_morepreconds")
task_dicts = json.load(open(osp.join(res, "task_state_LTL_formula_accurate.json")))["scene_1"]
id2task = json.load(open(osp.join(res, "id2task.json")))
props, placing, names = utils.load_properties_data(), utils.load_object_placing(), utils.load_name_equivalence()
# PDDL 동작 → VirtualHome 대본 동작(EAI valid_actions). plug_in·plug_out은 대본에 없다.
MAP = {"walk_towards": "WALK", "walk_into": "WALK", "find": "FIND", "sit": "SIT", "standup": "STANDUP", "grab": "GRAB", "open": "OPEN", "close": "CLOSE",
       "put_on": "PUTBACK", "put_on_character": "PUTON", "put_inside": "PUTIN", "switch_on": "SWITCHON", "switch_off": "SWITCHOFF", "drink": "DRINK",
       "turn_to": "TURNTO", "look_at": "LOOKAT", "wipe": "WIPE", "drop": "DROP", "read": "READ", "touch": "TOUCH", "lie": "LIE", "pour": "POUR", "type": "TYPE",
       "watch": "WATCH", "move": "MOVE", "wash": "WASH", "squeeze": "SQUEEZE", "cut": "CUT", "eat": "EAT", "sleep": "SLEEP", "wake_up": "WAKEUP"}

def grade(item):
    fid = item["id"]; task = id2task[fid]
    goals = task_dicts[task][fid]["vh_goal"]
    node = remove_duplicate_dicts([g for g in goals["goal"] if "state" in g])
    edge = remove_duplicate_dicts([g for g in goals["goal"] if "relation_type" in g])
    act_goals = list(set(goals["actions"]))
    mp, _, gd, _, _ = construct_planner(names, props, placing, scenegraph_id=1, script_id=fid, dataset_root=data_dir)
    _, _, _, _, _, name2id = mp.get_symbolic_goal_nl(node, edge, action_goals=act_goals)
    byname = {}
    for k, v in name2id.items(): byname.setdefault(k.rsplit("_", 1)[0], v)  # couch_352 → couch (같은 이름 여럿이면 첫 것)
    steps = []
    for s in item["steps"]:
        a = MAP.get(s[0])
        if a is None: return {"eai": False, "why": f"no_script_action:{s[0]}"}
        args = []
        for o in s[1:]:
            if o not in byname: return {"eai": False, "why": f"hallucination:{o}"}
            args += [o, str(byname[o])]
        steps.append({a: args})
    ok, err = check_action_grammar(copy.deepcopy(steps))
    if not ok: return {"eai": False, "why": "arg_count"}
    actions = json_to_action(steps, relevant_name_to_id=name2id)
    mp.reset(); hist = [copy.deepcopy(mp.env_state.to_dict())]
    for a in actions:
        h = copy.deepcopy(hist)
        fl, info = mp.my_execute_primitive_action_eval(a)
        if not fl:
            code = TemporalOrderChecker(info, h).run_checker().get_error_type()
            if code != 4: return {"eai": False, "why": ["wrong_order", "missing_step", "affordance", "unseen", "additional", "unknown"][code] + f":{a}"}
        else: hist.append(copy.deepcopy(mp.env_state.to_dict()))
    *_, success, _, _, _ = scene_evaluate_wID(mp.env_state.to_dict(), node, edge, mp.acting_char_id, actions, action_goals=act_goals)
    return {"eai": bool(success), "why": None if success else "goal_unmet"}

items = json.load(open(sys.argv[1]))
out = []
for it in items:
    try: r = grade(it)
    except Exception as e: r = {"eai": None, "why": f"error:{type(e).__name__}:{e}"[:120]}
    out.append({**it, **r})
json.dump(out, open(sys.argv[2], "w"), ensure_ascii=False)
from collections import Counter
for k in ["gold", "raw", "repair", "feedback"]:
    xs = [x for x in out if x["kind"] == k]
    c = Counter((x["ours"], x["eai"]) for x in xs)
    print(k, len(xs), "both_pass", c[(True, True)], "ours_only", c[(True, False)], "eai_only", c[(False, True)], "both_fail", c[(False, False)], "err", sum(v for (o, e), v in c.items() if e is None))
