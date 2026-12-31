"""On-device photo gate based on TinyCLIP ViT-8M/16.

Implements the prompt lists, safetensors weight loader, TensorFlow vision-tower graph
reconstruction with baked text embeddings, TFLite conversion, scoring/threshold helpers,
and manifest evaluation used to reproduce and measure ``photo_gate_v0.1.0_int8.tflite``.

TensorFlow and Pillow are imported lazily inside the functions that need them so standalone
scripts (such as ``ml/scripts/embed_photo_gate_prompts.py``) can import the prompt lists
without requiring those packages.
"""

from __future__ import annotations

import csv
import hashlib
import io
import json
import struct
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import TYPE_CHECKING, Any, Literal

import numpy as np

if TYPE_CHECKING:
    from PIL import Image

CROPS: tuple[str, ...] = ("coffee", "cacao", "banana")
MANIFEST_KINDS: tuple[str, ...] = ("good", "non_plant", "other_crop", "wrong_part")

SOFTMAX_SCALE: float = 50.0
CLIP_MEAN: tuple[float, float, float] = (0.48145466, 0.4578275, 0.40821073)
CLIP_STD: tuple[float, float, float] = (0.26862954, 0.26130258, 0.27577711)

TINYCLIP_MODEL_ID: str = "wkcn/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M"
TINYCLIP_REVISION: str = "a2a8c6eaa2549ad66eb7c31b85022bf58273a26c"
TINYCLIP_WEIGHTS_SHA256: str = "9339ee3d736344d0ddcaa6c03edc9f89688f08caaea5401220885233da726fcc"
TEXT_MAX_LENGTH: int = 77
IMAGE_SIZE: int = 224
APP_JPEG_QUALITY: int = 95

NON_PLANT_MIN_REJECTION: float = 0.95
GOOD_MAX_REJECTION: float = 0.05

POSITIVE_PROMPTS: dict[str, tuple[str, ...]] = {
    "coffee": (
        "a photo of a coffee leaf",
        "a coffee plant leaf",
        "a close-up of a green leaf",
        "a leaf with rust spots",
        "a leaf with brown spots",
        "a branch with coffee leaves",
        "a single leaf on a white background",
    ),
    "cacao": (
        "a photo of a cacao pod",
        "a cocoa pod on the tree",
        "a cocoa pod with black rot",
        "a rotten cocoa pod covered with white fungus",
        "cocoa fruit hanging from the trunk",
        "a hand holding a cocoa pod",
    ),
    "banana": (
        "a photo of a banana leaf",
        "a banana leaf with brown streaks",
        "a dry yellow banana leaf",
        "a close-up of a banana leaf",
        "a banana plant with large leaves",
        "a banana leaf with black spots",
    ),
}

