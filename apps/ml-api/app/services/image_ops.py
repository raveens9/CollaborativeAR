from __future__ import annotations

import base64
from io import BytesIO
from typing import Tuple

from PIL import Image


def _strip_data_url_prefix(image_base64: str) -> str:
    if "," in image_base64 and image_base64.lower().startswith("data:"):
        return image_base64.split(",", 1)[1]
    return image_base64


def decode_base64_image(image_base64: str) -> Image.Image:
    try:
        raw_base64 = _strip_data_url_prefix(image_base64)
        image_bytes = base64.b64decode(raw_base64, validate=True)
        image = Image.open(BytesIO(image_bytes)).convert("RGBA")
        return image
    except Exception as exc:
        raise ValueError("Invalid base64 image payload.") from exc


def encode_png_data_url(image: Image.Image) -> str:
    output = BytesIO()
    image.save(output, format="PNG")
    encoded = base64.b64encode(output.getvalue()).decode("utf-8")
    return f"data:image/png;base64,{encoded}"


def remove_near_white_background(image: Image.Image, threshold: int) -> Tuple[Image.Image, int]:
    rgba = image.convert("RGBA")
    pixels = rgba.load()
    width, height = rgba.size
    removed_pixel_count = 0

    for y in range(height):
        for x in range(width):
            r, g, b, a = pixels[x, y]
            if r >= threshold and g >= threshold and b >= threshold and a > 0:
                pixels[x, y] = (r, g, b, 0)
                removed_pixel_count += 1

    return rgba, removed_pixel_count
