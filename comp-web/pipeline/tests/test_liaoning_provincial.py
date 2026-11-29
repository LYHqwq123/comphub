from datetime import date
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import pytest

from pipeline.sources import liaoning_provincial as province
from pipeline.sources.base import SourceError


BODY = (Path(__file__).parent / "fixtures" / "provincial-query-ongoing.json").read_bytes()


@pytest.mark.parametrize(("today", "status"), [
    (date(2026, 11, 7), "upcoming"), (date(2026, 11, 8), "ongoing"), (date(2026, 11, 14), "ongoing"), (date(2026, 11, 15), "ended")
])
def test_captured_page_rows_and_status(today, status):
    rows, total = province.parse_page(BODY, today)
    assert total == 90 and len(rows) == 3
    first = rows[0]
    assert first["title"] == "2026年第一届辽宁省大学生外语综合技能创新挑战赛"
    assert first["id"] == "provincial:178860d2256a6b34d3f2b4b5b9a9b2bd"
    assert first["url"] == "https://cxcy.upln.cn/match/details?comId=178860d2256a6b34d3f2b4b5b9a9b2bd"
    assert (first["startDate"], first["endDate"], first["status"]) == ("2026-11-08", "2026-11-14", status)
    assert first["scheduleText"] == "比赛时间：2026-11-08 00:00:00 至 2026-11-14 23:59:59"
    assert first["registrationDeadline"] is first["registrationDeadlineRaw"] is None


@pytest.mark.parametrize("response", [
    {"success": False, "code": 401, "message": "请先登录"},
    {"success": "false", "result": {"records": [], "total": 0}},
    {"success": True, "code": 401, "result": {"records": [], "total": 0}},
    {"success": True, "result": {"data": []}},
    {"success": True, "result": {"records": []}},
    {"success": True, "result": {"records": [], "total": True}},
    {"success": True, "result": {"records": [{}], "total": 0}},
    {"success": True, "result": {"records": [{}], "total": 1}},
])
def test_api_failure_cannot_look_like_empty_success(response):
    with pytest.raises(SourceError):
        province.parse_page(json.dumps(response), date(2026, 6, 1))


@pytest.mark.parametrize(("month", "years"), [(1, [2025, 2026]), (2, [2025, 2026]), (3, [2026]), (6, [2026]), (10, [2026]), (11, [2026, 2027]), (12, [2026, 2027])])
def test_year_window(month, years):
    assert province.query_years(date(2026, month, 1)) == years


def json_page(rows, total, current):
    return json.dumps({"success": True, "result": {"records": rows, "total": total, "current": current}})


@pytest.mark.parametrize("next_year_empty", [True, False])
def test_fetch_queries_all_pages_and_deduplicates_years(monkeypatch, next_year_empty):
    calls = []
    def response(url):
        params = parse_qs(urlsplit(url).query)
        year, number = int(params.pop("year")[0]), int(params.pop("pageNo")[0])
        assert url.startswith(province.ENDPOINT + "?")
        assert params == {"code": ["3"], "pageSize": ["50"], "column": ["createTime"], "order": ["desc"]}
        calls.append((year, number))
        if year == 2026:
            records = [{"id": str(i), "name": "2026年数学建模竞赛", "year": "2026"} for i in range(51)]
            return json_page(records[:50] if number == 1 else records[50:], 51, number)
        next_rows = [] if next_year_empty else [{"id": "50", "name": "数学建模竞赛", "year": "2027"}]
        return json_page(next_rows, len(next_rows), number)

    monkeypatch.setattr(province, "fetch_bytes", response)
    rows, status, _ = province.fetch(date(2026, 12, 1))
    assert calls == [(2026, 1), (2026, 2), (2027, 1)]
    assert len(rows) == 51 and status == "ok"
    assert rows[-1]["title"] == "2026年数学建模竞赛"


@pytest.mark.parametrize("problem", ["no_progress", "total_changed", "wrong_page", "missing_page"])
def test_incomplete_pagination_raises(monkeypatch, problem):
    first = json_page([{"id": "x", "name": "数学建模竞赛"}], 2, 1)
    second = {
        "no_progress": json_page([{"id": "x", "name": "数学建模竞赛"}], 2, 2),
        "total_changed": json_page([{"id": "y", "name": "数学建模竞赛"}], 3, 2),
        "wrong_page": first, "missing_page": json_page([], 2, 2),
    }[problem]
    responses = iter([first, second])
    monkeypatch.setattr(province, "fetch_bytes", lambda url: next(responses))
    with pytest.raises(SourceError):
        province.fetch(date(2026, 6, 1))
