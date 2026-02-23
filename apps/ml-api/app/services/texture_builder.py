from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw


@dataclass
class TextureBuildResult:
    model_asset_key: str
    model_asset_url: str
    texture_asset_url: str
    texture_width: int
    texture_height: int
    palette_hex: List[str]
    material_slot: str
    uv_strategy: str
    manifest_url: str
    idle_animation_name: str


MODEL_ASSET_MAP: Dict[str, str] = {
    "Letter_A": "Letter_A.glb",
    "Letter_B": "Letter_B.glb",
    "Letter_C": "Letter_C.glb",
}


def _to_hex(rgb: Tuple[int, int, int]) -> str:
    return f"#{rgb[0]:02x}{rgb[1]:02x}{rgb[2]:02x}"


def _hex_to_rgba(color: str, alpha: int = 255) -> Tuple[int, int, int, int]:
    normalized = color.lstrip("#")
    return (
        int(normalized[0:2], 16),
        int(normalized[2:4], 16),
        int(normalized[4:6], 16),
        alpha,
    )


def _extract_palette(isolated_image: Image.Image, max_colors: int = 5) -> List[str]:
    rgba = isolated_image.convert("RGBA").resize((256, 256), Image.Resampling.LANCZOS)
    bins: Dict[Tuple[int, int, int], int] = {}

    for r, g, b, a in rgba.getdata():
        if a < 24:
            continue
        key = (r // 16 * 16, g // 16 * 16, b // 16 * 16)
        bins[key] = bins.get(key, 0) + 1

    if not bins:
        return ["#ff7d54", "#43b8a8", "#2d4cb0"]

    top = sorted(bins.items(), key=lambda entry: entry[1], reverse=True)[:max_colors]
    palette = [_to_hex(rgb) for rgb, _ in top]

    while len(palette) < 3:
        palette.append(palette[-1])
    return palette


def _compose_texture_map(isolated_image: Image.Image, palette_hex: List[str], texture_size: int) -> Image.Image:
    texture = Image.new("RGBA", (texture_size, texture_size), _hex_to_rgba(palette_hex[0]))
    draw = ImageDraw.Draw(texture)

    band_count = max(1, len(palette_hex))
    band_height = max(1, texture_size // band_count)
    for index, color in enumerate(palette_hex):
        y1 = index * band_height
        y2 = texture_size if index == band_count - 1 else (index + 1) * band_height
        draw.rectangle((0, y1, texture_size, y2), fill=_hex_to_rgba(color))

    drawing = isolated_image.convert("RGBA")
    drawing_bbox = drawing.getbbox()
    if drawing_bbox:
        drawing = drawing.crop(drawing_bbox)

    max_overlay_size = int(texture_size * 0.58)
    drawing.thumbnail((max_overlay_size, max_overlay_size), Image.Resampling.LANCZOS)

    overlay_positions = [
        (texture_size // 2, texture_size // 2),
        (texture_size // 4, texture_size // 4),
        (texture_size * 3 // 4, texture_size // 4),
        (texture_size // 4, texture_size * 3 // 4),
        (texture_size * 3 // 4, texture_size * 3 // 4),
    ]

    for idx, (center_x, center_y) in enumerate(overlay_positions):
        overlay = drawing.copy()
        alpha_scale = 230 if idx == 0 else 140
        alpha_channel = overlay.split()[3].point(lambda value: int(value * alpha_scale / 255))
        overlay.putalpha(alpha_channel)
        top_left = (center_x - overlay.width // 2, center_y - overlay.height // 2)
        texture.paste(overlay, top_left, overlay)

    return texture


def _resolve_model_asset_key(predicted_label: str) -> str:
    if predicted_label in MODEL_ASSET_MAP:
        return MODEL_ASSET_MAP[predicted_label]
    normalized = predicted_label.replace(" ", "_")
    return f"{normalized}.glb"


def prepare_texture_model_artifacts(
    *,
    isolated_image: Image.Image,
    predicted_label: str,
    inference_id: str,
    texture_size: int,
    textures_dir: Path,
    manifests_dir: Path,
    ml_api_public_base_url: str,
    model_asset_base_url: str,
) -> TextureBuildResult:
    textures_dir.mkdir(parents=True, exist_ok=True)
    manifests_dir.mkdir(parents=True, exist_ok=True)

    palette_hex = _extract_palette(isolated_image)
    texture_map = _compose_texture_map(isolated_image, palette_hex, texture_size)
    texture_file_name = f"{inference_id}.png"
    manifest_file_name = f"{inference_id}.json"
    texture_output = textures_dir / texture_file_name
    manifest_output = manifests_dir / manifest_file_name
    texture_map.save(texture_output, format="PNG")

    model_asset_key = _resolve_model_asset_key(predicted_label)
    texture_asset_url = f"{ml_api_public_base_url.rstrip('/')}/generated/textures/{texture_file_name}"
    model_asset_url = f"{model_asset_base_url.rstrip('/')}/{model_asset_key}"
    manifest_url = f"{ml_api_public_base_url.rstrip('/')}/generated/manifests/{manifest_file_name}"

    manifest_payload = {
        "inference_id": inference_id,
        "predicted_label": predicted_label,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "model_asset_key": model_asset_key,
        "model_asset_url": model_asset_url,
        "texture_asset_url": texture_asset_url,
        "texture_width": texture_size,
        "texture_height": texture_size,
        "palette_hex": palette_hex,
        "material_slot": "baseColorTexture",
        "uv_strategy": "repeat",
        "idle_animation_name": "Idle",
    }
    manifest_output.write_text(json.dumps(manifest_payload, indent=2), encoding="utf-8")

    return TextureBuildResult(
        model_asset_key=model_asset_key,
        model_asset_url=model_asset_url,
        texture_asset_url=texture_asset_url,
        texture_width=texture_size,
        texture_height=texture_size,
        palette_hex=palette_hex,
        material_slot="baseColorTexture",
        uv_strategy="repeat",
        manifest_url=manifest_url,
        idle_animation_name="Idle",
    )
