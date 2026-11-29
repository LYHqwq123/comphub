"""Match school and provincial notices using the Android title scoring rules."""

import re
import unicodedata
from collections import Counter

YEAR = re.compile(r"20\d{2}")
EDITION = re.compile(r"第[0-9〇零一二三四五六七八九十百千万两]+届")
SYNONYMS = {
    "互联网+": "中国国际大学生创新",
    "国创赛": "中国国际大学生创新",
    "三创赛": "电子商务创新创意创业",
    "数模": "数学建模",
    "电赛": "电子设计",
}
NOISE = (
    "关于举办", "关于开展", "普通高等学校", "校内选拔赛", "校内选拔", "辽东学院",
    "辽宁省", "实施方案", "大学生", "全国", "高校", "校赛", "省赛", "通知", "大赛", "竞赛",
)


def normalize(title: str) -> str:
    title = unicodedata.normalize("NFKC", title).lower()
    for alias, canonical in SYNONYMS.items():
        title = title.replace(alias, canonical)
    title = re.sub(r"20\d{2}年?", "", title)
    title = EDITION.sub("", title)
    for word in NOISE:
        title = title.replace(word, "")
    return "".join(char for char in title if char.isalnum())


def _years(row: dict) -> set[str]:
    title_years = set(YEAR.findall(unicodedata.normalize("NFKC", row["title"])))
    if title_years:
        return title_years
    if row.get("year"):
        return {str(row["year"])}
    return {
        row[key][:4] for key in ("startDate", "endDate", "registrationDeadline")
        if row.get(key)
    }


def _edit_similarity(a: str, b: str) -> float:
    previous = list(range(len(b) + 1))
    for i, left in enumerate(a, 1):
        current = [i]
        for j, right in enumerate(b, 1):
            current.append(min(
                current[-1] + 1,
                previous[j] + 1,
                previous[j - 1] + (left != right),
            ))
        previous = current
    return 1.0 - previous[-1] / max(len(a), len(b))


def _score(a: str, b: str) -> float:
    shorter, longer = sorted((len(a), len(b)))
    if shorter < 3:
        return 0.0
    if a == b:
        return 1.0
    containment = 0.5 + 0.5 * shorter / longer if a in b or b in a else 0.0
    left = Counter(zip(a, a[1:]))
    right = Counter(zip(b, b[1:]))
    dice = 2 * (left & right).total() / (len(a) + len(b) - 2)
    return max(containment, 0.65 * dice + 0.35 * _edit_similarity(a, b))


def _index(competitions: list[dict], source_id: str) -> dict:
    rows = sorted((r for r in competitions if r["sourceId"] == source_id), key=lambda r: r["id"])
    index = {}
    seen_urls = set()
    for row in rows:
        if row["url"] not in seen_urls and row["id"] not in index:
            seen_urls.add(row["url"])
            index[row["id"]] = (row["title"], normalize(row["title"]), _years(row))
    return index


def match(competitions: list[dict]) -> list[dict]:
    schools = _index(competitions, "liaodong_school")
    provinces = _index(competitions, "liaoning_provincial")
    candidates = []
    for school_id, (_, school_name, school_years) in schools.items():
        for province_id, (_, province_name, province_years) in provinces.items():
            if school_years and province_years and school_years != province_years:
                continue
            score = _score(school_name, province_name)
            if score >= 0.65:
                candidates.append((score, school_id, province_id))

    used_schools, used_provinces = set(), set()
    matches = []
    for score, school_id, province_id in sorted(candidates, key=lambda c: (-c[0], c[1], c[2])):
        if school_id in used_schools or province_id in used_provinces:
            continue
        used_schools.add(school_id)
        used_provinces.add(province_id)
        matches.append({
            "id": f"{school_id}__{province_id}",
            "displayTitle": provinces[province_id][0],
            "schoolCompetitionId": school_id,
            "provincialCompetitionId": province_id,
            "score": score,
        })
    return matches
