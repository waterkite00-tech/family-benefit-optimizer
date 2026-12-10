"""앱(폰 내 계산)용 정책 데이터셋 내보내기.

사용: python -m scripts.export_dataset [출력경로] [--release]
  --beta    : 지인 테스트용. 가상 정책 제외, 국가 샘플 정책 + 검증된 지자체 정책(현재 세종) 포함.
  --release : 앱스토어 배포용. TEST_FICTIONAL(가상) 정책을 제외하고, 검증(VERIFIED) 정책만 계산에 포함한다.
출력 JSON 은 GitHub Pages 등 정적 호스팅에 올리면 앱이 주기적으로 내려받는다.
"""

import hashlib
import json
import os
import sys
import tempfile
from pathlib import Path

# 항상 시드 원본(policies.py)에서 새로 만든 임시 DB로 내보낸다(로컬 DB에 남은 예전 정책이 섞이지 않도록)
if "--use-db" not in sys.argv:
    _tmp = Path(tempfile.mkdtemp()) / "export.db"
    os.environ["DATABASE_URL"] = f"sqlite:///{_tmp.as_posix()}"
from datetime import datetime, timezone
from sqlalchemy import select

from app.db import Base, SessionLocal, engine
from app.engine.constants import DATA_STATUS_LABEL, MEDIAN_INCOME_2026
from app.models import Policy, Region
from app.services import LEVEL_LABEL, region_maps, seed, to_rule


def build(release: bool, beta: bool = False) -> dict:
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
        parents, names, levels = region_maps(db)
        regions = [dict(code=r.code, name=r.name, full_name=r.full_name, level=r.level, parent_code=r.parent_code,
                        is_autonomous_gu=r.is_autonomous_gu, code_verified=r.code_verified)
                   for r in db.scalars(select(Region).order_by(Region.code))]
        pols = []
        for p in db.scalars(select(Policy).order_by(Policy.id)):
            if (release or beta) and p.data_status == "TEST_FICTIONAL":
                continue
            rule = to_rule(p, names, levels).model_dump(mode="json")
            include = p.include_in_optimization and (p.data_status == "VERIFIED" if release else True)
            pols.append({**rule, "source": p.source, "provider": p.provider, "summary": p.summary, "apply_method": p.apply_method,
                         "contact": p.contact, "include_in_optimization": include,
                         "data_status_label": DATA_STATUS_LABEL.get(p.data_status, p.data_status)})
    body = {"regions": regions, "policies": pols, "median_income": MEDIAN_INCOME_2026}
    digest = hashlib.sha256(json.dumps(body, ensure_ascii=False, sort_keys=True).encode()).hexdigest()[:12]
    return {"version": digest, "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "release": release, "beta": beta, "coverage": "국가 정책 + 세종특별자치시" if beta else None, "level_labels": LEVEL_LABEL, **body}


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    out = Path(args[0] if args else "../frontend/public/data/dataset.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    data = build("--release" in sys.argv, "--beta" in sys.argv)
    out.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"{out} version={data['version']} policies={len(data['policies'])} regions={len(data['regions'])} release={data['release']}")
