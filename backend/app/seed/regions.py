"""초기 행정구역 시드.

시·도와 관심 시·군·구 코드는 법정동코드 체계를 따른다. 읍·면·동 코드(code_verified=False)는
행정표준코드 API 동기화(/api/collect/region_codes) 후 실제 코드로 교체·검증해야 한다.
"""

# (code, name, level, parent_code, is_autonomous_gu, single_tier, code_verified)
SIDO = [
    ("1100000000", "서울특별시"), ("2600000000", "부산광역시"), ("2700000000", "대구광역시"),
    ("2800000000", "인천광역시"), ("2900000000", "광주광역시"), ("3000000000", "대전광역시"),
    ("3100000000", "울산광역시"), ("3611000000", "세종특별자치시"), ("4100000000", "경기도"),
    ("4300000000", "충청북도"), ("4400000000", "충청남도"), ("4600000000", "전라남도"),
    ("4700000000", "경상북도"), ("4800000000", "경상남도"), ("5000000000", "제주특별자치도"),
    ("5100000000", "강원특별자치도"), ("5200000000", "전북특별자치도"),
]

LOWER = [
    ("3011000000", "동구", "sigungu", "3000000000", True, True),
    ("3014000000", "중구", "sigungu", "3000000000", True, True),
    ("3017000000", "서구", "sigungu", "3000000000", True, True),
    ("3020000000", "유성구", "sigungu", "3000000000", True, True),
    ("3023000000", "대덕구", "sigungu", "3000000000", True, True),
    ("4415000000", "공주시", "sigungu", "4400000000", None, True),
    ("4479000000", "청양군", "sigungu", "4400000000", None, True),
    ("4311000000", "청주시", "sigungu", "4300000000", None, True),
    ("4311300000", "흥덕구", "gu", "4311000000", False, True),
    ("4311325300", "오송읍", "emd", "4311300000", None, False),
    ("4373000000", "옥천군", "sigungu", "4300000000", None, True),
    ("4376000000", "괴산군", "sigungu", "4300000000", None, True),
    ("4113000000", "성남시", "sigungu", "4100000000", None, True),
    ("4113500000", "분당구", "gu", "4113000000", False, True),
    ("4113510300", "정자동", "emd", "4113500000", None, False),
    ("4146000000", "용인시", "sigungu", "4100000000", None, True),
    ("3171000000", "울주군", "sigungu", "3100000000", None, True),
    ("3171025600", "삼남읍", "emd", "3171000000", None, False),
]


def region_rows() -> list[dict]:
    rows = []
    for code, name in SIDO:
        rows.append(dict(code=code, name=name, full_name=name, level="sido", parent_code=None,
                         is_autonomous_gu=None, single_tier=code in ("3611000000", "5000000000"), code_verified=True))
    names = {c: n for c, n in SIDO}
    for code, name, level, parent, auto, verified in LOWER:
        full = f"{names[parent]} {name}"
        names[code] = full
        rows.append(dict(code=code, name=name, full_name=full, level=level, parent_code=parent,
                         is_autonomous_gu=auto, single_tier=False, code_verified=verified))
    return rows
