# AR Learning Platform - Modules 1 to 4

Module 1 implements a realtime collaborative drawing workflow with:

- Student fullscreen canvas (`/student`)
- Teacher dashboard with live student grid and collaborative editing (`/teacher`)
- Express + Socket.io realtime backend
- Shared strict TypeScript contracts across client/server

Module 2 adds:

- Teacher actions: `Remove Background` and `Approve & Generate AR`
- FastAPI ML service with:
  - near-white background removal
  - dummy random classification (`Letter_A`, `Letter_B`, `Letter_C`)
  - approval endpoint that returns classification + model handoff key
- Timeout-safe frontend ML API client calls

Module 3 adds:

- Palette extraction from isolated drawings
- Texture map generation from child drawings
- Class-to-model mapping (`Letter_A/B/C -> .glb`)
- Static artifact hosting for generated textures and manifests:
  - `/generated/textures/<inference_id>.png`
  - `/generated/manifests/<inference_id>.json`

Module 4 adds:

- WebAR route: `/ar`
- React Three Fiber rendering with `@react-three/fiber`
- WebXR integration with `@react-three/xr`
- GLTF loading/animation playback with `@react-three/drei`
- Automatic idle animation trigger when model loads
- Teacher-to-student AR realtime handoff (`ar:publish` -> `ar:ready`)
- Surface hit-test + tap-to-place model projection in AR

## Project Structure

- `apps/web`: Next.js App Router frontend + Tailwind CSS
- `apps/realtime`: Node.js + Express + Socket.io server
- `apps/ml-api`: FastAPI ML service (dummy classification + preprocessing)
- `packages/shared`: shared event contracts and Zod schemas

## Run Locally

1. Install dependencies:

```bash
npm install
```

2. Generate development TLS certificates:

```bash
npm run cert:generate
```

Optional for LAN certificate SAN:

```bash
LAN_IP=192.168.1.25 npm run cert:generate
```

3. Start frontend and realtime server in HTTPS mode:

```bash
npm run dev
```

4. In a separate terminal, start FastAPI in HTTPS mode:

```bash
cd apps/ml-api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000 --ssl-keyfile ../../certs/dev-key.pem --ssl-certfile ../../certs/dev-cert.pem
```

Optional: run all three together (requires `uvicorn` available in shell path):

```bash
npm run dev:full
```

5. Open:

- Student: [https://localhost:3000/student](https://localhost:3000/student)
- Teacher: [https://localhost:3000/teacher](https://localhost:3000/teacher)
- AR route (launched from teacher approval panel): [https://localhost:3000/ar](https://localhost:3000/ar)

Phone testing:

- Open the web app using your laptop LAN IP, for example `https://192.168.1.25:3000`.
- Keep phone and laptop on the same network.
- The app now rewrites `localhost` model/manifest URLs to the current device host automatically.
- If WebXR still does not start, trust the certificate on your phone (mkcert-generated certificates are preferred).
- If browser shows `ERR_SSL_KEY_USAGE_INCOMPATIBLE`, regenerate certs with `npm run cert:generate` and restart all servers.

## Environment Variables

Copy `.env.example` and adjust if required.

- `NEXT_PUBLIC_REALTIME_URL`: public socket URL used by Next.js client
- `NEXT_PUBLIC_ML_API_URL`: ML API base URL used by teacher actions
- `FRONTEND_ORIGIN`: allowed CORS origins for realtime backend (comma-separated), example: `https://localhost:3000,https://127.0.0.1:3000`
- `REALTIME_PORT`: realtime backend port
- `ML_API_PUBLIC_BASE_URL`: public base URL used in generated texture/manifest links
- `MODEL_ASSET_BASE_URL`: public base URL used for mapped model asset links
- `ALLOW_ALL_ORIGINS`: when `true`, realtime server accepts any origin (recommended for local dev + phone testing)
- `TLS_ENABLED`: when `true`, realtime server starts with TLS
- `TLS_KEY_PATH`: realtime TLS key file path
- `TLS_CERT_PATH`: realtime TLS certificate file path
