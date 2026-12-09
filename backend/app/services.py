from datetime import date

from sqlalchemy import select
from sqlalchemy.orm import Session

from .engine.profile import ProfileData
from .engine.rules import Benefit, Eligibility, PolicyRule, Residency
from .models import ChecklistState, MotherStatusLog, OptimizationRun, Policy, Profile, Region
from .seed.policies import policy_rows
from .seed.regions import region_rows

LEVEL_LABEL = {"sido": "광역", "sigungu": "기초", "gu": "일반구", "emd": "읍면동", "ri": "리"}


def seed(db: Session) -> None:
    existing = {c for (c,) in db.execute(select(Region.code))}
    for row in region_rows():
        if row["code"] not in existing:
            db.add(Region(**row))
    db.flush()
    have = {(s, e) for s, e in db.execute(select(Policy.source, Policy.external_id))}
    for row in policy_rows():
        if (row["source"], row["external_id"]) not in have:
            db.add(Policy(**row))
    if db.get(Profile, 1) is None:
        db.add(Profile(id=1, name="기본 프로필", data=ProfileData().model_dump(mode="json")))
    db.commit()


def region_maps(db: Session) -> tuple[dict[str, str | None], dict[str, str], dict[str, str]]:
    parents, names, levels = {}, {}, {}
    for r in db.execute(select(Region.code, Region.parent_code, Region.full_name, Region.level)):
        parents[r.code] = r.parent_code
        names[r.code] = r.full_name
        levels[r.code] = r.level
    return parents, names, levels


def to_rule(p: Policy, names: dict[str, str], levels: dict[str, str]) -> PolicyRule:
    return PolicyRule(
        id=p.id,
        title=p.title,
        category=p.category,
        stage=p.stage,
        region_code=p.region_code,
        region_name=names.get(p.region_code) if p.region_code else "전국",
        level=LEVEL_LABEL.get(levels.get(p.region_code, ""), "국가") if p.region_code else "국가",
        benefit=Benefit.model_validate(p.benefit or {}),
        eligibility=Eligibility.model_validate(p.eligibility or {}),
        residency=Residency.model_validate(p.residency or {}),
        exclusive_group=p.exclusive_group,
        dedupe_key=p.dedupe_key,
        data_status=p.data_status,
        source_url=p.source_url,
        legal_basis=p.legal_basis,
        notes=p.notes,
    )


def load_profile(db: Session, pid: int = 1) -> ProfileData:
    row = db.get(Profile, pid)
    if row is None:
        seed(db)
        row = db.get(Profile, pid)
    return ProfileData.model_validate(row.data)


def save_profile(db: Session, data: ProfileData, pid: int = 1) -> None:
    row = db.get(Profile, pid)
    row.data = data.model_dump(mode="json")
    db.commit()


def optimization_policies(db: Session) -> tuple[list[PolicyRule], dict, dict]:
    parents, names, levels = region_maps(db)
    pols = db.scalars(select(Policy).where(Policy.include_in_optimization.is_(True))).all()
    return [to_rule(p, names, levels) for p in pols], parents, names


def latest_run(db: Session) -> OptimizationRun | None:
    return db.scalars(select(OptimizationRun).order_by(OptimizationRun.id.desc()).limit(1)).first()


MOTHER_FIELDS = ["pregnancy_stage", "planned_conception_date", "due_date", "actual_birth_date", "multiples",
                 "high_risk_pregnancy", "mother_conditions", "mother_status_note", "birth_order"]


def apply_mother_status(db: Session, changes: dict, effective: date, note: str | None, pid: int = 1) -> tuple[ProfileData, dict]:
    prof = load_profile(db, pid)
    cur = prof.model_dump(mode="json")
    diff = {}
    for k, v in changes.items():
        if k in MOTHER_FIELDS and cur.get(k) != v:
            diff[k] = [cur.get(k), v]
            cur[k] = v
    if cur.get("actual_birth_date") and cur.get("pregnancy_stage") == "pregnant":
        cur["pregnancy_stage"] = "postpartum"
        diff.setdefault("pregnancy_stage", ["pregnant", "postpartum"])
    new = ProfileData.model_validate(cur)
    if diff:
        save_profile(db, new, pid)
        db.add(MotherStatusLog(profile_id=pid, effective_date=effective.isoformat(), changes=diff, note=note))
        db.commit()
    return new, diff


def checklist_states(db: Session, pid: int = 1) -> dict[str, ChecklistState]:
    return {s.task_key: s for s in db.scalars(select(ChecklistState).where(ChecklistState.profile_id == pid))}
