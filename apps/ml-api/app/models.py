from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class RemoveBackgroundRequest(BaseModel):
    image_base64: str = Field(..., min_length=10, description="Input image as base64 string or data URL.")
    white_threshold: int = Field(default=245, ge=0, le=255)


class RemoveBackgroundResponse(BaseModel):
    processed_image_base64: str
    removed_pixel_count: int
    processed_at: str = Field(default_factory=_now_iso)


class ClassifyRequest(BaseModel):
    image_base64: str = Field(..., min_length=10)
    candidate_labels: List[str] = Field(default_factory=lambda: ["Letter_A", "Letter_B", "Letter_C"])

    @field_validator("candidate_labels")
    @classmethod
    def validate_candidate_labels(cls, labels: List[str]) -> List[str]:
        if len(labels) == 0:
            raise ValueError("candidate_labels must contain at least one label.")
        return labels


class ClassifyResponse(BaseModel):
    predicted_label: str
    confidence: float
    inference_id: str
    inferred_at: str = Field(default_factory=_now_iso)


class ApproveGenerateRequest(BaseModel):
    image_base64: str = Field(..., min_length=10)
    student_id: str = Field(..., min_length=1)
    candidate_labels: List[str] = Field(default_factory=lambda: ["Letter_A", "Letter_B", "Letter_C"])
    white_threshold: int = Field(default=245, ge=0, le=255)
    texture_size: int = Field(default=1024, ge=256, le=2048)
    teacher_note: Optional[str] = None


class TextureModelPrepareRequest(BaseModel):
    isolated_image_base64: str = Field(..., min_length=10)
    predicted_label: str = Field(..., min_length=1)
    inference_id: Optional[str] = Field(default=None, min_length=1)
    texture_size: int = Field(default=1024, ge=256, le=2048)


class TextureModelPrepareResponse(BaseModel):
    predicted_label: str
    model_asset_key: str
    model_asset_url: str
    texture_asset_url: str
    texture_width: int
    texture_height: int
    palette_hex: List[str]
    material_slot: str
    uv_strategy: str
    idle_animation_name: str
    manifest_url: str
    prepared_at: str = Field(default_factory=_now_iso)


class ApproveGenerateResponse(BaseModel):
    approved: bool = True
    student_id: str
    predicted_label: str
    confidence: float
    inference_id: str
    isolated_image_base64: str
    model_asset_key: str
    model_asset_url: str
    texture_asset_url: str
    texture_width: int
    texture_height: int
    palette_hex: List[str]
    material_slot: str
    uv_strategy: str
    idle_animation_name: str
    manifest_url: str
    message: str
    approved_at: str = Field(default_factory=_now_iso)
