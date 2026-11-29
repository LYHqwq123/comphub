import json
from pathlib import Path
from urllib.parse import urlsplit

import pytest

from pipeline.core.classifier import classify


DATA = Path(__file__).resolve().parents[2] / "data"
ITEMS = json.loads((DATA / "whitelist_catalog.json").read_text(encoding="utf-8"))["items"]


def notice(title, source="school", organizer=None):
    return {"title": title, "sourceCategory": source, "organizer": organizer}


def test_reference_catalog_covers_84_unique_identifiable_events():
    assert len({item["id"] for item in ITEMS}) == len(ITEMS) == 84
    for item in ITEMS:
        assert classify(notice(item["canonicalName"]), ITEMS, {})["catalogId"] == item["id"]
        assert item["inNationalWhitelist"] is True
        assert item["referenceTier"] in {"national_a_ref", "national_b_ref"}
        assert urlsplit(item["officialUrl"]).scheme in {"http", "https"}
        for field in ["typicalSignupMonths", "typicalEventMonths"]:
            assert item[field]
            assert all(type(m) is int and 1 <= m <= 12 for m in item[field])


def test_lanqiao_multilabel_and_tier_override():
    row = notice("第十八届蓝桥杯全国软件和信息技术专业人才大赛")
    assert classify(row, ITEMS, {}) == {
        "categories": ["software_algo", "electronics"],
        "tier": "national_a_ref",
        "inNationalWhitelist": True,
        "catalogId": "lanqiao",
    }
    assert classify(row, ITEMS, {"lanqiao": "national_b_ref"})["tier"] == "national_b_ref"
    with pytest.raises(ValueError):
        classify(row, ITEMS, {"lanqiao": "A"})


@pytest.mark.parametrize(("title", "catalog_id"), [
    ("2026辽宁省两岸新锐设计竞赛“华灿奖” 辽东学院校赛", "huacan"),
    ("２０２６年ＩＣＰＣ亚洲区域赛", "icpc"),
    ("关于举办国赛数模校内选拔赛的通知", "cumcm"),
    ("全国大学生机器人大赛—RoboTac", "robotac"),
    ("世界技能大赛全国选拔赛", "worldskills_cn"),
    ("电赛", "nuedc"),
])
def test_specific_alias(title, catalog_id):
    assert classify(notice(title), ITEMS, {})["catalogId"] == catalog_id


@pytest.mark.parametrize(("source", "tier"), [
    ("school", "school"), ("provincial", "provincial"),
    ("national", "unclassified"), ("custom", "unclassified"),
])
def test_unknown_notice_keeps_source_tier(source, tier):
    assert classify(notice("校园飞盘体验赛", source), ITEMS, {}) == {
        "categories": ["other"], "tier": tier, "inNationalWhitelist": False, "catalogId": None,
    }


def test_explicit_provincial_organizer_and_keywords():
    row = notice("嵌入式软件与机器人挑战赛", "custom", "辽宁省教育厅")
    result = classify(row, ITEMS, {})
    assert result["tier"] == "provincial"
    assert set(result["categories"]) == {"electronics", "software_algo", "robotics_mech"}
    assert result["catalogId"] is None


@pytest.mark.parametrize("title", [
    "美国大学生数学建模竞赛", "华为杯研究生数学建模竞赛", "光电赛道作品展", "互联网+金融知识挑战赛",
    "大学生电子设计自动化挑战赛", "全国大学生数学竞赛", "挑战杯", "MICPCX研讨会",
])
def test_shared_subject_or_ambiguous_brand_cannot_assign_whitelist(title):
    assert classify(notice(title), ITEMS, {})["inNationalWhitelist"] is False
