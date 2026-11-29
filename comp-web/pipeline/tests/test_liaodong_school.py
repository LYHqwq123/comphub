from datetime import date
from pathlib import Path
from unittest.mock import Mock

import pytest
import requests

from pipeline.core.date_parser import infer_status, school_dates
from pipeline.sources import base, liaodong_school as school


HTML = (Path(__file__).parent / "fixtures" / "school-list.html").read_text(encoding="utf-8")
TODAY = date(2026, 11, 15)


def test_captured_school_page():
    rows, pagination = school.parse_page(HTML, TODAY)
    assert (pagination.total, pagination.page_size, pagination.current, pagination.pages) == (303, 7, 1, 44)
    assert pagination.url_for(44) == f"{school.HOME}?page=44&title="
    assert len(rows) == 7
    assert rows[0]["id"] == "school:820"
    assert rows[0]["organizer"] == "东北大学"
    assert rows[0]["status"] == "ended"
    blue = rows[1]
    assert blue["url"] == "https://sc.liaodongu.edu.cn/comp/front/comp/info?id=956"
    assert blue["title"] == "第十八届蓝桥杯全国软件和信息技术专业人才大赛"
    assert (blue["year"], blue["startDate"], blue["endDate"], blue["status"]) == (2026, "2026-10-28", "2026-12-17", "ongoing")
    assert blue["scheduleText"] == "比赛时间：2026.10.28 至 2026.12.17"
    assert all(row["registrationDeadline"] is row["registrationDeadlineRaw"] is None for row in rows)


@pytest.mark.parametrize("template", ["https://evil.test/comp/front/comp/list", "//sc.liaodongu.edu.cn:444/comp/front/comp/list", "/login"])
def test_rejects_invalid_pagination_target(template):
    with pytest.raises(base.SourceError, match="翻页地址"):
        school.parse_page(HTML.replace("../comp/list?page=", template + "?page="), TODAY)


def test_fetch_rejects_login_page_and_accepts_verified_empty(monkeypatch):
    monkeypatch.setattr(school, "fetch_bytes", lambda url: "<form>请登录</form>")
    with pytest.raises(base.SourceError):
        school.fetch(TODAY)
    script = "<script>" + HTML.split("<script>")[1]
    monkeypatch.setattr(school, "fetch_bytes", lambda url: script.replace("totalData: 303", "totalData: 0"))
    assert school.fetch(TODAY)[:2] == ([], "ok")


def test_missing_paginator_returns_partial(monkeypatch):
    monkeypatch.setattr(school, "fetch_bytes", lambda url: HTML.split("<script>")[0])
    rows, status, _ = school.fetch(TODAY)
    assert len(rows) == 7
    assert status == "partial"


@pytest.mark.parametrize("issue", ["current", "total", "size", "card_count", "duplicate", None])
def test_fetch_validates_every_page(monkeypatch, issue):
    first = HTML.replace("totalData: 303", "totalData: 14")
    second = first.replace("current : 1", "current : 2").replace("id=", "id=2")
    if issue == "current":
        second = second.replace("current : 2", "current : 1")
    elif issue == "total":
        second = second.replace("totalData: 14", "totalData: 20")
    elif issue == "size":
        second = second.replace("showData: 7", "showData: 8")
    elif issue == "card_count":
        second = second.replace("../comp/info?id=2820", "../comp/list")
    elif issue == "duplicate":
        second = second.replace("../comp/info?id=2820", "../comp/info?id=820")
    monkeypatch.setattr(school, "fetch_bytes", lambda url: first if url == school.HOME else second)
    if issue:
        with pytest.raises(base.SourceError):
            school.fetch(TODAY)
    else:
        rows, status, _ = school.fetch(TODAY)
        assert len(rows) == 14 and status == "ok"


def test_deadline_is_scoped_to_registration_and_respects_invalid_dates():
    fields = school_dates("报名截止：待定 比赛时间：2026.03.01至2026.04.01 主办方：东北大学")
    assert fields["registrationDeadline"] is None
    assert fields["registrationDeadlineRaw"] == "待定"
    assert school_dates("报名时间：2026年2月1日 ～ 2026年2月28日 比赛时间：2026/03/02")["registrationDeadline"] == "2026-02-28"
    assert school_dates("报名截止：2026-02-30 比赛时间：2026-03-02")["registrationDeadline"] is None
    assert school_dates("报名时间：2026年2月1日 比赛时间：2026年2月28日")["registrationDeadline"] is None


def test_organizer_text_without_css_and_non_detail_links():
    card = '<li><a href="../comp/info?id=5"><h3>数学建模竞赛</h3></a><p>主办方：东北大学</p></li>'
    extra = '<a href="https://sc.liaodongu.edu.cn.evil.test/comp/front/comp/info?id=6">另一项竞赛</a>'
    rows, _ = school.parse_page(card + extra, TODAY)
    assert [r["organizer"] for r in rows] == ["东北大学"]


@pytest.mark.parametrize(("raw", "expected"), [("", "unknown"), ("报名中", "ongoing"), ("已截止", "ended"), ("未开始", "upcoming")])
def test_explicit_status_without_dates(raw, expected):
    assert infer_status(TODAY, None, None, raw) == expected


def test_transport_timeout_and_exponential_retries(monkeypatch):
    request = Mock(side_effect=requests.Timeout())
    sleep = Mock()
    monkeypatch.setattr(base.requests, "get", request)
    monkeypatch.setattr(base.time, "sleep", sleep)
    with pytest.raises(base.SourceError):
        base.fetch_bytes(school.HOME)
    assert [item.kwargs["timeout"] for item in request.call_args_list] == [15, 15, 15]
    assert [item.args[0] for item in sleep.call_args_list] == [1, 2]
