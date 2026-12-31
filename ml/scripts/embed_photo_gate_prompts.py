#!/usr/bin/env python3
# /// script
# requires-python = ">=3.12"
# dependencies = [
#     "torch",
#     "transformers",
# ]
# ///
"""Embed the photo gate text prompts with TinyCLIP and write ``prompts.json``.

Run with ``uv run --script ml/scripts/embed_photo_gate_prompts.py --out prompts.json``.
"""

from __future__ import annotations

import argparse
import json
import sys
from collections.abc import Sequence
from pathlib import Path

ML_SRC = Path(__file__).resolve().parents[1] / "src"


def _load_prompt_definitions() -> tuple[
    tuple[str, ...],
    dict[str, tuple[str, ...]],
    str,
    str,
    int,
    dict[str, tuple[str, ...]],
]:
    if str(ML_SRC) not in sys.path:
        sys.path.insert(0, str(ML_SRC))

    from healthycropping_ml.photo_gate import (
        CROPS,
        POSITIVE_PROMPTS,
        TEXT_MAX_LENGTH,
        TINYCLIP_MODEL_ID,
        TINYCLIP_REVISION,
        negative_prompts_for,
    )

    negatives = {crop: negative_prompts_for(crop) for crop in CROPS}
    return (
        CROPS,
        POSITIVE_PROMPTS,
        TINYCLIP_MODEL_ID,
        TINYCLIP_REVISION,
        TEXT_MAX_LENGTH,
        negatives,
    )


def embed_prompts(
    model_id: str,
    revision: str,
    crops: Sequence[str],
    positive_prompts: dict[str, tuple[str, ...]],
    negative_prompts: dict[str, tuple[str, ...]],
    max_length: int,
) -> dict[str, dict[str, list[list[float]]]]:
    """Download the pinned TinyCLIP model and return L2-normalized text prompt embeddings."""
    import torch
    from transformers import CLIPModel, CLIPTokenizerFast

    model = CLIPModel.from_pretrained(model_id, revision=revision).eval()
    tokenizer = CLIPTokenizerFast.from_pretrained(model_id, revision=revision)

    def encode(texts: Sequence[str]) -> list[list[float]]:
        with torch.no_grad():
            batch = tokenizer(
                list(texts),
                padding="max_length",
                max_length=max_length,
                truncation=True,
                return_tensors="pt",
            )
            pooled = model.text_model(**batch).pooler_output
            projected = model.text_projection(pooled)
            normalized = torch.nn.functional.normalize(projected, dim=-1)
            result: list[list[float]] = normalized.cpu().numpy().tolist()
            return result

    return {
        crop: {
            "pos": encode(positive_prompts[crop]),
            "neg": encode(negative_prompts[crop]),
        }
        for crop in crops
    }


def main(argv: list[str] | None = None) -> int:
    """CLI entrypoint: compute normalized TinyCLIP prompt embeddings and save JSON."""
    (
        crops,
        positive_prompts,
        default_model_id,
        default_revision,
        max_length,
        negative_prompts,
    ) = _load_prompt_definitions()

    parser = argparse.ArgumentParser(
        description="Embed TinyCLIP photo gate prompts and write prompts.json."
    )
    parser.add_argument(
        "--out",
        type=Path,
        required=True,
        help="Destination path for prompts.json.",
    )
    parser.add_argument(
        "--model-id",
        type=str,
        default=default_model_id,
        help="Hugging Face model repository ID.",
    )
    parser.add_argument(
        "--revision",
        type=str,
        default=default_revision,
        help="Pinned Hugging Face commit hash.",
    )
    args = parser.parse_args(argv)

    payload = embed_prompts(
        model_id=args.model_id,
        revision=args.revision,
        crops=crops,
        positive_prompts=positive_prompts,
        negative_prompts=negative_prompts,
        max_length=max_length,
    )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8", newline="\n")

    for crop in crops:
        n_pos = len(payload[crop]["pos"])
        n_neg = len(payload[crop]["neg"])
        dim = len(payload[crop]["pos"][0])
        print(f"{crop}: {n_pos} positive, {n_neg} negative (dim={dim})", flush=True)
    print(f"Wrote {args.out}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
