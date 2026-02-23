"use client";

import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { XR, createXRStore, useXR, useXRHitTest, useXRInputSourceEvent } from "@react-three/xr";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Matrix4, Quaternion, Vector3 } from "three";
import { TexturedArModel } from "./TexturedArModel";

interface WebARSceneProps {
  modelUrl: string;
  textureUrl: string;
  predictedLabel: string;
  idleAnimationName: string;
}

interface Pose {
  position: [number, number, number];
  quaternion: [number, number, number, number];
}

const DEFAULT_PREVIEW_POSE: Pose = {
  position: [0, -0.35, -1.2],
  quaternion: [0, 0, 0, 1]
};

interface ArPlacementContentProps {
  modelUrl: string;
  textureUrl: string;
  idleAnimationName: string;
  resetSignal: number;
  placeInFrontSignal: number;
  onPlacementChanged: (placed: boolean) => void;
}

const ArPlacementContent = ({
  modelUrl,
  textureUrl,
  idleAnimationName,
  resetSignal,
  placeInFrontSignal,
  onPlacementChanged
}: ArPlacementContentProps) => {
  const isInAr = useXR((state) => state.mode === "immersive-ar");
  const { camera } = useThree();
  const [reticlePose, setReticlePose] = useState<Pose | null>(null);
  const [placedPose, setPlacedPose] = useState<Pose | null>(null);
  const latestHitPoseRef = useRef<Pose | null>(null);
  const hasAutoPlacedRef = useRef(false);
  const matrix = useMemo(() => new Matrix4(), []);
  const position = useMemo(() => new Vector3(), []);
  const quaternion = useMemo(() => new Quaternion(), []);
  const scale = useMemo(() => new Vector3(), []);
  const forward = useMemo(() => new Vector3(), []);

  useEffect(() => {
    setPlacedPose(null);
    hasAutoPlacedRef.current = false;
    onPlacementChanged(false);
  }, [onPlacementChanged, resetSignal]);

  useXRHitTest(
    (results, getWorldMatrix) => {
      if (!isInAr) {
        return;
      }

      if (results.length === 0) {
        latestHitPoseRef.current = null;
        setReticlePose(null);
        return;
      }

      if (!getWorldMatrix(matrix, results[0])) {
        return;
      }

      matrix.decompose(position, quaternion, scale);
      const pose: Pose = {
        position: [position.x, position.y, position.z],
        quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w]
      };
      latestHitPoseRef.current = pose;
      setReticlePose(pose);
    },
    "viewer",
    ["plane", "mesh"]
  );

  const placeAtReticle = useCallback(() => {
    const pose = latestHitPoseRef.current;
    if (!pose || !isInAr) {
      return;
    }

    const placed: Pose = {
      position: [pose.position[0], pose.position[1] + 0.02, pose.position[2]],
      quaternion: pose.quaternion
    };
    setPlacedPose(placed);
    onPlacementChanged(true);
  }, [isInAr, onPlacementChanged]);

  const placeInFront = useCallback(() => {
    if (!isInAr) {
      return;
    }

    camera.updateMatrixWorld();
    const cameraPosition = new Vector3();
    camera.getWorldPosition(cameraPosition);
    camera.getWorldDirection(forward);

    const target = cameraPosition.clone().add(forward.multiplyScalar(1.2));
    target.y = Math.max(0.05, target.y - 0.25);

    camera.getWorldQuaternion(quaternion);
    const placed: Pose = {
      position: [target.x, target.y, target.z],
      quaternion: [quaternion.x, quaternion.y, quaternion.z, quaternion.w]
    };
    setPlacedPose(placed);
    onPlacementChanged(true);
  }, [camera, forward, isInAr, onPlacementChanged, quaternion]);

  useEffect(() => {
    if (!isInAr || hasAutoPlacedRef.current) {
      return;
    }
    hasAutoPlacedRef.current = true;
    placeInFront();
  }, [isInAr, placeInFront]);

  useEffect(() => {
    if (!isInAr) {
      return;
    }
    placeInFront();
  }, [isInAr, placeInFront, placeInFrontSignal]);

  useXRInputSourceEvent(
    "all",
    "select",
    () => {
      placeAtReticle();
    },
    [placeAtReticle]
  );

  const renderPose = isInAr ? placedPose ?? null : DEFAULT_PREVIEW_POSE;

  return (
    <>
      {isInAr && !placedPose && reticlePose ? (
        <mesh position={reticlePose.position}>
          <sphereGeometry args={[0.03, 18, 18]} />
          <meshBasicMaterial color="#ff7d54" transparent opacity={0.85} />
        </mesh>
      ) : null}

      {renderPose ? (
        <TexturedArModel
          modelUrl={modelUrl}
          textureUrl={textureUrl}
          idleAnimationName={idleAnimationName}
          position={renderPose.position}
          quaternion={renderPose.quaternion}
        />
      ) : null}
    </>
  );
};

