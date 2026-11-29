"""Build an RFC 5545 subscription from published dates in competitions.json."""

from collections.abc import Iterator
from datetime import date, datetime, timedelta, timezone
import re
from zoneinfo import ZoneInfo

TIER_NAMES = {
    "national_a_ref": "国内A类(参考)", "national_b_ref": "国内B类(参考)",
    "provincial": "省级赛事", "school": "校级赛事", "unclassified": "未分级",
}
CATEGORY_NAMES = {
    "math_modeling": "数学建模", "electronics": "电子 / 电赛", "software_algo": "软件与算法",
    "robotics_mech": "机器人 / 机械", "innovation_startup": "创新创业", "design_art": "设计艺术",
    "business_lang": "经管 / 外语", "other": "其他",
}


def _text(value: str) -> str:
    value = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", "", value)
    value = value.replace("\\", "\\\\").replace(",", "\\,").replace(";", "\\;")
    return re.sub(r"\r\n?|\n", lambda _: "\\n", value)


def _fold(line: str) -> Iterator[bytes]:
    """Continuation space counts toward 75 octets. Keep each UTF-8 character intact."""
    part = bytearray()
    for char in line:
        encoded = char.encode("utf-8")
        if len(part) + len(encoded) > 75:
            yield bytes(part)
            part = bytearray(b" ")
        part.extend(encoded)
    yield bytes(part)


def _event(row: dict, start: date, end: date, stamp: str, *, deadline: bool) -> Iterator[str]:
    kind, label = ("deadline", "报名截止") if deadline else ("event", "比赛")
    summary = _text(f"[{label}] {row['title']}")
    categories = "、".join(CATEGORY_NAMES[category] for category in row["categories"])
    description = "\n".join((
        f"主办方：{row.get('organizer') or '未公布'}",
        f"参考级别：{TIER_NAMES[row['tier']]}",
        f"学科：{categories}",
        f"详情：{row['url']}",
    ))
    yield from (
        "BEGIN:VEVENT",
        f"UID:{_text(row['id'])}-{kind}@comphub",
        f"DTSTAMP:{stamp}",
        f"DTSTART;VALUE=DATE:{start:%Y%m%d}",
        f"DTEND;VALUE=DATE:{end + timedelta(days=1):%Y%m%d}",
        f"SUMMARY:{summary}",
        f"DESCRIPTION:{_text(description)}",
        f"URL:{row['url']}",
    )
    if deadline:
        for days in (3, 1):
            yield from (
                "BEGIN:VALARM", "ACTION:DISPLAY", f"TRIGGER:-P{days}D",
                f"DESCRIPTION:{summary}", "END:VALARM",
            )
    yield "END:VEVENT"


def build_ics(competitions: list[dict], generated_at: datetime) -> bytes:
    if generated_at.utcoffset() is None:
        raise ValueError("generated_at requires a timezone")
    cutoff = generated_at.astimezone(ZoneInfo("Asia/Shanghai")).date() - timedelta(days=180)
    stamp = generated_at.astimezone(timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    lines = [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CompHub//Competition Calendar//ZH",
        "X-WR-CALNAME:高校竞赛日历", "X-WR-TIMEZONE:Asia/Shanghai",
    ]
    for row in sorted(competitions, key=lambda r: r["id"]):
        start = date.fromisoformat(row["startDate"]) if row.get("startDate") else None
        end = date.fromisoformat(row["endDate"]) if row.get("endDate") else None
        deadline = date.fromisoformat(row["registrationDeadline"]) if row.get("registrationDeadline") else None
        if not (start or deadline):
            continue
        last_date = end
        if not last_date and row.get("status") == "ended":
            last_date = max(d for d in (start, deadline) if d)
        if last_date and last_date < cutoff:
            continue
        if deadline:
            lines.extend(_event(row, deadline, deadline, stamp, deadline=True))
        if start:
            lines.extend(_event(row, start, end or start, stamp, deadline=False))
    lines.append("END:VCALENDAR")
    return b"".join(part + b"\r\n" for line in lines for part in _fold(line))
