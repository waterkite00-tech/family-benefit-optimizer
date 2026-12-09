import logging
from contextlib import asynccontextmanager
from datetime import date, timedelta

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from . import scheduler
from .collectors import runner
from .config import settings
from .db import Base, SessionLocal, engine, get_db
from .engine.checklist import build_checklist
from .engine.constants import DATA_STATUS_LABEL
from .engine.dates import pregnancy_start
from .engine.optimizer import run_optimization
from .engine.profile import ProfileData
from .engine.rules import Benefit, Eligibility, Residency
from .extraction.claude_extract import claude_extract
from .extraction.legal_rules import extract_rules
from .models import ChecklistState, CollectionRun, LegalDocument, MotherStatusLog, OptimizationRun, Policy, Region
from .services import (
    apply_mother_status,
    checklist_states,
    latest_run,
    load_profile,
    optimization_policies,
    region_maps,
    save_profile,
    seed,
    to_rule,
)

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    if settings.database_url.startswith("sqlite"):
        Base.metadata.create_all(engine)  # 로컬 SQLite 확인용. PostgreSQL 은 Alembic 마이그레이션 사용
    if settings.seed_on_startup:
        with SessionLocal() as db:
            seed(db)
    scheduler.start()
    yield
    scheduler.stop()


app = FastAPI(title="Family Benefit Optimizer API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.cors_origins.split(",")], allow_methods=["*"], allow_headers=["*"])


@app.get("/api/health")
def health():
    return {"ok": True}


# ── 데이터 소스 상태 ──
@app.get("/api/status")
def status(db: Session = Depends(get_db)):
    counts = {}
    for st in DATA_STATUS_LABEL:
        counts[st] = db.query(Policy).filter(Policy.data_status == st).count()
    runs = db.scalars(select(CollectionRun).order_by(CollectionRun.id.desc()).limit(20)).all()
    return {
        "keys": {"data_go_kr": settings.has_data_go_kr, "law_go_kr": settings.has_law_go_kr, "claude": settings.has_claude},
        "mode": "live" if settings.has_data_go_kr or settings.has_law_go_kr else "test_data_only",
        "policy_counts": counts,
        "status_labels": DATA_STATUS_LABEL,
        "legal_documents": db.query(LegalDocument).count(),
        "regions": db.query(Region).count(),
        "runs": [dict(id=r.id, source=r.source, status=r.status, started_at=r.started_at, finished_at=r.finished_at,
                      fetched=r.items_fetched, upserted=r.items_upserted, message=r.message) for r in runs],
        "scheduler": {"enabled": settings.scheduler_enabled, "hour": settings.collect_cron_hour, "timezone": settings.timezone},
    }


# ── 프로필 ──
@app.get("/api/profile")
def get_profile(db: Session = Depends(get_db)):
    p = load_profile(db)
    return {**p.model_dump(mode="json"), "computed": {"today": p.today().isoformat(), "birth_date": p.birth_date().isoformat(),
            "annual_income": p.annual_income(), "household_size_after_birth": p.household_size_after_birth()}}


@app.put("/api/profile")
def put_profile(data: ProfileData, db: Session = Depends(get_db)):
    save_profile(db, data)
    return get_profile(db)


# ── 산모 상태(수시 변경) ──
class MotherStatusIn(BaseModel):
    pregnancy_stage: str | None = None
    planned_conception_date: date | None = None
    due_date: date | None = None
    actual_birth_date: date | None = None
    multiples: int | None = None
    high_risk_pregnancy: bool | None = None
    mother_conditions: list[str] | None = None
    mother_status_note: str | None = None
    effective_date: date | None = None
    note: str | None = None


@app.get("/api/mother-status")
def get_mother_status(db: Session = Depends(get_db)):
    p = load_profile(db)
    logs = db.scalars(select(MotherStatusLog).where(MotherStatusLog.profile_id == 1).order_by(MotherStatusLog.id.desc()).limit(50)).all()
    birth = p.birth_date()
    today = p.today()
    weeks = (today - pregnancy_start(birth)).days // 7 if not p.actual_birth_date else None
    return {
        "pregnancy_stage": p.pregnancy_stage, "planned_conception_date": p.planned_conception_date, "due_date": p.due_date,
        "actual_birth_date": p.actual_birth_date, "multiples": p.multiples, "high_risk_pregnancy": p.high_risk_pregnancy,
        "mother_conditions": p.mother_conditions, "mother_status_note": p.mother_status_note,
        "gestational_weeks": weeks if p.pregnancy_stage == "pregnant" else None,
        "baby_age_days": (today - p.actual_birth_date).days if p.actual_birth_date else None,
        "history": [dict(id=l.id, recorded_at=l.recorded_at, effective_date=l.effective_date, changes=l.changes, note=l.note) for l in logs],
    }


@app.post("/api/mother-status")
def post_mother_status(body: MotherStatusIn, db: Session = Depends(get_db)):
    changes = body.model_dump(mode="json", exclude_unset=True, exclude={"effective_date", "note"})
    p = load_profile(db)
    _, diff = apply_mother_status(db, changes, body.effective_date or p.today(), body.note)
    return {"changed": diff, "requires_reoptimize": bool(set(diff) & {"due_date", "actual_birth_date", "multiples", "high_risk_pregnancy", "birth_order", "planned_conception_date", "pregnancy_stage"}),
            "status": get_mother_status(db)}


# ── 지역 ──
@app.get("/api/regions")
def regions(q: str | None = None, parent: str | None = None, level: str | None = None, limit: int = 200, db: Session = Depends(get_db)):
    stmt = select(Region)
    if q:
        stmt = stmt.where(Region.full_name.contains(q))
    if parent:
        stmt = stmt.where(Region.parent_code == parent)
    if level:
        stmt = stmt.where(Region.level == level)
    rows = db.scalars(stmt.order_by(Region.code).limit(limit)).all()
    return [dict(code=r.code, name=r.name, full_name=r.full_name, level=r.level, parent_code=r.parent_code,
                 is_autonomous_gu=r.is_autonomous_gu, code_verified=r.code_verified) for r in rows]


# ── 정책 ──
def _policy_out(p: Policy, names: dict, levels: dict) -> dict:
    rule = to_rule(p, names, levels)
    return {**rule.model_dump(mode="json"), "data_status_label": DATA_STATUS_LABEL.get(p.data_status, p.data_status),
            "source": p.source, "provider": p.provider, "summary": p.summary, "apply_method": p.apply_method, "contact": p.contact,
            "include_in_optimization": p.include_in_optimization, "raw_extracted": (p.raw or {}).get("extracted"),
            "amount_candidates": (p.raw or {}).get("amount_candidates"), "last_collected_at": p.last_collected_at}


@app.get("/api/policies")
def list_policies(region: str | None = None, status: str | None = None, category: str | None = None, q: str | None = None,
                  include_ancestors: bool = True, db: Session = Depends(get_db)):
    parents, names, levels = region_maps(db)
    stmt = select(Policy)
    if region:
        chain = []
        cur = region
        while cur:
            chain.append(cur)
            cur = parents.get(cur) if include_ancestors else None
        stmt = stmt.where(or_(Policy.region_code.in_(chain), Policy.region_code.is_(None)))
    if status:
        stmt = stmt.where(Policy.data_status == status)
    if category:
        stmt = stmt.where(Policy.category == category)
    if q:
        stmt = stmt.where(Policy.title.contains(q))
    return [_policy_out(p, names, levels) for p in db.scalars(stmt.order_by(Policy.region_code.is_(None).desc(), Policy.region_code, Policy.id))]


class PolicyPatch(BaseModel):
    title: str | None = None
    benefit: Benefit | None = None
    eligibility: Eligibility | None = None
    residency: Residency | None = None
    exclusive_group: str | None = None
    dedupe_key: str | None = None
    data_status: str | None = None
    include_in_optimization: bool | None = None
    region_code: str | None = None
    notes: str | None = None


@app.patch("/api/policies/{pid}")
def patch_policy(pid: int, body: PolicyPatch, db: Session = Depends(get_db)):
    p = db.get(Policy, pid)
    if not p:
        raise HTTPException(404)
    for k, v in body.model_dump(mode="json", exclude_unset=True).items():
        setattr(p, k, v)
    db.commit()
    parents, names, levels = region_maps(db)
    return _policy_out(p, names, levels)


class PolicyCreate(PolicyPatch):
    title: str
    category: str = "other"
    stage: str = "birth"


@app.post("/api/policies")
def create_policy(body: PolicyCreate, db: Session = Depends(get_db)):
    d = body.model_dump(mode="json", exclude_unset=True)
    p = Policy(source="manual", data_status=d.pop("data_status", "COLLECTED_NEEDS_REVIEW"), benefit=d.pop("benefit", {"kind": "info"}),
               eligibility=d.pop("eligibility", {}), residency=d.pop("residency", {}), **d)
    db.add(p)
    db.commit()
    parents, names, levels = region_maps(db)
    return _policy_out(p, names, levels)


# ── 최적화 ──
@app.post("/api/optimize")
def optimize(top_n: int = 10, db: Session = Depends(get_db)):
    prof = load_profile(db)
    rules, parents, names = optimization_policies(db)
    result = run_optimization(prof, rules, parents, names, top_n=top_n)
    run = OptimizationRun(profile_snapshot=prof.model_dump(mode="json"), result=result)
    db.add(run)
    db.commit()
    return {"run_id": run.id, **result}


@app.get("/api/optimize/latest")
def optimize_latest(db: Session = Depends(get_db)):
    run = latest_run(db)
    if not run:
        return None
    stale = run.profile_snapshot != load_profile(db).model_dump(mode="json")
    return {"run_id": run.id, "created_at": run.created_at, "stale": stale, **run.result}


# ── 체크리스트 ──
def _checklist(db: Session) -> list[dict]:
    prof = load_profile(db)
    run = latest_run(db)
    tasks = build_checklist(prof, run.result if run else None)
    states = checklist_states(db)
    out = []
    for t in tasks:
        d = t.to_dict()
        st = states.get(t.key)
        d["status"] = st.status if st else "todo"
        d["note"] = st.note if st else None
        out.append(d)
    return out


@app.get("/api/checklist")
def checklist(start: date | None = None, end: date | None = None, db: Session = Depends(get_db)):
    items = _checklist(db)
    if start:
        items = [i for i in items if (i["due"] or i["date"]) >= start.isoformat()]
    if end:
        items = [i for i in items if i["date"] <= end.isoformat()]
    return items


class TaskState(BaseModel):
    status: str  # todo | done | skipped
    note: str | None = None


@app.put("/api/checklist/{key}")
def set_task(key: str, body: TaskState, db: Session = Depends(get_db)):
    if body.status not in ("todo", "done", "skipped"):
        raise HTTPException(422, "status must be todo|done|skipped")
    st = db.scalars(select(ChecklistState).where(ChecklistState.profile_id == 1, ChecklistState.task_key == key)).first()
    if not st:
        st = ChecklistState(profile_id=1, task_key=key)
        db.add(st)
    st.status, st.note = body.status, body.note
    db.commit()
    return {"key": key, "status": st.status}


# ── 위젯(홈 화면 카드용 요약) ──
@app.get("/api/widgets")
def widgets(db: Session = Depends(get_db)):
    prof = load_profile(db)
    today = prof.today()
    birth = prof.birth_date()
    items = _checklist(db)
    open_items = [i for i in items if i["status"] == "todo"]
    t = today.isoformat()
    week = (today + timedelta(days=7)).isoformat()
    today_tasks = [i for i in open_items if i["date"] <= t and (i["due"] or "9999") >= t]
    overdue = [i for i in open_items if i["due"] and i["due"] < t]
    upcoming = [i for i in open_items if t < i["date"] <= week]
    run = latest_run(db)
    res = run.result if run else None
    top = (res or {}).get("top", [None])[0] if res else None
    payments = []
    if top and top.get("events"):
        payments = [e for e in top["events"] if e["date"] >= t and e["kind"] == "benefit"][:5]
    move_deadline = None
    if res:
        fs = [f for f in res.get("feasibility", []) if top and f.get("candidate_region") == top["region_code"] and f.get("latest_move_in")]
        live = [f for f in fs if f["status"] in ("feasible", "partial")]
        if live or fs:
            f = min(live or fs, key=lambda x: x["latest_move_in"])
            move_deadline = {"date": f["latest_move_in"], "policy": f["title"], "status": f["status"], "days_left": (date.fromisoformat(f["latest_move_in"]) - today).days}
    weeks = (today - pregnancy_start(birth)).days // 7
    return {
        "today": t,
        "dday": {"stage": prof.pregnancy_stage, "birth_date": birth.isoformat(), "days_to_birth": (birth - today).days,
                 "gestational_weeks": weeks if prof.pregnancy_stage == "pregnant" else None,
                 "baby_age_days": (today - prof.actual_birth_date).days if prof.actual_birth_date else None},
        "mother": {"stage": prof.pregnancy_stage, "high_risk": prof.high_risk_pregnancy, "multiples": prof.multiples,
                   "conditions": prof.mother_conditions, "note": prof.mother_status_note},
        "tasks": {"today": today_tasks[:8], "overdue": overdue[:8], "this_week": upcoming[:8],
                  "done": sum(1 for i in items if i["status"] == "done"), "total": len(items)},
        "benefit": None if not res else {"stale": run.profile_snapshot != prof.model_dump(mode="json"), "best_region": top["region_name"] if top else None,
                                          "move_date": top.get("move_date") if top else None, "npv": top["npv"] if top else None,
                                          "delta_vs_baseline": top["delta_vs_baseline"] if top else None,
                                          "total_with_leave": res["combined"]["total_net"], "next_payments": payments},
        "move_deadline": move_deadline,
    }


@app.get("/api/widgets/compact")
def widgets_compact(db: Session = Depends(get_db)):
    """홈 화면 위젯(iOS)용 경량 응답. 문자열은 그대로 표시할 수 있게 서버에서 만든다."""
    w = widgets(db)
    d = w["dday"]
    if d["baby_age_days"] is not None:
        headline, sub = f"생후 {d['baby_age_days']}일", f"출생 {d['birth_date'].replace('-', '.')}"
    else:
        headline = f"D-{max(d['days_to_birth'], 0)}"
        sub = (f"임신 {d['gestational_weeks']}주 · " if d["gestational_weeks"] is not None else "") + f"출산 {d['birth_date'].replace('-', '.')}"
    stage = {"planning": "임신 준비", "pregnant": "임신 중", "postpartum": "출산 후", "ended": "임신 종료"}[d["stage"]]
    flags = (["고위험"] if w["mother"]["high_risk"] else []) + ([f"다태아 {w['mother']['multiples']}"] if w["mother"]["multiples"] > 1 else []) + w["mother"]["conditions"]

    def task(t: dict, overdue: bool) -> dict:
        return {"key": t["key"], "title": t["title"], "due": t["due"], "overdue": overdue, "important": t["priority"] == 1}

    seen: set[str] = set()
    tasks = []
    for t, od in [(x, True) for x in w["tasks"]["overdue"]] + [(x, False) for x in w["tasks"]["today"] + w["tasks"]["this_week"]]:
        if t["key"] not in seen:
            seen.add(t["key"])
            tasks.append(task(t, od))
    b = w["benefit"]
    pay = (b or {}).get("next_payments") or []
    md = w["move_deadline"]
    return {
        "generated_at": w["today"],
        "stage_label": stage,
        "headline": headline,
        "sub": sub,
        "mother_flags": flags,
        "tasks": tasks[:6],
        "done": w["tasks"]["done"],
        "total": w["tasks"]["total"],
        "move_deadline": None if not md else {"label": "마감 지남" if md["days_left"] < 0 else f"D-{md['days_left']}", "date": md["date"], "policy": md["policy"]},
        "next_payment": None if not pay else {"title": pay[0]["title"], "date": pay[0]["date"], "amount_text": f"{round(pay[0]['amount'] / 10000):,}만원"},
        "benefit": None if not b else {"npv_text": f"{round((b['npv'] or 0) / 10000):,}만원", "region": b["best_region"], "stale": b["stale"]},
    }


# ── 수집 ──
@app.post("/api/collect/{source}")
def collect(source: str, bg: BackgroundTasks, url: str | None = None, region_code: str | None = None, names: str | None = Query(None)):
    def job():
        with SessionLocal() as db:
            if source == "gov24":
                runner.collect_gov24(db)
            elif source == "ssis_national":
                runner.collect_ssis(db, False)
            elif source == "ssis_local":
                runner.collect_ssis(db, True)
            elif source == "lawgo":
                runner.collect_ordinances(db, use_claude=settings.has_claude)
            elif source == "region_codes":
                runner.sync_region_codes(db, (names or "세종특별자치시,대전광역시,충청남도,충청북도,경기도,울산광역시").split(","))
            elif source == "web" and url:
                runner.collect_web_page(db, url, region_code)
            elif source == "all":
                runner.collect_all(db)

    if source not in ("gov24", "ssis_national", "ssis_local", "lawgo", "region_codes", "web", "all"):
        raise HTTPException(404, "unknown source")
    if source == "web" and not url:
        raise HTTPException(422, "url 필요")
    bg.add_task(job)
    return {"queued": source}


# ── 법령·조례 ──
@app.get("/api/legal/documents")
def legal_docs(q: str | None = None, db: Session = Depends(get_db)):
    stmt = select(LegalDocument)
    if q:
        stmt = stmt.where(LegalDocument.title.contains(q))
    return [dict(id=d.id, source=d.source, target=d.target, title=d.title, org_name=d.org_name, region_code=d.region_code,
                 effective_at=d.effective_at, url=d.url, extracted=d.extracted) for d in db.scalars(stmt.order_by(LegalDocument.id.desc()).limit(200))]


class ExtractIn(BaseModel):
    text: str
    title: str = ""
    use_claude: bool = False


@app.post("/api/legal/extract")
def legal_extract(body: ExtractIn):
    out = {"regex": extract_rules(body.text)}
    if body.use_claude:
        out["claude"] = claude_extract(body.text, body.title) if settings.has_claude else {"error": "ANTHROPIC_API_KEY 미설정"}
    return out
