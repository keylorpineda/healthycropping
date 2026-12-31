"""Release gate for the Android artifacts (APK or AAB). Standard library only.

Fails unless every file:
- bundles exactly the registered TFLite models (matched by SHA-256),
- links every 64-bit native library for 16 KB memory pages,
- has no ML Kit, datatransport, or Firebase references in its manifest and no
  `Lcom/google/android/datatransport/` classes in any `.dex` file, and
- with `--offline`, does not request `android.permission.INTERNET` in its manifest.

Usage: python verify_android_artifact.py [--offline] <registries dir> <artifact> [<artifact> ...]
"""

import argparse
import hashlib
import json
import struct
import sys
import zipfile
from pathlib import Path

PAGE_SIZE = 16 * 1024
PT_LOAD = 1
ELF_64_BIT = 2

MANIFEST_PATHS = ("AndroidManifest.xml", "base/manifest/AndroidManifest.xml")
FORBIDDEN_MANIFEST_STRINGS = (
    "com.google.mlkit",
    "com.google.android.datatransport",
    "com.google.firebase",
)
OFFLINE_FORBIDDEN_PERMISSION = "android.permission.INTERNET"
FORBIDDEN_DEX_NEEDLE = b"Lcom/google/android/datatransport/"


def min_load_alignment(elf: bytes) -> int | None:
    """Smallest PT_LOAD alignment of a 64-bit little-endian ELF; None for 32-bit files."""
    if elf[:4] != b"\x7fELF":
        raise ValueError("not an ELF file")
    if elf[4] != ELF_64_BIT:
        return None
    (table,) = struct.unpack_from("<Q", elf, 32)
    entry_size, count = struct.unpack_from("<HH", elf, 54)
    alignments = [
        struct.unpack_from("<Q", elf, table + i * entry_size + 48)[0]
        for i in range(count)
        if struct.unpack_from("<I", elf, table + i * entry_size)[0] == PT_LOAD
    ]
    return min(alignments)


def contains_manifest_string(data: bytes, needle: str) -> bool:
    """Checks both UTF-8 and UTF-16LE encodings used in Android binary/protobuf manifests."""
    return needle.encode("utf-8") in data or needle.encode("utf-16-le") in data


def problems_in(artifact: Path, models: dict[str, str], offline: bool = False) -> list[str]:
    problems: list[str] = []
    missing = dict(models)
    checked = 0
    manifest_found = False
    with zipfile.ZipFile(artifact) as archive:
        for entry in archive.infolist():
            if entry.filename.endswith(".so"):
                alignment = min_load_alignment(archive.read(entry))
                if alignment is None:
                    continue
                checked += 1
                if alignment < PAGE_SIZE:
                    problems.append(f"{entry.filename}: {alignment}-byte segments, needs 16 KB")
            elif entry.filename.endswith(".tflite"):
                missing.pop(hashlib.sha256(archive.read(entry)).hexdigest(), None)
            elif entry.filename in MANIFEST_PATHS:
                manifest_found = True
                manifest = archive.read(entry)
                for forbidden in FORBIDDEN_MANIFEST_STRINGS:
                    if contains_manifest_string(manifest, forbidden):
                        problems.append(f"{entry.filename}: contains forbidden string {forbidden}")
                if offline and contains_manifest_string(manifest, OFFLINE_FORBIDDEN_PERMISSION):
                    problems.append(
                        f"{entry.filename}: requests {OFFLINE_FORBIDDEN_PERMISSION} in offline build"
                    )
            elif entry.filename.endswith(".dex"):
                if FORBIDDEN_DEX_NEEDLE in archive.read(entry):
                    problems.append(
                        f"{entry.filename}: contains forbidden class {FORBIDDEN_DEX_NEEDLE.decode('ascii')}"
                    )
    if not manifest_found:
        problems.append("manifest not found (expected AndroidManifest.xml or base/manifest/AndroidManifest.xml)")
    problems.extend(f"model not bundled: {name}" for name in missing.values())
    print(f"{artifact.name}: {checked} 64-bit libraries, {len(models) - len(missing)} models")
    return problems


def parse_args(arguments: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="verify_android_artifact.py",
        description="Release gate for Android APK and AAB artifacts.",
    )
    parser.add_argument(
        "--offline",
        action="store_true",
        help="Fail if the Android manifest requests android.permission.INTERNET.",
    )
    parser.add_argument("registries_dir", type=Path, help="Directory with crop model registries.")
    parser.add_argument("artifacts", nargs="+", type=Path, help="APK or AAB files to verify.")
    return parser.parse_args(arguments)


def main(arguments: list[str]) -> int:
    try:
        parsed = parse_args(arguments)
    except SystemExit as exc:
        return int(exc.code) if isinstance(exc.code, int) else 2
    models: dict[str, str] = {}
    for path in sorted(parsed.registries_dir.glob("*/registry.json")):
        registry = json.loads(path.read_text(encoding="utf-8"))
        models[registry["model_sha256"]] = registry["model_file"]
    if not models:
        print(f"::error::no model registries in {parsed.registries_dir}")
        return 1
    failed = False
    for artifact in parsed.artifacts:
        for problem in problems_in(artifact, models, offline=parsed.offline):
            failed = True
            print(f"::error title={artifact.name}::{problem}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
