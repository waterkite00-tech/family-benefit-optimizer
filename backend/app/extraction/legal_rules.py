"""조례·공고 원문에서 거주·지급 요건을 추출(정규식 기반).

추출되지 않은 항목은 None 으로 남겨 엔진이 '판단불가'로 처리하게 한다(추정 금지).
각 값에는 근거 문장(evidence)을 함께 남긴다.
"""

import re

NUM = r"(\d+|[일이삼사오육칠팔구십]+)"
KNUM = {"일": 1, "이": 2, "삼": 3, "사": 4, "오": 5, "육": 6, "칠": 7, "팔": 8, "구": 9, "십": 10}


def _n(s: str) -> int:
    if s.isdigit():
        return int(s)
    if s == "십":
        return 10
    if s.startswith("십"):
        return 10 + KNUM.get(s[1:], 0)
    if "십" in s:
        a, b = s.split("십")
        return KNUM.get(a, 1) * 10 + (KNUM.get(b, 0) if b else 0)
    return KNUM.get(s, 0)


def _months(num: str, unit: str) -> int:
    return _n(num) * (12 if unit.startswith("년") else 1)


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.다])\s+|\n", text) if s.strip()]


def extract_rules(text: str) -> dict:
    res: dict = {"residency": {}, "benefit": {}, "evidence": {}, "method": "regex"}
    R, E = res["residency"], res["evidence"]
    for s in _sentences(text):
        # 최소 거주기간: "출생일 기준 6개월 이상 ... 주민등록", "1년 이상 거주"
        m = re.search(rf"{NUM}\s*(개월|년)\s*이상.{{0,30}}(주민등록|거주)", s) or re.search(rf"(주민등록|거주).{{0,30}}{NUM}\s*(개월|년)\s*이상", s)
        if m and "min_months_before_anchor" not in R:
            g = [x for x in m.groups() if x]
            num = next(x for x in g if re.fullmatch(r"\d+|[일이삼사오육칠팔구십]+", x))
            unit = next(x for x in g if x in ("개월", "년"))
            R["min_months_before_anchor"] = _months(num, unit)
            E["min_months_before_anchor"] = s
            if "출생일" in s or "출생" in s:
                R["anchor"] = "birth"
            elif "신청일" in s:
                R["anchor"] = "application"
        if re.search(r"부모\s*(모두|양쪽)|부\s*및\s*모|부모가\s*모두", s) and ("주민등록" in s or "거주" in s):
            R["who"], E["who"] = "both", s
        elif re.search(r"부\s*또는\s*모|부모\s*중\s*(1인|한\s*명|어느)", s) and ("주민등록" in s or "거주" in s):
            R.setdefault("who", "either")
            E.setdefault("who", s)
        elif re.search(r"(산모|모|어머니)(가|의)?\s*.{0,10}(주민등록|거주)", s) and "who" not in R:
            R["who"], E["who"] = "mother", s
        m = re.search(rf"출생일?(로부터|부터)?\s*{NUM}\s*(개월|년|일)\s*이내.{{0,15}}신청", s)
        if m:
            unit = m.group(3)
            months = _n(m.group(2)) // 30 if unit == "일" else _months(m.group(2), unit)
            R["application_deadline_months"], E["application_deadline_months"] = max(months, 0), s
        if re.search(r"전출.{0,20}(지급\s*(을)?\s*중(단|지)|지급하지\s*아니)", s):
            R["stop_on_move"], E["stop_on_move"] = True, s
        if re.search(r"전출.{0,20}(계속\s*지급|지급\s*한다)", s) and "stop_on_move" not in R:
            R["stop_on_move"], E["stop_on_move"] = False, s
        m = re.search(rf"{NUM}\s*(개월|년)\s*(이내|미만).{{0,20}}전출.{{0,30}}(환수|반환)", s) or re.search(rf"전출.{{0,30}}{NUM}\s*(개월|년)\s*(이내|미만).{{0,20}}(환수|반환)", s)
        if m:
            g = [x for x in m.groups() if x]
            num = next(x for x in g if re.fullmatch(r"\d+|[일이삼사오육칠팔구십]+", x))
            unit = next(x for x in g if x in ("개월", "년"))
            R["clawback_if_moved_within_months"], E["clawback_if_moved_within_months"] = _months(num, unit), s
        elif re.search(r"(환수|반환)", s) and "전출" in s and "clawback_if_moved_within_months" not in R:
            E["clawback_unparsed"] = s
        if re.search(r"(출생\s*후|사후).{0,20}(거주\s*기간|요건).{0,20}(충족|채운)", s):
            R["post_fulfillment_allowed"], E["post_fulfillment_allowed"] = True, s
            m = re.search(rf"{NUM}\s*(개월|년)\s*이내", s)
            if m:
                R["post_fulfillment_deadline_months"] = _months(m.group(1), m.group(2))
        if re.search(r"분할\s*지급|나누어\s*지급|연차별", s):
            res["benefit"]["installment_hint"] = s
        amounts = re.findall(r"(\d[\d,]*)\s*만\s*원", s)
        if amounts and ("첫째" in s or "둘째" in s or "셋째" in s or "지원" in s or "지급" in s):
            res["benefit"].setdefault("amount_mentions", []).append({"text": s, "amounts_krw": [int(a.replace(",", "")) * 10_000 for a in amounts]})
        m = re.search(r"(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*(이후|부터)\s*출생", s)
        if m:
            res.setdefault("eligibility", {})["child_born_from"] = f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}"
            E["child_born_from"] = s
    # 값이 하나라도 확인되면 사후충족 불허를 '명시'로 보지 않음 → None 유지
    return res
