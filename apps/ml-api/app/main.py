from __future__ import annotations

import os
from pathlib import Path
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.models import (
    ApproveGenerateRequest,
    ApproveGenerateResponse,
    ClassifyRequest,
    ClassifyResponse,
    RemoveBackgroundRequest,
    RemoveBackgroundResponse,
    TextureModelPrepareRequest,
    TextureModelPrepareResponse,
)
from app.services.classifier import classify_random
from app.services.image_ops import decode_base64_image, encode_png_data_url, remove_near_white_background
from app.services.texture_builder import prepare_texture_model_artifacts

app = FastAPI(title="AR Learning ML API", version="0.1.0")

PROJECT_ROOT = Path(__file__).resolve().parents[1]
GENERATED_DIR = PROJECT_ROOT / "generated"
TEXTURES_DIR = GENERATED_DIR / "textures"
MANIFESTS_DIR = GENERATED_DIR / "manifests"
ML_API_PUBLIC_BASE_URL = os.getenv("ML_API_PUBLIC_BASE_URL", "https://localhost:8000")
MODEL_ASSET_BASE_URL = os.getenv("MODEL_ASSET_BASE_URL", "https://localhost:3000/models")

TEXTURES_DIR.mkdir(parents=True, exist_ok=True)
MANIFESTS_DIR.mkdir(parents=True, exist_ok=True)

app.mount("/generated", StaticFiles(directory=str(GENERATED_DIR)), name="generated")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict:
    return {"service": "ml-api", "status": "ok"}


@app.post("/v1/remove-background", response_model=RemoveBackgroundResponse)
def remove_background(payload: RemoveBackgroundRequest) -> RemoveBackgroundResponse:
    try:
        image = decode_base64_image(payload.image_base64)
        isolated, removed_pixels = remove_near_white_background(image, payload.white_threshold)
        encoded_image = encode_png_data_url(isolated)
        return RemoveBackgroundResponse(
            processed_image_base64=encoded_image, removed_pixel_count=removed_pixels
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Background removal failed.") from exc


@app.post("/v1/classify", response_model=ClassifyResponse)
def classify(payload: ClassifyRequest) -> ClassifyResponse:
    try:
        _ = decode_base64_image(payload.image_base64)
        label, confidence, inference_id = classify_random(payload.candidate_labels)
        return ClassifyResponse(
            predicted_label=label, confidence=confidence, inference_id=inference_id
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Classification pipeline failed.") from exc


@app.post("/v1/prepare-texture-model", response_model=TextureModelPrepareResponse)
def prepare_texture_model(payload: TextureModelPrepareRequest) -> TextureModelPrepareResponse:
    try:
        isolated_image = decode_base64_image(payload.isolated_image_base64)
        inference_id = payload.inference_id or str(uuid4())
        build_result = prepare_texture_model_artifacts(
            isolated_image=isolated_image,
            predicted_label=payload.predicted_label,
            inference_id=inference_id,
            texture_size=payload.texture_size,
            textures_dir=TEXTURES_DIR,
            manifests_dir=MANIFESTS_DIR,
            ml_api_public_base_url=ML_API_PUBLIC_BASE_URL,
            model_asset_base_url=MODEL_ASSET_BASE_URL,
        )
        return TextureModelPrepareResponse(
            predicted_label=payload.predicted_label,
            model_asset_key=build_result.model_asset_key,
            model_asset_url=build_result.model_asset_url,
            texture_asset_url=build_result.texture_asset_url,
            texture_width=build_result.texture_width,
            texture_height=build_result.texture_height,
            palette_hex=build_result.palette_hex,
            material_slot=build_result.material_slot,
            uv_strategy=build_result.uv_strategy,
            idle_animation_name=build_result.idle_animation_name,
            manifest_url=build_result.manifest_url,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Texture/model preparation failed.") from exc


@app.post("/v1/approve-generate-ar", response_model=ApproveGenerateResponse)
def approve_generate_ar(payload: ApproveGenerateRequest) -> ApproveGenerateResponse:
    try:
        image = decode_base64_image(payload.image_base64)
        isolated, _ = remove_near_white_background(image, payload.white_threshold)
        isolated_data_url = encode_png_data_url(isolated)
        label, confidence, inference_id = classify_random(payload.candidate_labels)
        build_result = prepare_texture_model_artifacts(
            isolated_image=isolated,
            predicted_label=label,
            inference_id=inference_id,
            texture_size=payload.texture_size,
            textures_dir=TEXTURES_DIR,
            manifests_dir=MANIFESTS_DIR,
            ml_api_public_base_url=ML_API_PUBLIC_BASE_URL,
            model_asset_base_url=MODEL_ASSET_BASE_URL,
        )
        return ApproveGenerateResponse(
            student_id=payload.student_id,
            predicted_label=label,
            confidence=confidence,
            inference_id=inference_id,
            isolated_image_base64=isolated_data_url,
            model_asset_key=build_result.model_asset_key,
            model_asset_url=build_result.model_asset_url,
            texture_asset_url=build_result.texture_asset_url,
            texture_width=build_result.texture_width,
            texture_height=build_result.texture_height,
            palette_hex=build_result.palette_hex,
            material_slot=build_result.material_slot,
            uv_strategy=build_result.uv_strategy,
            idle_animation_name=build_result.idle_animation_name,
            manifest_url=build_result.manifest_url,
            message="Approved. Dummy classification completed. Model handoff payload generated.",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail="Approval pipeline failed.") from exc
