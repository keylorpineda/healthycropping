"""Unit tests for the TinyCLIP photo gate module and evaluation utilities."""

from __future__ import annotations

import json
import math
import struct
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from PIL import Image

from healthycropping_ml.photo_gate import (
    APP_JPEG_QUALITY,
    CLIP_MEAN,
    CLIP_STD,
    CROPS,
    EXTRA_NEGATIVE_PROMPTS,
    NEGATIVE_PROMPTS,
    POSITIVE_PROMPTS,
    REGISTRY_PATH,
    SOFTMAX_SCALE,
    THRESHOLDS,
    app_jpeg_round_trip,
    build_gate_function,
    convert_to_tflite,
    crop_scores,
    evaluate_manifest,
    format_evaluation_report,
    load_manifest,
    load_safetensors,
    negative_prompts_for,
    rejection_rate,
    run_tflite_gate,
    summarize_manifest_scores,
    weighted_threshold,
)

REPO_ROOT = Path(__file__).resolve().parents[2]


def _write_safetensors(
    path: Path,
    tensors: dict[str, np.ndarray],
    metadata: dict[str, str] | None = None,
) -> None:
    dtype_map = {
        np.dtype("<f4"): "F32",
        np.dtype("<f2"): "F16",
        np.dtype("<i8"): "I64",
    }
    header: dict[str, Any] = {}
    if metadata is not None:
        header["__metadata__"] = metadata

    chunks: list[bytes] = []
    offset = 0
    for name, array in tensors.items():
        le_array = np.ascontiguousarray(array)
        raw = le_array.tobytes()
        header[name] = {
            "dtype": dtype_map[le_array.dtype],
            "shape": list(le_array.shape),
            "data_offsets": [offset, offset + len(raw)],
        }
        chunks.append(raw)
        offset += len(raw)

    header_bytes = json.dumps(header).encode("utf-8")
    payload = struct.pack("<Q", len(header_bytes)) + header_bytes + b"".join(chunks)
    path.write_bytes(payload)


