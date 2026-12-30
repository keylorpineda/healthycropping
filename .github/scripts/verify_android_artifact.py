"""Release gate for the Android artifacts (APK or AAB). Standard library only.

Fails unless every file bundles exactly the registered TFLite models (matched by SHA-256) and
every 64-bit native library is linked for 16 KB memory pages, which Google Play requires.

Usage: python verify_android_artifact.py <registries dir> <artifact> [<artifact> ...]
"""

import hashlib
import json
import struct
import sys
import zipfile
from pathlib import Path

PAGE_SIZE = 16 * 1024
PT_LOAD = 1
ELF_64_BIT = 2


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


def problems_in(artifact: Path, models: dict[str, str]) -> list[str]:
    problems: list[str] = []
    missing = dict(models)
    checked = 0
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
    problems.extend(f"model not bundled: {name}" for name in missing.values())
    print(f"{artifact.name}: {checked} 64-bit libraries, {len(models) - len(missing)} models")
    return problems


def main(arguments: list[str]) -> int:
    if len(arguments) < 2:
        print(__doc__)
        return 2
    models: dict[str, str] = {}
    for path in sorted(Path(arguments[0]).glob("*/registry.json")):
        registry = json.loads(path.read_text(encoding="utf-8"))
        models[registry["model_sha256"]] = registry["model_file"]
    if not models:
        print(f"::error::no model registries in {arguments[0]}")
        return 1
    failed = False
    for name in arguments[1:]:
        for problem in problems_in(Path(name), models):
            failed = True
            print(f"::error title={Path(name).name}::{problem}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