export const WebARScene = ({ modelUrl, textureUrl, predictedLabel, idleAnimationName }: WebARSceneProps) => {
  const xrStore = useMemo(
    () =>
      createXRStore({
        hitTest: true,
        planeDetection: true,
        meshDetection: true
      }),
    []
  );
  const [sessionError, setSessionError] = useState<string>("");
  const [isEnteringAr, setIsEnteringAr] = useState(false);
  const [placementResetSignal, setPlacementResetSignal] = useState(0);
  const [placeInFrontSignal, setPlaceInFrontSignal] = useState(0);
  const [isPlacedInAr, setIsPlacedInAr] = useState(false);

  const enterAr = async (): Promise<void> => {
    setSessionError("");
    setIsEnteringAr(true);
    try {
      await xrStore.enterAR();
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to start AR session. Confirm WebXR is supported on this device/browser.";
      setSessionError(message);
    } finally {
      setIsEnteringAr(false);
    }
  };

  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-ink">WebAR Preview</h2>
          <p className="text-sm text-indigo-600">Model: {predictedLabel}</p>
        </div>
        <button
          type="button"
          onClick={enterAr}
          disabled={isEnteringAr}
          className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-2 text-sm font-semibold text-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isEnteringAr ? "Launching AR..." : "Start AR Session"}
        </button>
        <button
          type="button"
          onClick={() => setPlaceInFrontSignal((value) => value + 1)}
          className="rounded-lg border border-calm/40 bg-calm/10 px-4 py-2 text-sm font-semibold text-calm"
        >
          Place In Front
        </button>
        <button
          type="button"
          onClick={() => setPlacementResetSignal((value) => value + 1)}
          className="rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700"
        >
          Reset Placement
        </button>
      </div>

      <div className="h-[64vh] overflow-hidden rounded-xl border border-indigo-200 bg-gradient-to-b from-indigo-50 to-white">
        <Canvas camera={{ position: [0, 0.7, 2], fov: 46 }} gl={{ antialias: true, alpha: true }}>
          <ambientLight intensity={0.9} />
          <directionalLight intensity={1.1} position={[3, 5, 2]} />
          <XR store={xrStore}>
            <Suspense fallback={null}>
              <ArPlacementContent
                modelUrl={modelUrl}
                textureUrl={textureUrl}
                idleAnimationName={idleAnimationName}
                resetSignal={placementResetSignal}
                placeInFrontSignal={placeInFrontSignal}
                onPlacementChanged={setIsPlacedInAr}
              />
            </Suspense>
          </XR>
          <OrbitControls enablePan={false} minDistance={1.2} maxDistance={4} />
        </Canvas>
      </div>

      {sessionError ? <p className="mt-2 text-sm font-medium text-rose-700">{sessionError}</p> : null}
      <p className="mt-2 text-sm font-medium text-indigo-700">
        In AR: tap screen on a detected surface, or press "Place In Front".
      </p>
      <p className="mt-1 text-xs text-indigo-600">
        Placement status: {isPlacedInAr ? "Placed on detected surface" : "Waiting for placement"}
      </p>
      <p className="mt-2 text-xs text-indigo-600">
        Use Chrome on an AR-capable mobile device. WebXR AR requires HTTPS or localhost.
      </p>
    </section>
  );
};
