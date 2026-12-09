"""수집 실행 · 정규화 · 저장.

수집된 정책은 COLLECTED_NEEDS_REVIEW 로 저장되고 include_in_optimization=False 이다.
금액·거주요건 후보는 원문에서 추출해 raw 에 근거와 함께 보관하고, 사용자가 검토·승인해야 최적화에 반영된다.
"""

import re
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from ..extraction.claude_extract import claude_extract
from ..extraction.legal_rules import extract_rules
from ..models import CollectionRun, LegalDocument, Policy, Region
from . import sources
from .base import CollectorError

CATEGORY_RULES = [
    ("pregnancy_medical", r"진료비|국민행복카드|고위험"),
    ("postpartum_care", r"산후조리|산모.?신생아|산후"),
    ("parent_allowance", r"부모급여|양육수당|양육기본|아기수당"),
    ("child_allowance", r"아동수당"),
    ("birth_grant", r"출산장려|출산지원|출산축하|첫만남|출생축하"),
    ("transport", r"교통비|택시"),
    ("food", r"친환경|농산물|꾸러미"),
    ("housing", r"주택|전세|대출|주거"),
    ("leave", r"휴직|휴가"),
    ("childcare", r"보육|어린이집|돌봄|아이돌봄"),
]


def categorize(text: str) -> str:
    for cat, pat in CATEGORY_RULES:
        if re.search(pat, text):
            return cat
    return "other"


def stage_of(cat: str) -> str:
    return {"pregnancy_medical": "pregnancy", "transport": "pregnancy", "food": "pregnancy", "birth_grant": "birth",
            "postpartum_care": "birth", "parent_allowance": "infant", "child_allowance": "child", "childcare": "infant",
            "housing": "housing", "leave": "leave"}.get(cat, "other")


class RegionMatcher:
    def __init__(self, db: Session):
        self.rows = [(r.full_name, r.name, r.code, r.level) for r in db.scalars(select(Region))]
        self.rows.sort(key=lambda x: -len(x[0]))

    def match(self, *texts: str | None) -> str | None:
        t = " ".join(x for x in texts if x)
        for full, _name, code, _lvl in self.rows:
            if full and full in t:
                return code
        return None


def amount_candidates(text: str) -> list[int]:
    return sorted({int(a.replace(",", "")) * 10_000 for a in re.findall(r"(\d[\d,]*)\s*만\s*원", text or "")})


def _upsert(db: Session, source: str, ext_id: str, **fields) -> bool:
    pol = db.scalars(select(Policy).where(Policy.source == source, Policy.external_id == ext_id)).first()
    now = datetime.now(timezone.utc)
    if pol is None:
        pol = Policy(source=source, external_id=ext_id, data_status="COLLECTED_NEEDS_REVIEW", include_in_optimization=False,
                     benefit={"kind": "info"}, eligibility={}, residency={})
        db.add(pol)
    for k, v in fields.items():
        if k == "raw":
            pol.raw = {**(pol.raw or {}), **v}
        elif v is not None:
            setattr(pol, k, v)
    pol.last_collected_at = now
    return True


def _start(db: Session, source: str) -> CollectionRun:
    run = CollectionRun(source=source, status="running")
    db.add(run)
    db.commit()
    return run


def _finish(db: Session, run: CollectionRun, status: str, fetched: int = 0, upserted: int = 0, msg: str | None = None) -> CollectionRun:
    run.status, run.items_fetched, run.items_upserted, run.message = status, fetched, upserted, msg
    run.finished_at = datetime.now(timezone.utc)
    db.commit()
    return run


