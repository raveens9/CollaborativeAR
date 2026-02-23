export interface ArModelManifest {
  inference_id: string;
  predicted_label: string;
  model_asset_key: string;
  model_asset_url: string;
  texture_asset_url: string;
  texture_width: number;
  texture_height: number;
  palette_hex: string[];
  material_slot: string;
  uv_strategy: string;
  idle_animation_name?: string;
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

export const fetchArManifest = async (manifestUrl: string, timeoutMs = 12_000): Promise<ArModelManifest> => {
  let response: Response;
  try {
    response = await withTimeout(manifestUrl, { method: "GET" }, timeoutMs);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error(`Manifest request timed out after ${timeoutMs}ms.`);
    }
    throw new Error("Failed to reach manifest URL.");
  }

  if (!response.ok) {
    throw new Error(`Manifest request failed (${response.status}).`);
  }

  const data = (await response.json()) as Partial<ArModelManifest>;
  if (!data.model_asset_url || !data.texture_asset_url || !data.predicted_label) {
    throw new Error("Manifest is missing required model/texture fields.");
  }

  return {
    inference_id: data.inference_id ?? "unknown",
    predicted_label: data.predicted_label,
    model_asset_key: data.model_asset_key ?? "",
    model_asset_url: data.model_asset_url,
    texture_asset_url: data.texture_asset_url,
    texture_width: data.texture_width ?? 1024,
    texture_height: data.texture_height ?? 1024,
    palette_hex: data.palette_hex ?? [],
    material_slot: data.material_slot ?? "baseColorTexture",
    uv_strategy: data.uv_strategy ?? "repeat",
    idle_animation_name: data.idle_animation_name ?? "Idle"
  };
};
