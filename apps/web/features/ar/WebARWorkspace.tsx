"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { WebARScene } from "../../components/ar/WebARScene";
import { toDeviceAccessibleUrl } from "../../lib/ar-handoff";
import { fetchArManifest, type ArModelManifest } from "../../lib/ar-manifest";

interface ResolvedArPayload {
  predictedLabel: string;
  modelAssetUrl: string;
  textureAssetUrl: string;
  idleAnimationName: string;
  manifestUrl?: string;
}

const resolveFromQuery = (searchParams: URLSearchParams): ResolvedArPayload | null => {
  const modelAssetUrl = searchParams.get("model");
  const textureAssetUrl = searchParams.get("texture");
  const predictedLabel = searchParams.get("label") ?? "Unknown";
  const idleAnimationName = searchParams.get("idleAnimation") ?? "Idle";

  if (!modelAssetUrl || !textureAssetUrl) {
    return null;
  }

  const currentHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const currentProtocol = typeof window !== "undefined" ? window.location.protocol : "https:";
  return {
    predictedLabel,
    modelAssetUrl: toDeviceAccessibleUrl(modelAssetUrl, currentHost, currentProtocol),
    textureAssetUrl: toDeviceAccessibleUrl(textureAssetUrl, currentHost, currentProtocol),
    idleAnimationName
  };
};

const mapManifestToPayload = (manifest: ArModelManifest, manifestUrl: string): ResolvedArPayload => {
  const currentHost = typeof window !== "undefined" ? window.location.hostname : "localhost";
  const currentProtocol = typeof window !== "undefined" ? window.location.protocol : "https:";
  return {
    predictedLabel: manifest.predicted_label,
    modelAssetUrl: toDeviceAccessibleUrl(manifest.model_asset_url, currentHost, currentProtocol),
    textureAssetUrl: toDeviceAccessibleUrl(manifest.texture_asset_url, currentHost, currentProtocol),
    idleAnimationName: manifest.idle_animation_name ?? "Idle",
    manifestUrl: toDeviceAccessibleUrl(manifestUrl, currentHost, currentProtocol)
  };
};

export const WebARWorkspace = () => {
  const searchParams = useSearchParams();
  const manifestUrl = searchParams.get("manifest");
  const [resolvedPayload, setResolvedPayload] = useState<ResolvedArPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const queryPayload = useMemo(() => resolveFromQuery(searchParams), [searchParams]);

  useEffect(() => {
    let canceled = false;
    const run = async () => {
      setLoading(true);
      setErrorMessage("");
      setResolvedPayload(null);
      try {
        if (manifestUrl) {
          const manifest = await fetchArManifest(manifestUrl);
          if (!canceled) {
            setResolvedPayload(mapManifestToPayload(manifest, manifestUrl));
          }
          return;
        }

        if (queryPayload) {
          if (!canceled) {
            setResolvedPayload(queryPayload);
          }
          return;
        }

        if (!canceled) {
          setErrorMessage("Missing AR payload. Provide a manifest URL or model/texture query params.");
        }
      } catch (error) {
        if (!canceled) {
          setErrorMessage(error instanceof Error ? error.message : "Failed to load AR payload.");
        }
      } finally {
        if (!canceled) {
          setLoading(false);
        }
      }
    };

    run();
    return () => {
      canceled = true;
    };
  }, [manifestUrl, queryPayload]);

  return (
    <main className="min-h-screen bg-paper p-4 md:p-6">
      <header className="mb-4 rounded-2xl border border-indigo-100 bg-white px-4 py-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-bold text-ink">Module 4: AR Delivery</h1>
            <p className="text-sm text-indigo-600">
              Loads textured model output from Module 3 and starts immersive WebAR.
            </p>
          </div>
          <Link href="/teacher" className="rounded-lg border border-indigo-200 px-3 py-1.5 text-sm text-indigo-700">
            Back to Madam View
          </Link>
        </div>
      </header>

      {loading ? (
        <div className="rounded-2xl border border-indigo-100 bg-white p-6 text-sm text-indigo-600 shadow-sm">
          Loading AR payload...
        </div>
      ) : null}

      {errorMessage ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm font-medium text-rose-700 shadow-sm">
          {errorMessage}
        </div>
      ) : null}

      {resolvedPayload ? (
        <div className="space-y-3">
          <WebARScene
            modelUrl={resolvedPayload.modelAssetUrl}
            textureUrl={resolvedPayload.textureAssetUrl}
            predictedLabel={resolvedPayload.predictedLabel}
            idleAnimationName={resolvedPayload.idleAnimationName}
          />
          <section className="rounded-2xl border border-indigo-100 bg-white p-3 text-xs text-indigo-600 shadow-sm">
            <p className="break-all">
              <span className="font-semibold text-ink">Model URL:</span> {resolvedPayload.modelAssetUrl}
            </p>
            <p className="mt-1 break-all">
              <span className="font-semibold text-ink">Texture URL:</span> {resolvedPayload.textureAssetUrl}
            </p>
            {resolvedPayload.manifestUrl ? (
              <p className="mt-1 break-all">
                <span className="font-semibold text-ink">Manifest URL:</span> {resolvedPayload.manifestUrl}
              </p>
            ) : null}
          </section>
        </div>
      ) : null}
    </main>
  );
};
