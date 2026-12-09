"""공식 API 수집기. 엔드포인트·파라미터는 각 공식 명세(data.go.kr, open.law.go.kr)를 따른다.
명세가 바뀌면 이 파일의 상수만 수정하면 된다."""

from ..config import settings
from .base import CollectorError, PoliteClient, xml_items

KEYWORDS = ["임신", "출산", "산모", "산후", "신생아", "영아", "영유아", "육아", "양육", "보육", "아동", "부모급여", "난임", "다자녀", "출생", "모자", "임산부"]


def is_family_related(*texts: str | None) -> bool:
    t = " ".join(x for x in texts if x)
    return any(k in t for k in KEYWORDS)


# ── 4.1 행정안전부 대한민국 공공서비스(혜택) 정보 ──
GOV24_BASE = "https://api.odcloud.kr/api/gov24/v3"


def fetch_gov24(max_pages: int = 50, per_page: int = 500) -> list[dict]:
    """serviceList → (관련 서비스) serviceDetail + supportConditions."""
    if not settings.has_data_go_kr:
        raise CollectorError("DATA_GO_KR_SERVICE_KEY 미설정")
    c = PoliteClient()
    key = settings.data_go_kr_service_key
    out = []
    try:
        for page in range(1, max_pages + 1):
            r = c.get(f"{GOV24_BASE}/serviceList", {"serviceKey": key, "page": page, "perPage": per_page, "returnType": "JSON"})
            data = r.json().get("data", [])
            if not data:
                break
            for it in data:
                if not is_family_related(it.get("서비스명"), it.get("서비스목적요약"), it.get("지원대상"), it.get("서비스분야")):
                    continue
                sid = it.get("서비스ID")
                detail, cond = {}, {}
                try:
                    d = c.get(f"{GOV24_BASE}/serviceDetail", {"serviceKey": key, "cond[서비스ID::EQ]": sid, "returnType": "JSON"}).json().get("data", [])
                    detail = d[0] if d else {}
                    s = c.get(f"{GOV24_BASE}/supportConditions", {"serviceKey": key, "cond[서비스ID::EQ]": sid, "returnType": "JSON"}).json().get("data", [])
                    cond = s[0] if s else {}
                except CollectorError:
                    raise
                except Exception:  # 개별 상세 실패는 목록 정보만 저장
                    pass
                out.append({"list": it, "detail": detail, "conditions": cond})
    finally:
        c.close()
    return out


# ── 4.2 한국사회보장정보원 중앙부처 복지서비스 ──
SSIS_NATIONAL = "https://apis.data.go.kr/B554287/NationalWelfareInformationsV001"
LIFE_CODES = ["007", "001"]  # 007 임신·출산, 001 영유아


def fetch_ssis_national(num_rows: int = 500) -> list[dict]:
    if not settings.has_data_go_kr:
        raise CollectorError("DATA_GO_KR_SERVICE_KEY 미설정")
    c = PoliteClient()
    key = settings.data_go_kr_service_key
    out, seen = [], set()
    try:
        for life in LIFE_CODES:
            page = 1
            while True:
                r = c.get(f"{SSIS_NATIONAL}/NationalWelfarelistV001", {
                    "serviceKey": key, "callTp": "L", "pageNo": page, "numOfRows": num_rows, "srchKeyCode": "001", "lifeArray": life})
                items = xml_items(r.text, "servList")
                if not items:
                    break
                for it in items:
                    sid = it.get("servId")
                    if sid in seen:
                        continue
                    seen.add(sid)
                    d = c.get(f"{SSIS_NATIONAL}/NationalWelfaredetailedV001", {"serviceKey": key, "callTp": "D", "servId": sid})
                    det = xml_items(d.text, "wantedDtl")
                    out.append({"list": it, "detail": det[0] if det else {}})
                if len(items) < num_rows:
                    break
                page += 1
    finally:
        c.close()
    return out


# ── 4.3 한국사회보장정보원 지자체 복지서비스 ──
SSIS_LOCAL = "https://apis.data.go.kr/B554287/LocalGovernmentWelfareInformations"