NEGATIVE_PROMPTS: tuple[str, ...] = (
    "a photo of a person",
    "a face",
    "a hand",
    "a photo of a dog",
    "a photo of a cat",
    "a cow",
    "a chicken",
    "a bird",
    "an insect",
    "a car",
    "a shoe",
    "a bottle",
    "a mobile phone",
    "a book",
    "a tool",
    "furniture",
    "a building",
    "a street",
    "the ground",
    "soil",
    "sand",
    "stones",
    "a road",
    "a computer screen",
    "a television",
    "a laptop",
    "a screenshot with text",
    "a document",
    "a plate of food",
    "a meal",
    "a cake",
    "fruits and vegetables on a table",
    "the sky",
    "a landscape",
    "a room",
    "an abstract texture",
    "a flower",
    "a houseplant in a pot",
    "a tree",
    "grass",
    "a tree trunk",
    "coffee beans",
    "red coffee cherries",
    "a white coffee flower",
    "cocoa beans",
    "a small flower on a tree trunk",
    "a bunch of bananas",
    "a banana flower",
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

EXTRA_NEGATIVE_PROMPTS: dict[str, tuple[str, ...]] = {
    "coffee": (
        "a cocoa pod",
        "a banana leaf",
        "a corn leaf",
        "a tomato leaf",
    ),
    "cacao": (
        "a green leaf",
        "a banana leaf",
        "a cacao leaf",
        "a tomato plant",
    ),
    "banana": (
        "a cocoa pod",
        "a coffee leaf",
        "a tomato leaf",
        "an apple leaf",
    ),
}

REGISTRY_PATH: Path = (
    Path(__file__).resolve().parents[3]
    / "app"
    / "src"
    / "ml"
    / "models"
    / "photo_gate"
    / "registry.json"
)

_SAFETENSORS_DTYPES: dict[str, str] = {
    "F64": "<f8",
    "F32": "<f4",
    "F16": "<f2",
    "I64": "<i8",
    "I32": "<i4",
    "I16": "<i2",
    "I8": "<i1",
    "U8": "<u1",
    "BOOL": "|b1",
}


@dataclass(frozen=True)
class ManifestEntry:
    """One validated row from a photo gate evaluation manifest CSV."""

    path: Path
    crop: str | None
    kind: str


def negative_prompts_for(crop: str) -> tuple[str, ...]:
    """Return the full ordered negative prompt list for a crop."""
    if crop not in EXTRA_NEGATIVE_PROMPTS:
        raise ValueError(f"Unknown crop {crop!r}; expected one of {CROPS}")
    return NEGATIVE_PROMPTS + EXTRA_NEGATIVE_PROMPTS[crop]


def load_registry(path: Path = REGISTRY_PATH) -> dict[str, Any]:
    """Read the photo gate ``registry.json`` shared with the mobile app."""
    data = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(data, dict):
        raise ValueError(f"{path}: expected a JSON object")
    return data


def _load_thresholds(path: Path = REGISTRY_PATH) -> dict[str, float]:
    registry = load_registry(path)
    raw = registry.get("thresholds")
    if not isinstance(raw, dict):
        raise ValueError(f"{path}: missing 'thresholds' object")
    thresholds: dict[str, float] = {}
    for crop in CROPS:
        if crop not in raw:
            raise ValueError(f"{path}: missing threshold for crop {crop!r}")
        thresholds[crop] = float(raw[crop])
    return thresholds


THRESHOLDS: dict[str, float] = _load_thresholds(REGISTRY_PATH)


def sha256_file(path: Path, chunk_size: int = 1024 * 1024) -> str:
    """Compute the lowercase hex SHA-256 digest of a file."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        while chunk := handle.read(chunk_size):
            digest.update(chunk)
    return digest.hexdigest()


def load_safetensors(
    path: Path,
    prefixes: tuple[str, ...] | None = None,
) -> dict[str, np.ndarray]:
    """Read tensors from a ``.safetensors`` file without requiring the ``safetensors`` package.

    When ``prefixes`` is given, only tensor names starting with one of those prefixes are
    decoded. The ``__metadata__`` header entry is always skipped.
    """
    with path.open("rb") as handle:
        size_bytes = handle.read(8)
        if len(size_bytes) != 8:
            raise ValueError(f"{path}: file is too short to contain a safetensors header")
        header_len = int(struct.unpack("<Q", size_bytes)[0])
        header_raw = handle.read(header_len)
        if len(header_raw) != header_len:
            raise ValueError(f"{path}: truncated safetensors header")
        body = handle.read()

    try:
        header = json.loads(header_raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError(f"{path}: invalid safetensors JSON header") from exc
    if not isinstance(header, dict):
        raise ValueError(f"{path}: safetensors header must be a JSON object")

    tensors: dict[str, np.ndarray] = {}
    body_len = len(body)
    for name, meta in header.items():
        if name == "__metadata__":
            continue
        if prefixes is not None and not name.startswith(prefixes):
            continue
        if not isinstance(meta, dict):
            raise ValueError(f"{path}: malformed metadata for tensor {name!r}")
        dtype_name = meta.get("dtype")
        shape = meta.get("shape")
        offsets = meta.get("data_offsets")
        if (
            not isinstance(dtype_name, str)
            or dtype_name not in _SAFETENSORS_DTYPES
            or not isinstance(shape, list)
            or not isinstance(offsets, list)
            or len(offsets) != 2
        ):
            raise ValueError(f"{path}: unsupported or malformed tensor entry {name!r}")

        start, end = int(offsets[0]), int(offsets[1])
        if start < 0 or end < start or end > body_len:
            raise ValueError(f"{path}: invalid data offsets [{start}, {end}] for {name!r}")

        dtype = np.dtype(_SAFETENSORS_DTYPES[dtype_name])
        tensor_shape = tuple(int(dim) for dim in shape)
        expected_bytes = int(np.prod(tensor_shape, dtype=np.int64)) * dtype.itemsize
        if end - start != expected_bytes:
            raise ValueError(
                f"{path}: tensor {name!r} byte length {end - start} does not match "
                f"shape {tensor_shape} and dtype {dtype_name}"
            )
        array = np.frombuffer(
            body, dtype=dtype, count=expected_bytes // dtype.itemsize, offset=start
        )
        tensors[name] = array.reshape(tensor_shape).copy()

    return tensors


def build_gate_function(
    weights: Mapping[str, np.ndarray],
    vision_config: Mapping[str, Any],
    prompts: Mapping[str, Mapping[str, Any]],
) -> Any:
    """Build a concrete-signature ``tf.function`` for the TinyCLIP photo gate.

    Input: ``[1, 224, 224, 3]`` float32 RGB normalized to ``[-1, 1]`` (matching the app).
    Output: ``[1, 3]`` float32 scores in ``[0, 1]`` ordered ``(coffee, cacao, banana)``.
    """
    import tensorflow as tf

    hidden_size = int(vision_config["hidden_size"])
    num_heads = int(vision_config["num_attention_heads"])
    num_layers = int(vision_config["num_hidden_layers"])
    patch_size = int(vision_config["patch_size"])
    hidden_act = str(vision_config.get("hidden_act", "quick_gelu"))
    layer_norm_eps = float(vision_config.get("layer_norm_eps", 1e-5))

    if IMAGE_SIZE % patch_size != 0:
        raise ValueError(f"patch_size {patch_size} does not divide {IMAGE_SIZE}")
    if hidden_size % num_heads != 0:
        raise ValueError(f"hidden_size {hidden_size} is not divisible by num_heads {num_heads}")

    head_dim = hidden_size // num_heads
    num_tokens = (IMAGE_SIZE // patch_size) ** 2 + 1
    vision_prefix = "vision_model."

    def const(arr: np.ndarray | Sequence[float]) -> Any:
        return tf.constant(np.asarray(arr, dtype=np.float32))

    def layer_norm(x: Any, prefix: str) -> Any:
        mean = tf.reduce_mean(x, axis=-1, keepdims=True)
        var = tf.reduce_mean(tf.math.squared_difference(x, mean), axis=-1, keepdims=True)
        normed = (x - mean) * tf.math.rsqrt(var + layer_norm_eps)
        return normed * const(weights[f"{prefix}.weight"]) + const(weights[f"{prefix}.bias"])

    def linear(x: Any, prefix: str) -> Any:
        return tf.nn.bias_add(
            tf.matmul(x, const(weights[f"{prefix}.weight"].T)),
            const(weights[f"{prefix}.bias"]),
        )

    def activation(x: Any) -> Any:
        if hidden_act == "quick_gelu":
            return x * tf.sigmoid(1.702 * x)
        return tf.nn.gelu(x)

    clip_mean = const(CLIP_MEAN)
    clip_std = const(CLIP_STD)
    attn_scale = float(head_dim**-0.5)

    patch_kernel = const(
        weights[f"{vision_prefix}embeddings.patch_embedding.weight"].transpose(2, 3, 1, 0)
    )
    class_emb = const(weights[f"{vision_prefix}embeddings.class_embedding"].reshape(1, hidden_size))
    pos_emb = const(weights[f"{vision_prefix}embeddings.position_embedding.weight"])
    visual_proj_t = const(weights["visual_projection.weight"].T)

    prompt_mats: list[tuple[Any, int]] = []
    for crop in CROPS:
        pos = np.asarray(prompts[crop]["pos"], dtype=np.float32)
        neg = np.asarray(prompts[crop]["neg"], dtype=np.float32)
        if pos.ndim != 2 or neg.ndim != 2 or pos.shape[0] == 0 or neg.shape[0] == 0:
            raise ValueError(f"Invalid prompt embedding shapes for crop {crop!r}")
        combined = np.concatenate([pos, neg], axis=0)
        prompt_mats.append((const(combined.T), int(pos.shape[0])))

    def gate_fn(x: Any) -> Any:
        # Input is the app's [-1, 1] RGB tensor; map back to [0, 1] then CLIP mean/std.
        x = ((x + 1.0) * 0.5 - clip_mean) / clip_std
        x = tf.nn.conv2d(x, patch_kernel, strides=patch_size, padding="VALID")
        x = tf.reshape(x, [num_tokens - 1, hidden_size])
        x = tf.concat([class_emb, x], axis=0) + pos_emb
        x = layer_norm(x, f"{vision_prefix}pre_layrnorm")

        for idx in range(num_layers):
            layer_prefix = f"{vision_prefix}encoder.layers.{idx}."
            normed = layer_norm(x, f"{layer_prefix}layer_norm1")

            def split_heads(tensor: Any) -> Any:
                return tf.transpose(
                    tf.reshape(tensor, [num_tokens, num_heads, head_dim]),
                    [1, 0, 2],
                )

            q = split_heads(linear(normed, f"{layer_prefix}self_attn.q_proj"))
            k = split_heads(linear(normed, f"{layer_prefix}self_attn.k_proj"))
            v = split_heads(linear(normed, f"{layer_prefix}self_attn.v_proj"))
            attn = tf.nn.softmax(tf.matmul(q, k, transpose_b=True) * attn_scale)
            attn_out = tf.reshape(
                tf.transpose(tf.matmul(attn, v), [1, 0, 2]),
                [num_tokens, hidden_size],
            )
            x = x + linear(attn_out, f"{layer_prefix}self_attn.out_proj")

            mlp_hidden = activation(
                linear(layer_norm(x, f"{layer_prefix}layer_norm2"), f"{layer_prefix}mlp.fc1")
            )
            x = x + linear(mlp_hidden, f"{layer_prefix}mlp.fc2")

        cls_token = layer_norm(x[:1], f"{vision_prefix}post_layernorm")
        embedding = tf.matmul(cls_token, visual_proj_t)
        embedding = embedding * tf.math.rsqrt(
            tf.reduce_sum(embedding * embedding, axis=-1, keepdims=True)
        )

        outputs: list[Any] = []
        for prompt_mat_t, n_pos in prompt_mats:
            probs = tf.nn.softmax(SOFTMAX_SCALE * tf.matmul(embedding, prompt_mat_t))
            outputs.append(tf.reduce_sum(probs[:, :n_pos], axis=-1, keepdims=True))
        return tf.concat(outputs, axis=-1)

    return tf.function(
        gate_fn,
        input_signature=[tf.TensorSpec([1, IMAGE_SIZE, IMAGE_SIZE, 3], tf.float32)],
    )


def convert_to_tflite(
    fn: Any,
    quantization: Literal["int8", "fp16"] = "int8",
) -> bytes:
    """Convert a photo gate ``tf.function`` to dynamic-range int8 or float16 TFLite bytes."""
    if quantization not in ("int8", "fp16"):
        raise ValueError(f"Unsupported quantization {quantization!r}; expected 'int8' or 'fp16'")

    import tensorflow as tf

    converter = tf.lite.TFLiteConverter.from_concrete_functions([fn.get_concrete_function()])
    converter.optimizations = [tf.lite.Optimize.DEFAULT]
    if quantization == "fp16":
        converter.target_spec.supported_types = [tf.float16]
    return bytes(converter.convert())


def _create_tflite_interpreter(model_source: Path | bytes) -> Any:
    """Create a LiteRT / TFLite interpreter from a file path or raw bytes."""
    interpreter_cls: Any
    try:
        from ai_edge_litert.interpreter import Interpreter as LiteRtInterpreter

        interpreter_cls = LiteRtInterpreter
    except ImportError:
        import tensorflow as tf

        interpreter_cls = tf.lite.Interpreter

    if isinstance(model_source, Path):
        return interpreter_cls(model_path=str(model_source))
    return interpreter_cls(model_content=model_source)


def run_tflite_gate(model_source: Path | bytes, inputs: np.ndarray) -> np.ndarray:
    """Run a photo gate TFLite model over ``(N, 224, 224, 3)`` float32 tensors.

    Returns an ``(N, 3)`` float32 array in ``(coffee, cacao, banana)`` order.
    """
    batch = np.asarray(inputs, dtype=np.float32)
    if batch.ndim != 4 or batch.shape[1:] != (IMAGE_SIZE, IMAGE_SIZE, 3):
        raise ValueError(f"Expected inputs of shape (N, {IMAGE_SIZE}, {IMAGE_SIZE}, 3)")
    if batch.shape[0] == 0:
        return np.empty((0, len(CROPS)), dtype=np.float32)

    interpreter = _create_tflite_interpreter(model_source)
    interpreter.allocate_tensors()
    input_index = interpreter.get_input_details()[0]["index"]
    output_index = interpreter.get_output_details()[0]["index"]

    outputs: list[np.ndarray] = []
    for sample in batch:
        interpreter.set_tensor(input_index, sample[np.newaxis, ...])
        interpreter.invoke()
        outputs.append(np.asarray(interpreter.get_tensor(output_index)[0], dtype=np.float32))
    return np.stack(outputs, axis=0)


def crop_scores(
    image_embeddings: np.ndarray,
    positive: np.ndarray,
    negative: np.ndarray,
    scale: float = SOFTMAX_SCALE,
) -> np.ndarray:
    """Compute per-image crop scores as the softmax mass on positive prompts."""
    img = np.asarray(image_embeddings, dtype=np.float64)
    pos = np.asarray(positive, dtype=np.float64)
    neg = np.asarray(negative, dtype=np.float64)
    if img.ndim != 2 or pos.ndim != 2 or neg.ndim != 2:
        raise ValueError("image_embeddings, positive, and negative must be 2D arrays")
    if pos.shape[0] == 0 or neg.shape[0] == 0:
        raise ValueError("positive and negative prompt arrays must be non-empty")
    if img.shape[1] != pos.shape[1] or img.shape[1] != neg.shape[1]:
        raise ValueError("Embedding dimensions must match across image, positive, and negative")
    if img.shape[0] == 0:
        return np.empty(0, dtype=np.float64)

    logits = scale * np.concatenate([img @ pos.T, img @ neg.T], axis=1)
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    exp_logits = np.exp(shifted)
    scores = np.sum(exp_logits[:, : pos.shape[0]], axis=1) / np.sum(exp_logits, axis=1)
    return np.asarray(scores, dtype=np.float64)


def weighted_threshold(
    scores: np.ndarray,
    sources: Sequence[str] | np.ndarray,
    reject_fraction: float = 0.04,
) -> float:
    """Pick the threshold rejecting at most ``reject_fraction``, with equal weight per source.

    The gate rejects scores strictly below the threshold, so the sample that sets it is
    accepted. The fraction is a ceiling on rejected good photos, not a target to reach.
    """
    score_arr = np.asarray(scores, dtype=np.float64)
    source_list = [str(s) for s in sources]
    if score_arr.ndim != 1 or score_arr.shape[0] == 0:
        raise ValueError("scores must be a non-empty 1D array")
    if len(source_list) != score_arr.shape[0]:
        raise ValueError("scores and sources must have the same length")
    if not 0.0 <= reject_fraction <= 1.0:
        raise ValueError("reject_fraction must be between 0.0 and 1.0")

    counts: dict[str, int] = {}
    for src in source_list:
        counts[src] = counts.get(src, 0) + 1
    weights = np.array([1.0 / counts[src] for src in source_list], dtype=np.float64)

    order = np.argsort(score_arr, kind="mergesort")
    cum_weights = np.cumsum(weights[order]) / np.sum(weights)
    index = int(np.searchsorted(cum_weights, reject_fraction))
    index = min(index, len(order) - 1)
    return float(score_arr[order[index]])


def rejection_rate(scores: np.ndarray, threshold: float) -> float:
    """Return the fraction of scores strictly below ``threshold``."""
    score_arr = np.asarray(scores, dtype=np.float64)
    if score_arr.ndim != 1 or score_arr.shape[0] == 0:
        raise ValueError("scores must be a non-empty 1D array")
    return float(np.mean(score_arr < threshold))


def load_manifest(path: Path) -> list[ManifestEntry]:
    """Read and validate a photo gate evaluation CSV manifest.

    Required columns: ``path,crop,kind``.
    ``kind`` must be one of ``good``, ``non_plant``, ``other_crop``, ``wrong_part``.
    ``crop`` may be empty only when ``kind == "non_plant"`` (evaluated against all crops).
    """
    required = {"path", "crop", "kind"}
    with path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None or not required.issubset(set(reader.fieldnames)):
            raise ValueError(
                f"{path}: manifest must contain columns {sorted(required)}, "
                f"got {reader.fieldnames!r}"
            )
        entries: list[ManifestEntry] = []
        base_dir = path.parent
        for row_num, row in enumerate(reader, start=2):
            raw_path = (row.get("path") or "").strip()
            raw_crop = (row.get("crop") or "").strip()
            raw_kind = (row.get("kind") or "").strip()

            if not raw_path:
                raise ValueError(f"{path}:{row_num}: path must not be empty")
            if raw_kind not in MANIFEST_KINDS:
                raise ValueError(
                    f"{path}:{row_num}: invalid kind {raw_kind!r}; expected one of {MANIFEST_KINDS}"
                )

            crop_value: str | None
            if raw_crop == "":
                if raw_kind != "non_plant":
                    raise ValueError(
                        f"{path}:{row_num}: crop is required when kind is {raw_kind!r}"
                    )
                crop_value = None
            else:
                if raw_crop not in CROPS:
                    raise ValueError(
                        f"{path}:{row_num}: invalid crop {raw_crop!r}; expected one of {CROPS}"
                    )
                crop_value = raw_crop

            img_path = Path(raw_path)
            if not img_path.is_absolute():
                img_path = base_dir / img_path
            entries.append(ManifestEntry(path=img_path, crop=crop_value, kind=raw_kind))

    if not entries:
        raise ValueError(f"{path}: manifest has no rows")
    return entries


def summarize_manifest_scores(
    entries: Sequence[ManifestEntry],
    scores_by_path: Mapping[Path, np.ndarray],
    thresholds: Mapping[str, float] | None = None,
) -> dict[str, Any]:
    """Aggregate per-crop, per-kind rejection statistics from precomputed gate outputs."""
    active_thresholds = dict(THRESHOLDS if thresholds is None else thresholds)
    grouped: dict[str, dict[str, list[float]]] = {
        crop: {kind: [] for kind in MANIFEST_KINDS} for crop in CROPS
    }

    for entry in entries:
        crop_vector = scores_by_path[entry.path]
        target_crops = CROPS if entry.crop is None else (entry.crop,)
        for crop in target_crops:
            crop_idx = CROPS.index(crop)
            grouped[crop][entry.kind].append(float(crop_vector[crop_idx]))

    crops_report: dict[str, Any] = {}
    for crop in CROPS:
        threshold = float(active_thresholds[crop])
        kinds_report: dict[str, Any] = {}
        for kind in MANIFEST_KINDS:
            values = grouped[crop][kind]
            n = len(values)
            if n == 0:
                kinds_report[kind] = {
                    "n": 0,
                    "rejected": 0,
                    "rejection_rate": None,
                    "rejected_pct": None,
                }
            else:
                arr = np.asarray(values, dtype=np.float64)
                rate = rejection_rate(arr, threshold)
                rejected_count = int(np.sum(arr < threshold))
                kinds_report[kind] = {
                    "n": n,
                    "rejected": rejected_count,
                    "rejection_rate": round(rate, 6),
                    "rejected_pct": round(rate * 100.0, 2),
                }

        non_plant_rate = kinds_report["non_plant"]["rejection_rate"]
        good_rate = kinds_report["good"]["rejection_rate"]
        meets_non_plant = (
            None if non_plant_rate is None else bool(non_plant_rate >= NON_PLANT_MIN_REJECTION)
        )
        meets_good = None if good_rate is None else bool(good_rate <= GOOD_MAX_REJECTION)
        meets_all = (
            None
            if meets_non_plant is None or meets_good is None
            else bool(meets_non_plant and meets_good)
        )

        crops_report[crop] = {
            "threshold": threshold,
            "by_kind": kinds_report,
            "meets_non_plant_target": meets_non_plant,
            "meets_good_target": meets_good,
            "meets_targets": meets_all,
        }

    return {
        "targets": {
            "non_plant_min_rejection": NON_PLANT_MIN_REJECTION,
            "good_max_rejection": GOOD_MAX_REJECTION,
        },
        "crops": crops_report,
    }


def app_jpeg_round_trip(image: Image.Image) -> Image.Image:
    """Encode and decode an image as the app does before normalizing it (JPEG, quality 95).

    Mirrors ``preprocessImageUri`` in ``app/src/ml/preprocess.ts``.
    """
    from PIL import Image

    buffer = io.BytesIO()
    image.save(buffer, format="JPEG", quality=APP_JPEG_QUALITY)
    buffer.seek(0)
    with Image.open(buffer) as decoded:
        return decoded.convert("RGB")


def evaluate_manifest(
    model_path: Path,
    manifest_path: Path,
    thresholds: Mapping[str, float] | None = None,
) -> dict[str, Any]:
    """Preprocess manifest images like the app, run the TFLite gate, and summarize.

    The JPEG round trip matches the app. The resize is Pillow bilinear, as in training: the
    Android resizer is not available here, so scores next to a threshold can still differ.
    """
    from healthycropping_ml.preprocess import image_to_normalized_tensor, load_clean_rgb_image

    entries = load_manifest(manifest_path)
    unique_paths = list(dict.fromkeys(entry.path for entry in entries))

    tensors: list[np.ndarray] = []
    for img_path in unique_paths:
        image = load_clean_rgb_image(img_path, image_size=IMAGE_SIZE)
        if image is None:
            raise ValueError(f"Failed to load image: {img_path}")
        tensors.append(image_to_normalized_tensor(app_jpeg_round_trip(image)))

    batch = np.stack(tensors, axis=0)
    raw_scores = run_tflite_gate(model_path, batch)
    scores_by_path = {img_path: raw_scores[idx] for idx, img_path in enumerate(unique_paths)}
    report = summarize_manifest_scores(entries, scores_by_path, thresholds=thresholds)
    report["model"] = str(model_path)
    report["manifest"] = str(manifest_path)
    return report


def format_evaluation_report(report: Mapping[str, Any]) -> str:
    """Format an evaluation report dictionary into a plain-text summary table."""
    lines: list[str] = []
    lines.append(
        "Photo gate evaluation "
        f"(targets: non_plant >= {NON_PLANT_MIN_REJECTION * 100:.0f}%, "
        f"good <= {GOOD_MAX_REJECTION * 100:.0f}%)"
    )
    crops_data = report["crops"]
    for crop in CROPS:
        crop_info = crops_data[crop]
        threshold = crop_info["threshold"]
        status_np = _format_check(crop_info["meets_non_plant_target"])
        status_good = _format_check(crop_info["meets_good_target"])
        status_all = _format_check(crop_info["meets_targets"])
        lines.append(
            f"\n[{crop}] threshold={threshold:.4f} | "
            f"non_plant>=95%: {status_np} | good<=5%: {status_good} | overall: {status_all}"
        )
        for kind in MANIFEST_KINDS:
            stats = crop_info["by_kind"][kind]
            n = stats["n"]
            if n == 0:
                lines.append(f"  {kind:<12} n=0       rejected=n/a")
            else:
                lines.append(
                    f"  {kind:<12} n={n:<7d} rejected={stats['rejected_pct']:6.2f}% "
                    f"({stats['rejected']}/{n})"
                )
    return "\n".join(lines) + "\n"


def _format_check(flag: bool | None) -> str:
    if flag is None:
        return "N/A"
    return "PASS" if flag else "FAIL"
