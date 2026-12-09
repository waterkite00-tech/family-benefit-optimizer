import calendar
from datetime import date, timedelta


def add_months(d: date, n: int) -> date:
    y, m = divmod(d.month - 1 + n, 12)
    y += d.year
    m += 1
    return date(y, m, min(d.day, calendar.monthrange(y, m)[1]))


def months_between(a: date, b: date) -> int:
    """a → b 사이의 '만' 개월 수(b < a 이면 음수)."""
    if b < a:
        return -months_between(b, a)
    m = (b.year - a.year) * 12 + (b.month - a.month)
    if b.day < a.day:
        m -= 1
    return m


def first_of_month(d: date) -> date:
    return d.replace(day=1)


def month_key(d: date) -> str:
    return f"{d.year:04d}-{d.month:02d}"


def pregnancy_start(due: date) -> date:
    return due - timedelta(days=280)


def pregnancy_confirm(due: date) -> date:
    """임신 확인(진료비 바우처 신청 가능) 시점: 임신 6주 차로 가정."""
    return pregnancy_start(due) + timedelta(weeks=6)
