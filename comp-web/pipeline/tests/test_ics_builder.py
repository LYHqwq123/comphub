from datetime import date, datetime, timedelta, timezone

from pipeline.core.ics_builder import build_ics


# At this instant the date in Shanghai is already November 29.
NOW = datetime(2026, 11, 28, 20, tzinfo=timezone.utc)


def competition(**fields):
    return {
        "id": "school:123", "title": "数学建模竞赛", "organizer": "组委会",
        "url": "https://school.test/info?id=123", "categories": ["math_modeling"],
        "tier": "school", "startDate": "2026-12-10", "endDate": "2026-12-12",
        "registrationDeadline": "2026-11-30", **fields,
    }


def unfold(data):
    return data.replace(b"\r\n ", b"").decode("utf-8")


def test_crlf_byte_folding_and_text_escape():
    row = competition(title="数模创新🏆" * 20 + "\\team,甲;乙\r\n附注")
    data = build_ics([row], NOW)
    assert data.endswith(b"END:VCALENDAR\r\n")
    assert b"\r\n " in data
    for physical_line in data.split(b"\r\n"):
        assert len(physical_line) <= 75
        assert b"\n" not in physical_line and b"\r" not in physical_line
        physical_line.decode("utf-8")  # no broken multibyte characters
    lines = unfold(data).split("\r\n")
    expected_title = "数模创新🏆" * 20 + r"\\team\,甲\;乙\n附注"
    assert f"SUMMARY:[比赛] {expected_title}" in lines
    assert lines[:5] == [
        "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CompHub//Competition Calendar//ZH",
        "X-WR-CALNAME:高校竞赛日历", "X-WR-TIMEZONE:Asia/Shanghai",
    ]


def test_events_exclusive_end_date_descriptions_and_alarms():
    data = unfold(build_ics([competition()], NOW))
    _, deadline, event = data.split("BEGIN:VEVENT\r\n")
    assert "DTSTART;VALUE=DATE:20261130\r\nDTEND;VALUE=DATE:20261201" in deadline
    assert "DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261213" in event
    assert "SUMMARY:[报名截止] 数学建模竞赛" in deadline
    assert deadline.count("BEGIN:VALARM") == deadline.count("END:VALARM") == 2
    assert "TRIGGER:-P3D\r\n" in deadline and "TRIGGER:-P1D\r\n" in deadline
    assert "VALARM" not in event
    for item in (deadline, event):
        assert "DTSTAMP:20261128T200000Z\r\n" in item
        assert (r"DESCRIPTION:主办方：组委会\n参考级别：校级赛事\n学科：数学建模\n详情：https://school.test/info?id=123"
                in item)
        assert "URL:https://school.test/info?id=123\r\n" in item


def test_uid_is_stable_across_fetches_and_title_changes():
    first = build_ics([competition()], NOW)
    second = build_ics([competition(title="正式通知")], NOW + timedelta(days=1))
    expected = [b"UID:school:123-deadline@comphub", b"UID:school:123-event@comphub"]
    for data in (first, second):
        assert [line for line in data.split(b"\r\n") if line.startswith(b"UID:")] == expected


def test_cutoff_uses_shanghai_day_and_keeps_boundary():
    cutoff = date(2026, 11, 29) - timedelta(days=180)
    old = (cutoff - timedelta(days=1)).isoformat()
    rows = [
        competition(id="school:keep", registrationDeadline=None, startDate=old, endDate=cutoff.isoformat()),
        competition(id="school:old", registrationDeadline=None, startDate=old, endDate=old),
        competition(id="school:deadline", registrationDeadline=old, startDate=None, endDate=None, status="ended"),
    ]
    data = unfold(build_ics(rows, NOW))
    assert data.count("BEGIN:VEVENT") == 1
    assert "UID:school:keep-event@comphub" in data


def test_template_months_and_end_date_alone_do_not_create_events():
    undated = competition(startDate=None, registrationDeadline=None,
                          typicalEventMonths=[9], typicalSignupMonths=[8])
    assert b"BEGIN:VEVENT" not in build_ics([undated], NOW)


def test_missing_end_with_known_start_creates_one_day_event():
    data = unfold(build_ics([competition(endDate=None, registrationDeadline=None)], NOW))
    assert data.count("BEGIN:VEVENT") == 1
    assert "DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211" in data