def collect_gov24(db: Session) -> CollectionRun:
    run = _start(db, "gov24")
    try:
        items = sources.fetch_gov24()
    except CollectorError as e:
        return _finish(db, run, "skipped" if "미설정" in str(e) else "failed", msg=str(e))
    rm = RegionMatcher(db)
    n = 0
    for it in items:
        L, D, C = it["list"], it["detail"], it["conditions"]
        title = L.get("서비스명") or D.get("서비스명") or "(제목 없음)"
        body = " ".join(str(D.get(k, "")) for k in ("지원대상", "선정기준", "지원내용"))
        cat = categorize(title + body)
        org = L.get("소관기관명")
        region = rm.match(org) if L.get("소관기관유형") != "중앙행정기관" else None
        _upsert(db, "gov24", str(L.get("서비스ID")), title=title, category=cat, stage=stage_of(cat), region_code=region,
                provider=org, summary=L.get("서비스목적요약"), source_url=L.get("상세조회URL"),
                apply_method=D.get("신청방법"), contact=D.get("전화문의"), legal_basis=D.get("법령"),
                raw={"gov24": it, "amount_candidates": amount_candidates(D.get("지원내용", "")), "extracted": extract_rules(body)})
        n += 1
    db.commit()
    return _finish(db, run, "success", len(items), n)


def collect_ssis(db: Session, local: bool) -> CollectionRun:
    src = "ssis_local" if local else "ssis_national"
    run = _start(db, src)
    try:
        items = sources.fetch_ssis_local() if local else sources.fetch_ssis_national()
    except CollectorError as e:
        return _finish(db, run, "skipped" if "미설정" in str(e) else "failed", msg=str(e))
    rm = RegionMatcher(db)
    n = 0
    for it in items:
        L, D = it["list"], it["detail"]
        title = L.get("servNm") or D.get("servNm") or "(제목 없음)"
        body = " ".join(D.get(k, "") for k in ("tgtrDtlCn", "slctCritCn", "alwServCn", "sprtTrgtCn"))
        cat = categorize(title + body)
        region = rm.match(f"{L.get('ctpvNm', '')} {L.get('sggNm', '')}".strip()) if local else None
        _upsert(db, src, str(L.get("servId")), title=title, category=cat, stage=stage_of(cat), region_code=region,
                provider=L.get("jurMnofNm") or L.get("bizChrDeptNm") or f"{L.get('ctpvNm', '')} {L.get('sggNm', '')}".strip(),
                summary=L.get("servDgst"), source_url=L.get("servDtlLink"), apply_method=D.get("aplyMtdCn") or L.get("aplyMtdNm"),
                raw={src: it, "amount_candidates": amount_candidates(body), "extracted": extract_rules(body)})
        n += 1
    db.commit()
    return _finish(db, run, "success", len(items), n)


def collect_ordinances(db: Session, use_claude: bool = False, max_docs: int = 200) -> CollectionRun:
    run = _start(db, "lawgo")
    rm = RegionMatcher(db)
    fetched = saved = 0
    try:
        for q in sources.ORDINANCE_QUERIES:
            for item in sources.search_law(q, "ordin"):
                if saved >= max_docs:
                    break
                fetched += 1
                law_id = item.get("자치법규ID") or item.get("자치법규일련번호")
                if not law_id:
                    continue
                if db.scalars(select(LegalDocument).where(LegalDocument.source == "lawgo", LegalDocument.target == "ordin", LegalDocument.external_id == law_id)).first():
                    continue
                text, meta = sources.fetch_law_body(law_id, "ordin")
                org = item.get("지자체기관명") or meta.get("지자체기관명")
                title = item.get("자치법규명") or meta.get("자치법규명") or ""
                extracted = {"regex": extract_rules(text)}
                if use_claude:
                    extracted["claude"] = claude_extract(text, title)
                db.add(LegalDocument(source="lawgo", target="ordin", external_id=law_id, title=title, org_name=org,
                                     region_code=rm.match(org), promulgated_at=item.get("공포일자"), effective_at=item.get("시행일자"),
                                     body=text, url=item.get("자치법규상세링크"), extracted=extracted))
                saved += 1
                db.commit()
    except CollectorError as e:
        return _finish(db, run, "skipped" if "미설정" in str(e) else "failed", fetched, saved, str(e))
    return _finish(db, run, "success", fetched, saved)