def fetch_ssis_local(ctpv_names: list[str] | None = None, num_rows: int = 500) -> list[dict]:
    if not settings.has_data_go_kr:
        raise CollectorError("DATA_GO_KR_SERVICE_KEY 미설정")
    c = PoliteClient()
    key = settings.data_go_kr_service_key
    out, seen = [], set()
    try:
        for life in LIFE_CODES:
            for ctpv in ctpv_names or [None]:
                page = 1
                while True:
                    params = {"serviceKey": key, "pageNo": page, "numOfRows": num_rows, "lifeArray": life}
                    if ctpv:
                        params["ctpvNm"] = ctpv
                    r = c.get(f"{SSIS_LOCAL}/LcgvWelfarelist", params)
                    items = xml_items(r.text, "servList")
                    if not items:
                        break
                    for it in items:
                        sid = it.get("servId")
                        if sid in seen:
                            continue
                        seen.add(sid)
                        d = c.get(f"{SSIS_LOCAL}/LcgvWelfaredetailed", {"serviceKey": key, "servId": sid})
                        det = xml_items(d.text, "servList") or xml_items(d.text, "wantedDtl")
                        out.append({"list": it, "detail": det[0] if det else {}})
                    if len(items) < num_rows:
                        break
                    page += 1
    finally:
        c.close()
    return out


# ── 4.4 법제처 국가법령정보 공동활용 ──
LAW_SEARCH = "https://www.law.go.kr/DRF/lawSearch.do"
LAW_SERVICE = "https://www.law.go.kr/DRF/lawService.do"
ORDINANCE_QUERIES = ["출산장려", "출산지원", "출산축하", "양육지원", "산후조리", "임산부", "다자녀", "인구정책", "정착지원"]


def search_law(query: str, target: str = "ordin", display: int = 100, page: int = 1) -> list[dict]:
    if not settings.has_law_go_kr:
        raise CollectorError("LAW_GO_KR_OC 미설정")
    c = PoliteClient()
    try:
        r = c.get(LAW_SEARCH, {"OC": settings.law_go_kr_oc, "target": target, "type": "XML", "query": query, "display": display, "page": page})
        tag = {"ordin": "law", "law": "law", "admrul": "admrul"}.get(target, "law")
        return xml_items(r.text, tag)
    finally:
        c.close()


def fetch_law_body(law_id: str, target: str = "ordin") -> tuple[str, dict]:
    """본문 전체 텍스트(조문·부칙·별표)를 평문으로 반환."""
    if not settings.has_law_go_kr:
        raise CollectorError("LAW_GO_KR_OC 미설정")
    from bs4 import BeautifulSoup

    c = PoliteClient()
    try:
        r = c.get(LAW_SERVICE, {"OC": settings.law_go_kr_oc, "target": target, "ID": law_id, "type": "XML"})
        soup = BeautifulSoup(r.text, "xml")
        meta = {}
        for tag in ("자치법규명", "법령명_한글", "지자체기관명", "공포일자", "시행일자"):
            el = soup.find(tag)
            if el:
                meta[tag] = el.get_text(strip=True)
        text = "\n".join(s.strip() for s in soup.stripped_strings)
        return text, meta
    finally:
        c.close()


# ── 4.5 행정표준코드 법정동코드 ──
REGION_CODE_URL = "https://apis.data.go.kr/1741000/StanReginCd/getStanReginCdList"


def fetch_region_codes(locatadd_nm: str, num_rows: int = 1000) -> list[dict]:
    if not settings.has_data_go_kr:
        raise CollectorError("DATA_GO_KR_SERVICE_KEY 미설정")
    c = PoliteClient()
    out = []
    try:
        page = 1
        while True:
            r = c.get(REGION_CODE_URL, {"serviceKey": settings.data_go_kr_service_key, "pageNo": page, "numOfRows": num_rows, "type": "json", "locatadd_nm": locatadd_nm})
            body = r.json()
            rows = []
            for block in body.get("StanReginCd", []):
                if isinstance(block, dict) and "row" in block:
                    rows = block["row"]
            if not rows:
                break
            out += rows
            if len(rows) < num_rows:
                break
            page += 1
    finally:
        c.close()
    return out
