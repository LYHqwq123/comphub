"""JSON Schema for the three v1.0 JSON documents in §2 of compweb_dev_spec."""

from datetime import datetime
import re
from urllib.parse import urlsplit

from jsonschema import Draft202012Validator, FormatChecker


def record(**fields):
    return {"type": "object", "properties": fields, "required": list(fields), "additionalProperties": False}


def array(item, **constraints):
    return {"type": "array", "items": item, **constraints}


STRING = {"type": "string", "minLength": 1}
TEXT_OR_NULL = {"type": ["string", "null"], "minLength": 1}
COUNT = {"type": "integer", "minimum": 0}
BOOL = {"type": "boolean"}
URL = {"type": "string", "format": "http-url"}
TIMESTAMP = {"type": "string", "format": "offset-datetime"}
DATE = {"type": ["string", "null"], "format": "date", "pattern": r"^\d{4}-\d{2}-\d{2}$"}
MONTHS = array({"type": "integer", "minimum": 1, "maximum": 12}, uniqueItems=True)
SOURCE_CATEGORY = {"enum": ["school", "provincial", "national", "custom"]}
NATIONAL_TIERS = ["national_a_ref", "national_b_ref"]
CATEGORIES = array({"enum": [
    "math_modeling", "electronics", "software_algo", "robotics_mech",
    "innovation_startup", "design_art", "business_lang", "other",
]}, minItems=1, uniqueItems=True)
COMMON = {"schemaVersion": {"const": "1.0"}, "generatedAt": TIMESTAMP}

COMPETITION = record(
    id=STRING, title=STRING, url=URL, sourceId=STRING, sourceName=STRING,
    sourceCategory=SOURCE_CATEGORY, organizer=TEXT_OR_NULL,
    year={"type": ["integer", "null"], "minimum": 2000, "maximum": 2099},
    status={"enum": ["upcoming", "ongoing", "ended", "unknown"]},
    registrationDeadline=DATE, registrationDeadlineRaw=TEXT_OR_NULL,
    startDate=DATE, endDate=DATE, scheduleText=TEXT_OR_NULL,
    categories=CATEGORIES, tier={"enum": NATIONAL_TIERS + ["provincial", "school", "unclassified"]},
    inNationalWhitelist=BOOL, catalogId=TEXT_OR_NULL, firstSeenAt=TIMESTAMP,
)
COMPETITIONS = record(
    **COMMON, competitions=array(COMPETITION), dualMatches=array(record(
        id=STRING, displayTitle=STRING, schoolCompetitionId=STRING, provincialCompetitionId=STRING,
        score={"type": "number", "minimum": 0.65, "maximum": 1},
    )),
)
META = record(
    **COMMON, timezone={"const": "Asia/Shanghai"},
    counts=record(total=COUNT, dualMatches=COUNT, active=COUNT, whitelistMatched=COUNT),
    sources=array(record(
        id=STRING, name=STRING, category=SOURCE_CATEGORY, homeUrl=URL,
        status={"enum": ["ok", "partial", "fallback_cached", "error"]},
        count=COUNT, fetchedAt=TIMESTAMP, degradedFromCache=BOOL, message=STRING,
    ), minItems=1),
)
CATALOG = record(
    **COMMON, catalogVersion=STRING, disclaimer=STRING, items=array(record(
        id=STRING, canonicalName=STRING, aliases=array(STRING, uniqueItems=True),
        categories=CATEGORIES, inNationalWhitelist={"const": True},
        referenceTier={"enum": NATIONAL_TIERS}, typicalSignupMonths=MONTHS,
        typicalEventMonths=MONTHS, officialUrl=URL, matchedCompetitionIds=array(STRING, uniqueItems=True),
    ), minItems=1),
)
FORMATS = FormatChecker()


@FORMATS.checks("http-url", raises=ValueError)
def is_http_url(value):
    if not isinstance(value, str):
        return True
    if re.search(r"[\s\\\x00-\x1f\x7f]", value):
        return False
    url = urlsplit(value)
    return url.scheme in ("http", "https") and bool(url.hostname) and (url.port is None or url.port > 0)


@FORMATS.checks("offset-datetime", raises=ValueError)
def is_timestamp(value):
    if not isinstance(value, str):
        return True
    return "T" in value and datetime.fromisoformat(value).utcoffset() is not None


def validate(value, schema, label):
    validator = Draft202012Validator(schema, format_checker=FORMATS)
    error = next(validator.iter_errors(value), None)
    if error:
        raise ValueError(f"{label}{error.json_path}: {error.message}")