def sync_region_codes(db: Session, names: list[str]) -> CollectionRun:
    """법정동코드 동기화. 시·도 → 시·군·구 → 읍·면·동 계층을 코드 자릿수로 구성한다."""
    run = _start(db, "region_codes")
    n = fetched = 0
    try:
        for nm in names:
            rows = sources.fetch_region_codes(nm)
            fetched += len(rows)
            for r in sorted(rows, key=lambda x: x.get("region_cd", "")):
                code = r.get("region_cd")
                if not code or r.get("ri_cd") not in (None, "00"):
                    continue
                sido, sgg, umd = r.get("sido_cd"), r.get("sgg_cd", "000"), r.get("umd_cd", "000")
                full = r.get("locatadd_nm", "").strip()
                name = r.get("locallow_nm") or full.split(" ")[-1]
                if sgg == "000" and umd == "000":
                    level, parent = "sido", None
                elif umd == "000":
                    level = "gu" if sgg[-1] != "0" and db.get(Region, f"{sido}{sgg[:2]}0" + "00000") else "sigungu"
                    parent = f"{sido}{sgg[:2]}000000" if level == "gu" else f"{sido}00000000"
                else:
                    level = "emd"
                    parent = f"{sido}{sgg}00000"
                    if not db.get(Region, parent):
                        parent = f"{sido}{sgg[:2]}000000"
                if code in ("3611000000", "5000000000"):  # 단층제 광역(세종) 보정
                    level, parent = "sido", None
                if parent and not db.get(Region, parent):
                    parent = None
                reg = db.get(Region, code) or Region(code=code)
                reg.name, reg.full_name, reg.level, reg.parent_code = name, full, level, parent
                reg.code_verified = True
                reg.abolished = bool(r.get("adpt_de") and r.get("del_de"))
                if level == "gu":
                    reg.is_autonomous_gu = False
                db.merge(reg)
                n += 1
            db.commit()
    except CollectorError as e:
        return _finish(db, run, "skipped" if "미설정" in str(e) else "failed", fetched, n, str(e))
    return _finish(db, run, "success", fetched, n)


def collect_web_page(db: Session, url: str, region_code: str | None = None) -> CollectionRun:
    """지자체·보건소 공식 페이지 또는 PDF 공고문 1건 수집(robots.txt 준수)."""
    from bs4 import BeautifulSoup

    from .base import PoliteClient

    run = _start(db, "web")
    c = PoliteClient(respect_robots=True)
    try:
        r = c.get(url)
        ctype = r.headers.get("content-type", "")
        if "pdf" in ctype or url.lower().endswith(".pdf"):
            import pymupdf as fitz  # PyMuPDF

            with fitz.open(stream=r.content, filetype="pdf") as doc:
                text = "\n".join(page.get_text() for page in doc)
            title, target = url.rsplit("/", 1)[-1], "pdf"
        else:
            soup = BeautifulSoup(r.text, "lxml")
            for t in soup(["script", "style", "nav", "footer"]):
                t.decompose()
            title = soup.title.get_text(strip=True) if soup.title else url
            text, target = soup.get_text("\n", strip=True), "page"
        doc = db.scalars(select(LegalDocument).where(LegalDocument.source == "web", LegalDocument.external_id == url)).first() or LegalDocument(source="web", target=target, external_id=url)
        doc.title, doc.body, doc.url, doc.region_code = title[:400], text, url, region_code
        doc.extracted = {"regex": extract_rules(text)}
        db.merge(doc)
        db.commit()
        return _finish(db, run, "success", 1, 1)
    except CollectorError as e:
        return _finish(db, run, "failed", msg=str(e))
    except Exception as e:  # 네트워크 등
        return _finish(db, run, "failed", msg=f"{type(e).__name__}: {e}")
    finally:
        c.close()


def collect_all(db: Session) -> list[CollectionRun]:
    from ..config import settings

    runs = [collect_gov24(db), collect_ssis(db, False), collect_ssis(db, True), collect_ordinances(db, use_claude=settings.has_claude)]
    return runs
