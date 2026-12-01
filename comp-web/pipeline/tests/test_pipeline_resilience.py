from datetime import date, datetime
import json
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from pipeline import build_data, validate
from pipeline.sources import liaodong_school as school
from pipeline.sources import liaoning_provincial as province
from pipeline.sources.base import SourceError

SHANGHAI = ZoneInfo("Asia/Shanghai")
FIXTURES = Path(__file__).parent / "fixtures"
SCHOOL_HTML = (FIXTURES / "school-list.html").read_text(encoding="utf-8")
PROVINCE_JSON = (FIXTURES / "provincial-query-ongoing.json").read_bytes()


def _fixture_school_fetch(today: date):
    rows, _ = school.parse_page(SCHOOL_HTML, today)
    return rows, "ok", f"已同步 {len(rows)} 项测试校赛"


def _fixture_province_fetch(today: date):
    rows, _ = province.parse_page(PROVINCE_JSON, today)
    return rows, "ok", f"已同步 {len(rows)} 项测试省赛"


def _registry(school_fn=_fixture_school_fetch, province_fn=_fixture_province_fetch):
    return {
        "liaodong_school": (school.SOURCE, school_fn),
        "liaoning_provincial": (province.SOURCE, province_fn),
    }


def test_full_build_matches_contract_and_computes_dual_and_catalog_links(tmp_path):
    out = tmp_path / "data"
    now = datetime(2026, 11, 15, 8, 0, tzinfo=SHANGHAI)

    meta = build_data.build_snapshot(out, now=now, registry=_registry())
    validated = validate.validate_directory(out)
    assert validated == meta
    assert meta["counts"]["total"] == 10
    assert meta["counts"]["dualMatches"] == 1
    assert meta["counts"]["whitelistMatched"] == 4

    listing = json.loads((out / "competitions.json").read_text(encoding="utf-8"))
    catalog = json.loads((out / "catalog.json").read_text(encoding="utf-8"))
    by_catalog = {item["id"]: item for item in catalog["items"]}

    assert by_catalog["lanqiao"]["matchedCompetitionIds"] == ["school:956"]
    assert by_catalog["huacan"]["matchedCompetitionIds"] == [
        "provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1",
        "school:957",
    ]
    assert len(listing["dualMatches"]) == 1
    assert listing["dualMatches"][0]["id"] == "school:957__provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1"
    assert (out / "calendar.ics").read_bytes().startswith(b"BEGIN:VCALENDAR\r\n")


def test_single_source_failure_falls_back_to_previous_cache_and_preserves_first_seen(tmp_path):
    out = tmp_path / "data"
    first_time = datetime(2026, 11, 15, 8, 0, tzinfo=SHANGHAI)
    second_time = datetime(2026, 11, 16, 8, 0, tzinfo=SHANGHAI)

    build_data.build_snapshot(out, now=first_time, registry=_registry())

    def failing_school(_today: date):
        raise SourceError("连接超时")

    def province_with_extra(today: date):
        rows, status, message = _fixture_province_fetch(today)
        extra = {
            **rows[0],
            "id": "provincial:new-2026",
            "title": "2026年辽宁省全国大学生数学建模竞赛",
            "url": "https://cxcy.upln.cn/match/details?comId=new-2026",
            "startDate": "2026-12-01",
            "endDate": "2026-12-03",
            "status": "upcoming",
        }
        return rows + [extra], status, message

    meta = build_data.build_snapshot(
        out,
        prev_path=out / "competitions.json",
        now=second_time,
        registry=_registry(school_fn=failing_school, province_fn=province_with_extra),
    )
    validate.validate_directory(out)

    sources = {s["id"]: s for s in meta["sources"]}
    assert sources["liaodong_school"]["status"] == "fallback_cached"
    assert sources["liaodong_school"]["degradedFromCache"] is True
    assert sources["liaodong_school"]["count"] == 7
    assert sources["liaodong_school"]["fetchedAt"] == first_time.isoformat()
    assert sources["liaoning_provincial"]["status"] == "ok"
    assert sources["liaoning_provincial"]["degradedFromCache"] is False
    assert sources["liaoning_provincial"]["count"] == 4

    listing = json.loads((out / "competitions.json").read_text(encoding="utf-8"))
    by_id = {row["id"]: row for row in listing["competitions"]}
    # Existing items keep their original firstSeenAt across runs
    assert by_id["school:956"]["firstSeenAt"] == first_time.isoformat()
    assert by_id["provincial:fa8ad98b07c786f3fdccaa4fc7c9a7e1"]["firstSeenAt"] == first_time.isoformat()
    # Newly discovered item receives second_time
    assert by_id["provincial:new-2026"]["firstSeenAt"] == second_time.isoformat()


def test_source_failure_without_cache_marks_error_while_other_source_publishes(tmp_path):
    out = tmp_path / "data"
    now = datetime(2026, 11, 15, 8, 0, tzinfo=SHANGHAI)

    def failing_school(_today: date):
        raise SourceError("HTTP 503")

    meta = build_data.build_snapshot(
        out,
        now=now,
        registry=_registry(school_fn=failing_school),
    )
    validate.validate_directory(out)

    sources = {s["id"]: s for s in meta["sources"]}
    assert sources["liaodong_school"]["status"] == "error"
    assert sources["liaodong_school"]["count"] == 0
    assert sources["liaodong_school"]["degradedFromCache"] is False
    assert sources["liaoning_provincial"]["status"] == "ok"
    assert sources["liaoning_provincial"]["count"] == 3
    assert meta["counts"]["total"] == 3


