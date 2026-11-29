#!/usr/bin/env python3
"""Offline project/manifest sanity checks; this does not replace Gradle or device tests."""

from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
ANDROID = "{http://schemas.android.com/apk/res/android}"


def main() -> int:
    failures: list[str] = []
    checks = 0

    def check(condition: bool, message: str) -> None:
        nonlocal checks
        checks += 1
        print(f"{'PASS' if condition else 'FAIL'} {message}")
        if not condition:
            failures.append(message)

    required = [
        "settings.gradle.kts",
        "build.gradle.kts",
        "app/build.gradle.kts",
        "gradlew",
        "gradlew.bat",
        "gradle/wrapper/gradle-wrapper.jar",
        "gradle/wrapper/gradle-wrapper.properties",
        "app/src/main/AndroidManifest.xml",
        "app/src/main/java/com/compbrowser/app/MainActivity.kt",
    ]
    for relative in required:
        path = ROOT / relative
        check(path.is_file() and path.stat().st_size > 0, f"required file: {relative}")

    manifest_path = ROOT / "app/src/main/AndroidManifest.xml"
    try:
        manifest = ET.parse(manifest_path).getroot()
    except (OSError, ET.ParseError) as error:
        check(False, f"Manifest parses as XML: {error}")
        return 1

    permissions = {node.get(ANDROID + "name") for node in manifest.findall("uses-permission")}
    check("android.permission.INTERNET" in permissions, "Internet permission is declared")
    unnecessary = permissions - {
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE",
    }
    check(not unnecessary, f"no broad storage/camera/microphone permissions: {sorted(unnecessary)}")

    app = manifest.find("application")
    check(app is not None, "application element exists")
    if app is not None:
        check(app.get(ANDROID + "allowBackup") == "false", "browser login data is excluded from OS backup")
        check(app.get(ANDROID + "debuggable") != "true", "Manifest does not force debug mode in release")
        check(app.get(ANDROID + "usesCleartextTraffic") == "true", "explicit HTTP URLs are supported as specified")
        activities = app.findall("activity")
        launchers = [
            activity
            for activity in activities
            if any(
                any(action.get(ANDROID + "name") == "android.intent.action.MAIN" for action in intent.findall("action"))
                and any(category.get(ANDROID + "name") == "android.intent.category.LAUNCHER" for category in intent.findall("category"))
                for intent in activity.findall("intent-filter")
            )
        ]
        check(len(launchers) == 1, "exactly one launcher activity is declared")
        if len(launchers) == 1:
            check(launchers[0].get(ANDROID + "exported") == "true", "launcher is explicitly exported")
        services = [*app.findall("service"), *app.findall("receiver"), *app.findall("provider")]
        check(
            not any(node.get(ANDROID + "exported") == "true" for node in services),
            "no service, receiver or provider exposes browser files to other apps",
        )

    build_path = ROOT / "app/build.gradle.kts"
    if build_path.is_file():
        gradle = build_path.read_text(encoding="utf-8")
        versions = {key: re.search(rf"\b{key}\s*=\s*(\d+)", gradle) for key in ("minSdk", "targetSdk", "compileSdk")}
        values = {key: int(match.group(1)) for key, match in versions.items() if match}
        check(values.get("minSdk", 0) >= 29, "minSdk supports permission-free MediaStore downloads (API 29+)")
        check(
            all(key in values for key in versions) and values["minSdk"] <= values["targetSdk"] <= values["compileSdk"],
            "SDK versions are present and ordered minSdk <= targetSdk <= compileSdk",
        )

    print(f"\n{checks - len(failures)}/{checks} offline checks passed.")
    print("No platform URLs were requested. Run Gradle unit tests/lint and device acceptance tests separately.")
    return int(bool(failures))


if __name__ == "__main__":
    sys.exit(main())
