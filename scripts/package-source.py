"""Package only distributable project sources; exclude SDKs, caches and local settings."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "dist" / "CompBrowser-source.zip"
ROOT_FILES = (
    ".gitignore", "README.md", "settings.gradle.kts", "build.gradle.kts",
    "gradle.properties", "gradlew", "gradlew.bat", "app/build.gradle.kts",
    "app/proguard-rules.pro",
)
FOLDERS = ("app/src", "gradle/wrapper", "docs", "scripts")


def main():
    files = [ROOT / name for name in ROOT_FILES]
    for folder in FOLDERS:
        files.extend(path for path in (ROOT / folder).rglob("*")
                     if path.is_file() and "__pycache__" not in path.parts)
    missing = [str(path.relative_to(ROOT)) for path in files if not path.is_file()]
    if missing:
        raise SystemExit(f"Missing required source files: {missing}")
    OUTPUT.parent.mkdir(exist_ok=True)
    with ZipFile(OUTPUT, "w", ZIP_DEFLATED, compresslevel=9) as archive:
        for path in sorted(set(files)):
            name = "CompBrowser/" + path.relative_to(ROOT).as_posix()
            info = ZipInfo.from_file(path, name)
            if path.name == "gradlew":
                info.create_system = 3
                info.external_attr = 0o100755 << 16
            archive.writestr(info, path.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
    with ZipFile(OUTPUT) as archive:
        assert archive.testzip() is None
        assert not any("/.tools/" in name or name.endswith("local.properties") for name in archive.namelist())
    print(f"Packaged {len(set(files))} source files: {OUTPUT}")


if __name__ == "__main__":
    main()