def _make_tiny_gate_artifacts(
    seed: int = 7,
) -> tuple[dict[str, np.ndarray], dict[str, Any], dict[str, dict[str, list[list[float]]]]]:
    rng = np.random.default_rng(seed)
    hidden = 8
    heads = 2
    layers = 1
    patch_size = 112
    intermediate = 16
    proj_dim = 6
    n_tokens = (224 // patch_size) ** 2 + 1

    vision_config: dict[str, Any] = {
        "hidden_size": hidden,
        "num_attention_heads": heads,
        "num_hidden_layers": layers,
        "hidden_act": "quick_gelu",
        "patch_size": patch_size,
        "intermediate_size": intermediate,
    }

    def rand(*shape: int, scale: float = 0.2) -> np.ndarray:
        return (rng.standard_normal(shape) * scale).astype(np.float32)

    prefix = "vision_model."
    weights: dict[str, np.ndarray] = {
        f"{prefix}embeddings.patch_embedding.weight": rand(
            hidden, 3, patch_size, patch_size, scale=0.05
        ),
        f"{prefix}embeddings.class_embedding": rand(hidden),
        f"{prefix}embeddings.position_embedding.weight": rand(n_tokens, hidden),
        f"{prefix}pre_layrnorm.weight": np.ones(hidden, dtype=np.float32),
        f"{prefix}pre_layrnorm.bias": np.zeros(hidden, dtype=np.float32),
        f"{prefix}post_layernorm.weight": np.ones(hidden, dtype=np.float32),
        f"{prefix}post_layernorm.bias": np.zeros(hidden, dtype=np.float32),
        "visual_projection.weight": rand(proj_dim, hidden),
    }

    for idx in range(layers):
        layer_prefix = f"{prefix}encoder.layers.{idx}."
        weights[f"{layer_prefix}layer_norm1.weight"] = np.ones(hidden, dtype=np.float32)
        weights[f"{layer_prefix}layer_norm1.bias"] = np.zeros(hidden, dtype=np.float32)
        weights[f"{layer_prefix}layer_norm2.weight"] = np.ones(hidden, dtype=np.float32)
        weights[f"{layer_prefix}layer_norm2.bias"] = np.zeros(hidden, dtype=np.float32)
        for proj in ("q_proj", "k_proj", "v_proj", "out_proj"):
            weights[f"{layer_prefix}self_attn.{proj}.weight"] = rand(hidden, hidden)
            weights[f"{layer_prefix}self_attn.{proj}.bias"] = rand(hidden, scale=0.05)
        weights[f"{layer_prefix}mlp.fc1.weight"] = rand(intermediate, hidden)
        weights[f"{layer_prefix}mlp.fc1.bias"] = rand(intermediate, scale=0.05)
        weights[f"{layer_prefix}mlp.fc2.weight"] = rand(hidden, intermediate)
        weights[f"{layer_prefix}mlp.fc2.bias"] = rand(hidden, scale=0.05)

    def norm_rows(rows: int) -> list[list[float]]:
        mat = rng.standard_normal((rows, proj_dim)).astype(np.float32)
        mat /= np.linalg.norm(mat, axis=-1, keepdims=True)
        result: list[list[float]] = mat.tolist()
        return result

    prompts = {crop: {"pos": norm_rows(3), "neg": norm_rows(5)} for crop in CROPS}
    return weights, vision_config, prompts


def test_prompt_counts_and_final_negative_list() -> None:
    assert CROPS == ("coffee", "cacao", "banana")
    assert len(POSITIVE_PROMPTS["coffee"]) == 7
    assert len(POSITIVE_PROMPTS["cacao"]) == 6
    assert len(POSITIVE_PROMPTS["banana"]) == 6

    assert "a blurry photo" not in NEGATIVE_PROMPTS
    assert NEGATIVE_PROMPTS[-10:] == (
        "chocolate",
        "bread and pastries",
        "a donut",
        "cookies",
        "a frog",
        "a crab",
        "a rock",
        "a seashell",
        "clothing",
        "a machine",
    )
    assert len(NEGATIVE_PROMPTS) == 58

    for crop in CROPS:
        assert len(EXTRA_NEGATIVE_PROMPTS[crop]) == 4
        assert len(negative_prompts_for(crop)) == 62


def test_constants_and_thresholds_match_registry() -> None:
    assert SOFTMAX_SCALE == 50.0
    assert len(CLIP_MEAN) == 3
    assert len(CLIP_STD) == 3

    registry = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    assert tuple(registry["outputs"]) == CROPS
    for crop in CROPS:
        assert THRESHOLDS[crop] == pytest.approx(float(registry["thresholds"][crop]))


def test_load_safetensors_reads_tiny_file_and_filters_prefixes(tmp_path: Path) -> None:
    st_path = tmp_path / "tiny.safetensors"
    w_f32 = np.array([[1.25, -2.5], [0.5, 3.0]], dtype="<f4")
    w_f16 = np.array([0.5, -1.0, 2.0], dtype="<f2")
    w_i64 = np.array([10, 20], dtype="<i8")
    _write_safetensors(
        st_path,
        {
            "vision_model.weight": w_f32,
            "visual_projection.weight": w_f16,
            "text_model.ids": w_i64,
        },
        metadata={"format": "pt"},
    )

    loaded_all = load_safetensors(st_path)
    assert set(loaded_all.keys()) == {
        "vision_model.weight",
        "visual_projection.weight",
        "text_model.ids",
    }
    np.testing.assert_array_equal(loaded_all["vision_model.weight"], w_f32)
    np.testing.assert_array_equal(loaded_all["visual_projection.weight"], w_f16)
    np.testing.assert_array_equal(loaded_all["text_model.ids"], w_i64)

    loaded_vision = load_safetensors(st_path, prefixes=("vision_model", "visual_proj"))
    assert set(loaded_vision.keys()) == {"vision_model.weight", "visual_projection.weight"}


def test_load_safetensors_rejects_corrupt_file(tmp_path: Path) -> None:
    bad_path = tmp_path / "truncated.safetensors"
    bad_path.write_bytes(b"\x01\x02")
    with pytest.raises(ValueError):
        load_safetensors(bad_path)


def test_crop_scores_matches_hand_calculation() -> None:
    images = np.array([[1.0, 0.0], [0.6, 0.8]], dtype=np.float64)
    pos = np.array([[1.0, 0.0], [0.0, 1.0]], dtype=np.float64)
    neg = np.array([[-1.0, 0.0]], dtype=np.float64)

    scores = crop_scores(images, pos, neg, scale=50.0)
    assert scores.shape == (2,)

    expected = []
    for vec in images:
        dots = [float(np.dot(vec, p)) for p in pos] + [float(np.dot(vec, n)) for n in neg]
        scaled = [50.0 * d for d in dots]
        shift = max(scaled)
        exps = [math.exp(v - shift) for v in scaled]
        expected.append(sum(exps[: len(pos)]) / sum(exps))

    np.testing.assert_allclose(scores, expected, atol=1e-12)


def test_weighted_threshold_gives_equal_weight_per_source() -> None:
    # Source A has 1 sample (total weight 0.5); source B has 9 samples (total weight 0.5).
    scores = np.array([0.10, 0.80, 0.82, 0.84, 0.86, 0.88, 0.90, 0.92, 0.94, 0.96])
    sources = ["src_a"] + ["src_b"] * 9

    assert weighted_threshold(scores, sources, reject_fraction=0.04) == pytest.approx(0.10)
    assert weighted_threshold(scores, sources, reject_fraction=0.50) == pytest.approx(0.10)
    assert weighted_threshold(scores, sources, reject_fraction=0.52) == pytest.approx(0.80)

    # The fraction is a ceiling: the gate rejects strictly below, so it never goes past it.
    weights = np.array([0.5] + [0.5 / 9] * 9)
    for fraction in (0.04, 0.50, 0.52, 0.75, 1.0):
        threshold = weighted_threshold(scores, sources, reject_fraction=fraction)
        assert float(np.sum(weights[scores < threshold])) <= fraction

    with pytest.raises(ValueError):
        weighted_threshold(scores, ["src_a"], reject_fraction=0.04)
    with pytest.raises(ValueError):
        weighted_threshold(np.array([]), [], reject_fraction=0.04)


def test_app_jpeg_round_trip_matches_the_app_quality_and_keeps_the_size() -> None:
    preprocess_ts = (REPO_ROOT / "app/src/ml/preprocess.ts").read_text(encoding="utf-8")
    assert f"compress: {APP_JPEG_QUALITY / 100}," in preprocess_ts

    rng = np.random.default_rng(3)
    noisy = Image.fromarray(rng.integers(0, 256, size=(224, 224, 3), dtype=np.uint8), mode="RGB")
    decoded = app_jpeg_round_trip(noisy)
    assert decoded.size == (224, 224)
    assert decoded.mode == "RGB"
    assert not np.array_equal(np.asarray(decoded), np.asarray(noisy))


def test_rejection_rate_is_strictly_less_than_threshold() -> None:
    scores = np.array([0.1, 0.4, 0.5, 0.9])
    # Threshold 0.5 rejects 0.1 and 0.4, and accepts 0.5 and 0.9.
    assert rejection_rate(scores, 0.5) == pytest.approx(0.5)
    assert rejection_rate(scores, 0.1) == pytest.approx(0.0)
    assert rejection_rate(scores, 1.0) == pytest.approx(1.0)

    with pytest.raises(ValueError):
        rejection_rate(np.array([]), 0.5)


@pytest.mark.parametrize(
    "csv_content",
    [
        "wrong_col,crop,kind\na.jpg,coffee,good\n",
        "path,crop,kind\n",
        "path,crop,kind\n,coffee,good\n",
        "path,crop,kind\na.jpg,coffee,invalid_kind\n",
        "path,crop,kind\na.jpg,,good\n",
        "path,crop,kind\na.jpg,,other_crop\n",
        "path,crop,kind\na.jpg,,wrong_part\n",
        "path,crop,kind\na.jpg,corn,good\n",
        "path,crop,kind\na.jpg,corn,non_plant\n",
    ],
)
def test_load_manifest_rejects_invalid_csv(tmp_path: Path, csv_content: str) -> None:
    manifest = tmp_path / "bad.csv"
    manifest.write_text(csv_content, encoding="utf-8")
    with pytest.raises(ValueError):
        load_manifest(manifest)


def test_manifest_non_plant_empty_crop_applies_to_all_three_crops(tmp_path: Path) -> None:
    manifest = tmp_path / "manifest.csv"
    manifest.write_text(
        "path,crop,kind\n"
        "img_good.png,coffee,good\n"
        "img_nonplant.png,,non_plant\n"
        "img_other.png,cacao,other_crop\n",
        encoding="utf-8",
    )
    entries = load_manifest(manifest)
    assert len(entries) == 3
    assert entries[1].crop is None

    scores_by_path = {
        tmp_path / "img_good.png": np.array([0.9, 0.1, 0.1], dtype=np.float32),
        tmp_path / "img_nonplant.png": np.array([0.01, 0.01, 0.01], dtype=np.float32),
        tmp_path / "img_other.png": np.array([0.5, 0.02, 0.5], dtype=np.float32),
    }
    report = summarize_manifest_scores(entries, scores_by_path)
    for crop in CROPS:
        assert report["crops"][crop]["by_kind"]["non_plant"]["n"] == 1
        assert report["crops"][crop]["by_kind"]["non_plant"]["rejected"] == 1
        assert report["crops"][crop]["meets_non_plant_target"] is True
    assert report["crops"]["coffee"]["by_kind"]["good"]["rejected"] == 0
    assert report["crops"]["coffee"]["meets_good_target"] is True
    assert report["crops"]["coffee"]["meets_targets"] is True
    assert report["crops"]["cacao"]["by_kind"]["other_crop"]["rejected"] == 1

    text = format_evaluation_report(report)
    assert "[coffee]" in text
    assert "PASS" in text


def test_tiny_gate_tflite_fp16_matches_tf_function(tmp_path: Path) -> None:
    weights, vision_config, prompts = _make_tiny_gate_artifacts(seed=13)
    gate_fn = build_gate_function(weights, vision_config, prompts)
    tflite_fp16 = convert_to_tflite(gate_fn, quantization="fp16")
    assert len(tflite_fp16) > 0

    rng = np.random.default_rng(99)
    sample = rng.uniform(-1.0, 1.0, size=(1, 224, 224, 3)).astype(np.float32)

    tf_out = np.asarray(gate_fn(sample).numpy(), dtype=np.float32)
    tflite_out = run_tflite_gate(tflite_fp16, sample)

    assert tf_out.shape == (1, 3)
    assert tflite_out.shape == (1, 3)
    assert np.all((tflite_out >= 0.0) & (tflite_out <= 1.0))
    np.testing.assert_allclose(tflite_out, tf_out, atol=1e-3)

    # Also verify end-to-end manifest evaluation using the tiny exported TFLite file.
    model_path = tmp_path / "tiny_gate_fp16.tflite"
    model_path.write_bytes(tflite_fp16)
    img_path = tmp_path / "sample.png"
    Image.fromarray(np.full((64, 64, 3), 128, dtype=np.uint8), mode="RGB").save(img_path)
    manifest_path = tmp_path / "eval.csv"
    manifest_path.write_text(
        f"path,crop,kind\n{img_path.name},coffee,good\n{img_path.name},,non_plant\n",
        encoding="utf-8",
    )
    report = evaluate_manifest(model_path, manifest_path)
    assert report["crops"]["coffee"]["by_kind"]["good"]["n"] == 1
    assert report["crops"]["banana"]["by_kind"]["non_plant"]["n"] == 1
