from dataclasses import dataclass
from datetime import date


@dataclass(frozen=True)
class Stay:
    region_code: str
    start: date
    end: date | None = None  # 전출일(미포함). None = 분석 종료까지 거주


def is_within(code: str, scope: str, parents: dict[str, str | None]) -> bool:
    """code 가 scope 와 같거나 scope 의 하위 행정구역인지."""
    seen = 0
    cur: str | None = code
    while cur is not None and seen < 10:
        if cur == scope:
            return True
        cur = parents.get(cur)
        seen += 1
    return False


def stay_at(stays: list[Stay], d: date) -> Stay | None:
    for s in stays:
        if s.start <= d and (s.end is None or d < s.end):
            return s
    return None


def continuous_in_scope(stays: list[Stay], scope: str, d: date, parents: dict[str, str | None]) -> tuple[date, date | None] | None:
    """d 시점에 scope 안에 살고 있다면, scope 안에서 끊김 없이 거주한 구간 (시작, 종료) 을 반환.

    같은 시·군·구 안에서 동만 옮긴 경우처럼 상위 행정구역 기준으로는 거주가 연속된다.
    """
    ordered = sorted(stays, key=lambda s: s.start)
    idx = None
    for i, s in enumerate(ordered):
        if s.start <= d and (s.end is None or d < s.end) and is_within(s.region_code, scope, parents):
            idx = i
            break
    if idx is None:
        return None
    start = ordered[idx].start
    i = idx
    while i > 0 and ordered[i - 1].end == ordered[i].start and is_within(ordered[i - 1].region_code, scope, parents):
        i -= 1
        start = ordered[i].start
    end = ordered[idx].end
    j = idx
    while end is not None and j + 1 < len(ordered) and ordered[j + 1].start == end and is_within(ordered[j + 1].region_code, scope, parents):
        j += 1
        end = ordered[j].end
    return start, end
