"""Dates in the two feeds are civil dates in Asia/Shanghai."""

from datetime import date
import re


DATE_TOKEN = r"(?<!\d)(20\d{2})[-./年](\d{1,2})[-./月](\d{1,2})(?!\d)日?(?:[ T]\d{1,2}:\d{2}(?::\d{2})?)?"
DATE = re.compile(DATE_TOKEN)
YEAR = re.compile(r"20\d{2}")
FIELD = re.compile(r"比赛时间|报名时间|报名(?:截止|结束)|注册(?:截止|结束)|主办方|主办单位|二维码")


def iso_date(raw: str | None) -> str | None:
    match = DATE.fullmatch(raw.strip()) if raw else None
    if match:
        try:
            return date(*map(int, match.groups())).isoformat()
        except ValueError:
            pass
    return None


def infer_status(today: date, start: str | None, end: str | None, text: str = "") -> str:
    current = today.isoformat()
    if end and end < current:
        return "ended"
    if re.search(r"报名结束|已截止|已结束", text):
        return "ended"
    if re.search(r"报名进行中|正在报名|报名中|进行中", text):
        return "ongoing"
    if start and start > current:
        return "upcoming"
    if start and end:
        return "ongoing"
    if re.search(r"未开始|即将开始", text):
        return "upcoming"
    return "unknown"


def field_text(text: str, marker: str) -> str | None:
    """A missing deadline must never consume a date from the next field."""
    match = re.search(marker + r"\s*[:：]?\s*", text)
    if match:
        return FIELD.split(text[match.end():], maxsplit=1)[0].strip() or None
    return None


def school_dates(text: str) -> dict:
    schedule = field_text(text, r"比赛时间")
    times = [match[0] for match in DATE.finditer(schedule or "")][:2]
    deadline = field_text(text, r"(?:报名|注册)(?:截止|结束)(?:时间|日期)?")
    raw = DATE.search(deadline or "")
    if not raw:
        signup = field_text(text, r"报名时间") or ""
        dates = list(DATE.finditer(signup))
        if len(dates) == 2 and re.fullmatch(r"\s*(?:至|到|—+|-+|~|～)\s*", signup[dates[0].end():dates[1].start()]):
            raw = dates[1]
    return {
        "startDate": iso_date(times[0]) if times else None,
        "endDate": iso_date(times[1]) if len(times) == 2 else None,
        "scheduleText": f"比赛时间：{' 至 '.join(times) if times else schedule}" if schedule else None,
        "registrationDeadline": iso_date(raw[0]) if raw else None,
        "registrationDeadlineRaw": raw[0] if raw else deadline,
    }


def competition_year(title: str, dates: dict) -> int | None:
    title_year = YEAR.search(title)
    if title_year:
        return int(title_year[0])
    for key in ("startDate", "endDate", "registrationDeadline"):
        if dates.get(key):
            return int(dates[key][:4])
    return None
