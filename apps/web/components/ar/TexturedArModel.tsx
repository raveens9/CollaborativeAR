"use client";

import { useAnimations, useGLTF, useTexture } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import type { Group, Material, Mesh, Texture } from "three";
import { RepeatWrapping, SRGBColorSpace } from "three";

interface TexturedArModelProps {
  modelUrl: string;
  textureUrl: string;
  idleAnimationName: string;
  scale?: number;
  position?: [number, number, number];
  quaternion?: [number, number, number, number];
}

const applyTextureToScene = (scene: Group, texture: Texture): void => {
  scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) {
      return;
    }

    const materials: Material[] = Array.isArray(mesh.material)
      ? mesh.material
      : [mesh.material];
    for (const material of materials) {
      const candidate = material as Material & { map?: Texture | null };
      if (!("map" in candidate)) {
        continue;
      }
      candidate.map = texture;
      candidate.needsUpdate = true;
    }
  });
};

export const TexturedArModel = ({
  modelUrl,
  textureUrl,
  idleAnimationName,
  scale = 0.55,
  position = [0, -0.35, -1.2],
  quaternion = [0, 0, 0, 1]
}: TexturedArModelProps) => {
  const groupRef = useRef<Group>(null);
  const gltf = useGLTF(modelUrl);
  const texture = useTexture(textureUrl);
  const scene = useMemo(() => gltf.scene.clone(true), [gltf.scene]);
  const { actions, names } = useAnimations(gltf.animations, groupRef);

  useEffect(() => {
    texture.flipY = false;
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(1, 1);
    texture.needsUpdate = true;
    applyTextureToScene(scene, texture);
  }, [scene, texture]);

  useEffect(() => {
    const lowerHint = idleAnimationName.toLowerCase();
    const animationName =
      names.find((name) => name.toLowerCase() === lowerHint) ??
      names.find((name) => name.toLowerCase().includes(lowerHint)) ??
      names.find((name) => name.toLowerCase().includes("idle")) ??
      names[0];

    if (!animationName) {
      return;
    }

    const action = actions[animationName];
    if (!action) {
      return;
    }

    action.reset().fadeIn(0.2).play();
    return () => {
      action.fadeOut(0.2);
      action.stop();
    };
  }, [actions, idleAnimationName, names]);

  return (
    <group ref={groupRef} position={position} quaternion={quaternion} scale={scale}>
      <primitive object={scene} />
    </group>
  );
};

useGLTF.preload("/models/Letter_A.glb");
