import type { ArReadyPayload } from "@ar/shared";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "::1"]);

const tryParseUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

export const toDeviceAccessibleUrl = (
  inputUrl: string,
  currentHostname: string,
  currentProtocol?: string
): string => {
  const parsed = tryParseUrl(inputUrl);
  if (!parsed) {
    return inputUrl;
  }

  const shouldReplace = LOCAL_HOSTNAMES.has(parsed.hostname) && currentHostname.trim().length > 0;
  if (!shouldReplace) {
    if (currentProtocol && currentProtocol === "https:" && parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }
    return parsed.toString();
  }

  parsed.hostname = currentHostname;
  if (currentProtocol && currentProtocol === "https:" && parsed.protocol === "http:") {
    parsed.protocol = "https:";
  }
  return parsed.toString();
};

export const normalizeArPayloadUrls = (
  payload: ArReadyPayload,
  currentHostname: string,
  currentProtocol?: string
): ArReadyPayload => {
  return {
    ...payload,
    manifestUrl: payload.manifestUrl
      ? toDeviceAccessibleUrl(payload.manifestUrl, currentHostname, currentProtocol)
      : undefined,
    modelAssetUrl: payload.modelAssetUrl
      ? toDeviceAccessibleUrl(payload.modelAssetUrl, currentHostname, currentProtocol)
      : undefined,
    textureAssetUrl: payload.textureAssetUrl
      ? toDeviceAccessibleUrl(payload.textureAssetUrl, currentHostname, currentProtocol)
      : undefined
  };
};

export const buildArRouteUrl = (payload: ArReadyPayload): string => {
  if (payload.manifestUrl) {
    return `/ar?manifest=${encodeURIComponent(payload.manifestUrl)}&label=${encodeURIComponent(
      payload.predictedLabel
    )}&idleAnimation=${encodeURIComponent(payload.idleAnimationName)}`;
  }

  const model = payload.modelAssetUrl ?? "";
  const texture = payload.textureAssetUrl ?? "";
  return `/ar?model=${encodeURIComponent(model)}&texture=${encodeURIComponent(texture)}&label=${encodeURIComponent(
    payload.predictedLabel
  )}&idleAnimation=${encodeURIComponent(payload.idleAnimationName)}`;
};
