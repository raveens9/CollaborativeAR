# ML API (Modules 2 to 4 handoff backend)

FastAPI service for the teacher approval flow:

- `POST /v1/remove-background`
- `POST /v1/classify`
- `POST /v1/prepare-texture-model`
- `POST /v1/approve-generate-ar`

Module 3 generated artifacts are served from:

- `/generated/textures/<inference_id>.png`
- `/generated/manifests/<inference_id>.json`

These URLs are consumed by Module 4 (`/ar`) to load:

- `model_asset_url` (GLB)
- `texture_asset_url` (PNG texture map)
- `idle_animation_name` (animation hint)

## Run

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 --ssl-keyfile ../../certs/dev-key.pem --ssl-certfile ../../certs/dev-cert.pem
```

For temporary HTTP-only local debugging:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```