def test_partial_source_selection_preserves_unselected_cached_source(tmp_path):
    out = tmp_path / "data"
    t1 = datetime(2026, 11, 15, 8, 0, tzinfo=SHANGHAI)
    t2 = datetime(2026, 11, 16, 8, 0, tzinfo=SHANGHAI)

    build_data.build_snapshot(out, now=t1, registry=_registry())

    def must_not_call(_today: date):
        pytest.fail("Unselected source should not be fetched")

    meta = build_data.build_snapshot(
        out,
        prev_path=out / "competitions.json",
        sources_arg="liaodong_school",
        now=t2,
        registry=_registry(province_fn=must_not_call),
    )
    validate.validate_directory(out)
    sources = {s["id"]: s for s in meta["sources"]}
    assert sources["liaodong_school"]["status"] == "ok"
    assert sources["liaoning_provincial"]["status"] == "fallback_cached"
    assert sources["liaoning_provincial"]["count"] == 3


def test_overrides_and_reversed_dates_and_corrupt_prev_are_handled_safely(tmp_path):
    out = tmp_path / "data"
    data_dir = tmp_path / "refdata"
    data_dir.mkdir()
    orig_data = Path(__file__).resolve().parents[2] / "data"
    (data_dir / "whitelist_catalog.json").write_text(
        (orig_data / "whitelist_catalog.json").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    (data_dir / "school_tier_overrides.json").write_text(
        json.dumps({"lanqiao": "national_b_ref"}),
        encoding="utf-8",
    )

    corrupt_prev = tmp_path / "corrupt.json"
    corrupt_prev.write_text("{not valid json", encoding="utf-8")

    def dirty_school(today: date):
        rows, status, msg = _fixture_school_fetch(today)
        rows[0]["startDate"] = "2026-12-20"
        rows[0]["endDate"] = "2026-12-01"  # Reversed upstream typo
        return rows, status, msg

    now = datetime(2026, 11, 15, 8, 0, tzinfo=SHANGHAI)
    build_data.build_snapshot(
        out,
        prev_path=corrupt_prev,
        data_dir=data_dir,
        now=now,
        registry=_registry(school_fn=dirty_school),
    )
    validate.validate_directory(out)

    listing = json.loads((out / "competitions.json").read_text(encoding="utf-8"))
    catalog = json.loads((out / "catalog.json").read_text(encoding="utf-8"))
    by_id = {row["id"]: row for row in listing["competitions"]}
    by_cat = {item["id"]: item for item in catalog["items"]}

    assert by_id["school:956"]["tier"] == "national_b_ref"
    assert by_cat["lanqiao"]["referenceTier"] == "national_b_ref"
    assert by_id["school:820"]["endDate"] is None
    assert by_id["school:820"]["status"] == "upcoming"


def test_unknown_source_argument_raises_value_error(tmp_path):
    with pytest.raises(ValueError, match="未知数据源"):
        build_data.build_snapshot(tmp_path / "data", sources_arg="nonexistent_source")


def test_legacy_tls_adapter_keeps_full_certificate_verification():
    import ssl
    from pipeline.sources.base import _LegacyTlsAdapter

    ctx = _LegacyTlsAdapter()._create_ssl_context()
    assert ctx.verify_mode == ssl.CERT_REQUIRED
    assert ctx.check_hostname is True
    assert bool(ctx.options & getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4))


def test_mobile_provincial_snapshot_is_adopted_when_fresh_and_ignored_when_corrupt(tmp_path):
    out = tmp_path / "data"
    t1 = datetime(2026, 11, 15, 8, 0, tzinfo=SHANGHAI)
    t2 = datetime(2026, 11, 16, 9, 0, tzinfo=SHANGHAI)

    build_data.build_snapshot(out, now=t1, registry=_registry())

    snap_path = tmp_path / "provincial_snapshot.json"
    prov_rows, _, _ = _fixture_province_fetch(t2.date())
    snap_path.write_text(
        json.dumps({
            "schemaVersion": "1.0",
            "sourceId": "liaoning_provincial",
            "fetchedAt": t2.isoformat(),
            "count": len(prov_rows),
            "competitions": prov_rows,
        }, ensure_ascii=False),
        encoding="utf-8",
    )

    def must_not_call(_today: date):
        pytest.fail("Unselected provincial source should not be fetched")

    meta = build_data.build_snapshot(
        out,
        prev_path=out / "competitions.json",
        sources_arg="liaodong_school",
        now=t2,
        registry=_registry(province_fn=must_not_call),
        provincial_snapshot_path=snap_path,
    )
    validate.validate_directory(out)
    sources = {s["id"]: s for s in meta["sources"]}
    assert sources["liaoning_provincial"]["status"] == "ok"
    assert sources["liaoning_provincial"]["degradedFromCache"] is False
    assert sources["liaoning_provincial"]["fetchedAt"] == t2.isoformat()
    assert "移动端回传" in sources["liaoning_provincial"]["message"]

    # Corrupt snapshot falls back cleanly to prev cache
    snap_path.write_text("{corrupt", encoding="utf-8")
    meta_fb = build_data.build_snapshot(
        out,
        prev_path=out / "competitions.json",
        sources_arg="liaodong_school",
        now=t2,
        registry=_registry(province_fn=must_not_call),
        provincial_snapshot_path=snap_path,
    )
    sources_fb = {s["id"]: s for s in meta_fb["sources"]}
    assert sources_fb["liaoning_provincial"]["status"] == "fallback_cached"
    assert sources_fb["liaoning_provincial"]["degradedFromCache"] is True

