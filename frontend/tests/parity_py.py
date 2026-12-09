import json, sys
from app.engine.checklist import build_checklist
from app.engine.optimizer import run_optimization
from app.engine.profile import ProfileData
from app.engine.rules import PolicyRule
ds = json.load(open(sys.argv[1], encoding="utf-8"))
cases = json.load(open(sys.argv[2], encoding="utf-8"))
parents = {r["code"]: r["parent_code"] for r in ds["regions"]}
names = {r["code"]: r["full_name"] for r in ds["regions"]}
rules = [PolicyRule.model_validate(p) for p in ds["policies"] if p["include_in_optimization"]]
out = {}
for c in cases:
    prof = ProfileData.model_validate(c["profile"])
    opt = run_optimization(prof, rules, parents, names)
    opt = json.loads(json.dumps(opt, default=str))
    cl = [t.to_dict() for t in build_checklist(prof, opt)]
    out[c["name"]] = {"opt": opt, "checklist": cl}
json.dump(out, open(sys.argv[3], "w", encoding="utf-8"), ensure_ascii=False)
