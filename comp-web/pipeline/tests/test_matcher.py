import pytest

from pipeline.core.matcher import match


def school(title, number=1, **fields):
    return {"id": f"school:{number}", "url": f"https://school.test/{number}",
            "title": title, "sourceId": "liaodong_school", **fields}


def province(title, number=1, **fields):
    return {"id": f"provincial:{number}", "url": f"https://province.test/{number}",
            "title": title, "sourceId": "liaoning_provincial", **fields}


@pytest.mark.parametrize(("first", "second"), [
    ("２０２６年互联网＋大赛", "2026年中国国际大学生创新大赛"),
    ("互联网+", "国创赛"),
    ("全国高校电赛", "全国大学生电子设计竞赛"),
    ("数模", "大学生数学建模大赛"),
    ("三创赛", "电子商务创新创意创业竞赛"),
    ("关于举办辽东学院2026年第十一届大学生数学建模大赛校内选拔赛", "2026年辽宁省大学生数学建模竞赛"),
])
def test_synonyms_and_noise(first, second):
    assert match([school(first), province(second)]) == [{
        "id": "school:1__provincial:1",
        "displayTitle": second,
        "schoolCompetitionId": "school:1",
        "provincialCompetitionId": "provincial:1",
        "score": 1.0,
    }]


@pytest.mark.parametrize(("first", "second"), [
    ("2025年大学生数学建模竞赛", "2026年数模"),
    ("2025-2026年华灿奖", "2026年华灿奖"),
    ("2026年辽宁省大学生竞赛通知", "2026年全国高校大赛"),
    ("2026年创新大赛", "2026年创新竞赛"),
    ("大学生数学建模竞赛", "大学生电子商务创新创意创业挑战赛"),
])
def test_conservative_matching(first, second):
    assert match([school(first), province(second)]) == []


@pytest.mark.parametrize("year_fields", [
    {"year": 2024}, {"startDate": "2024-03-21"}, {"endDate": "2024-04-01"},
    {"registrationDeadline": "2024-03-01"},
])
def test_archived_undated_title(year_fields):
    assert not match([school("华灿奖", **year_fields), province("2026年华灿奖")])


def test_title_year_takes_precedence_over_fallback():
    assert match([school("2026年华灿奖", year=2025), province("华灿奖", year=2026)])


def test_multiset_dice_and_normalized_edit_distance():
    # 3 shared bigrams of 4 per title. Repeated AA counts twice.
    [pair] = match([school("AAAAB"), province("AAABA")])
    assert pair["score"] == pytest.approx(0.65 * 0.75 + 0.35 * 0.6)


def test_greedy_locks_scores_then_ids_even_if_input_is_reversed():
    rows = [school("计算机设计创新大赛", 1), school("计算机设计竞赛", 2),
            school("计算机设计竞赛", 3), province("计算机设计竞赛", 4),
            province("计算机设计竞赛", 5)]
    expected = ["school:2__provincial:4", "school:3__provincial:5"]
    assert [item["id"] for item in match(rows)] == expected
    assert match(rows[::-1]) == match(rows)


def test_duplicate_detail_urls_share_a_single_match():
    items = [
        school("华灿奖"), school("华灿奖", 2, url="https://school.test/1"),
        province("华灿奖"), province("华灿奖", 2),
    ]
    assert len(match(items)) == 1


def test_third_party_sources_are_excluded():
    assert not match([school("华灿奖", sourceId="national_news"), province("华灿奖")])
