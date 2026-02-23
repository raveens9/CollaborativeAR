const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

const normalizeApiUrlForDevice = (rawUrl: string): string => {
  if (typeof window === "undefined") {
    return rawUrl;
  }

  try {
    const parsed = new URL(rawUrl);
    if (LOCAL_HOSTNAMES.has(parsed.hostname)) {
      parsed.hostname = window.location.hostname;
    }

    if (window.location.protocol === "https:" && parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }
    return parsed.toString();
  } catch {
    return rawUrl;
  }
};

const resolveMlApiUrl = (): string => {
  const configured = process.env.NEXT_PUBLIC_ML_API_URL?.trim();
  if (configured) {
    return normalizeApiUrlForDevice(configured);
  }

  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "https:" : "http:";
    return `${protocol}//${window.location.hostname}:8000`;
  }

  return "http://localhost:8000";
};

export interface RemoveBackgroundRequest {
  image_base64: string;
  white_threshold?: number;
}

export interface RemoveBackgroundResponse {
  processed_image_base64: string;
  removed_pixel_count: number;
  processed_at: string;
}

export interface ApproveGenerateRequest {
  image_base64: string;
  student_id: string;
  candidate_labels?: string[];
  white_threshold?: number;
  texture_size?: number;
  teacher_note?: string;
}

export interface PrepareTextureModelRequest {
  isolated_image_base64: string;
  predicted_label: string;
  inference_id?: string;
  texture_size?: number;
}

export interface PrepareTextureModelResponse {
  predicted_label: string;
  model_asset_key: string;
  model_asset_url: string;
  texture_asset_url: string;
  texture_width: number;
  texture_height: number;
  palette_hex: string[];
  material_slot: string;
  uv_strategy: string;
  idle_animation_name: string;
  manifest_url: string;
  prepared_at: string;
}

export interface ApproveGenerateResponse {
  approved: boolean;
  student_id: string;
  predicted_label: string;
  confidence: number;
  inference_id: string;
  isolated_image_base64: string;
  model_asset_key: string;
  model_asset_url: string;
  texture_asset_url: string;
  texture_width: number;
  texture_height: number;
  palette_hex: string[];
  material_slot: string;
  uv_strategy: string;
  idle_animation_name: string;
  manifest_url: string;
  message: string;
  approved_at: string;
}

const withTimeout = async (input: RequestInfo | URL, init: RequestInit, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const timeoutHandle = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    window.clearTimeout(timeoutHandle);
  }
};

const parseJsonSafe = async <T>(response: Response): Promise<T> => {
  try {
    return (await response.json()) as T;
  } catch {
    throw new Error("API returned non-JSON response.");
  }
};

const postJson = async <TResponse>(path: string, payload: unknown, timeoutMs = 15_000): Promise<TResponse> => {
  const apiBaseUrl = resolveMlApiUrl();
  let response: Response;
  try {
    response = await withTimeout(
      `${apiBaseUrl}${path}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      timeoutMs
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`ML API timeout after ${timeoutMs}ms.`);
    }
    throw new Error("Failed to reach ML API.");
  }

  const data = await parseJsonSafe<TResponse | { detail?: string }>(response);
  if (!response.ok) {
    const detail =
      typeof data === "object" && data && "detail" in data && typeof data.detail === "string"
        ? data.detail
        : "ML API request failed.";
    throw new Error(detail);
  }

  return data as TResponse;
};

export const removeBackground = (payload: RemoveBackgroundRequest): Promise<RemoveBackgroundResponse> => {
  return postJson<RemoveBackgroundResponse>("/v1/remove-background", payload);
};

export const prepareTextureModel = (
  payload: PrepareTextureModelRequest
): Promise<PrepareTextureModelResponse> => {
  return postJson<PrepareTextureModelResponse>("/v1/prepare-texture-model", payload);
};

export const approveGenerateAr = (payload: ApproveGenerateRequest): Promise<ApproveGenerateResponse> => {
  return postJson<ApproveGenerateResponse>("/v1/approve-generate-ar", payload);
};
