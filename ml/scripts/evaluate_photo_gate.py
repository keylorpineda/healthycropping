#!/usr/bin/env python3
"""Evaluate an exported photo gate TFLite model against a labeled CSV manifest.

Usage:
    uv run python scripts/evaluate_photo_gate.py \
        --model path/to/photo_gate_v0.1.0_int8.tflite \
        --manifest path/to/manifest.csv \
        --out optional_report.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from healthycropping_ml.photo_gate import (
    CROPS,
    REGISTRY_PATH,
    evaluate_manifest,
    format_evaluation_report,
    load_registry,
)


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint: evaluate a photo gate TFLite model and print/save metrics."""
    parser = argparse.ArgumentParser(
        description="Evaluate a TFLite photo gate model on a labeled image manifest."
    )
    parser.add_argument(
        "--model",
        type=Path,
        required=True,
        help="Path to the exported photo gate .tflite model.",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        required=True,
        help="CSV manifest with columns path,crop,kind.",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=None,
        help="Optional path to write the evaluation report as JSON.",
    )
    parser.add_argument(
        "--registry",
        type=Path,
        default=REGISTRY_PATH,
        help="Path to photo_gate registry.json providing per-crop thresholds.",
    )
    args = parser.parse_args(argv)

    try:
        registry = load_registry(args.registry)
        thresholds = {crop: float(registry["thresholds"][crop]) for crop in CROPS}
        report = evaluate_manifest(args.model, args.manifest, thresholds=thresholds)
    except (OSError, KeyError, ValueError) as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 1

    print(format_evaluation_report(report), end="", flush=True)
    if args.out is not None:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8", newline="\n")
        print(f"Wrote {args.out}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
