'use client';

import React, { Suspense, useEffect, useRef } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { QUALITY_PRESETS, isMobileDevice } from '@/lib/game/performance';
import { useGameStore } from '@/lib/game/store';
import { Track } from './Track';
import { TrackProps } from './TrackProps';
import { TestingGroundProps } from './TestingGroundProps';
import { Cars } from './Cars';
import { RacingLine } from './RacingLine';
import { Camera } from './Camera';
import { Environment } from './Environment';
import { Effects } from './Effects';
import { GameLoop } from './GameLoop';
import { DevStats } from './DevStats';
import { AdaptiveQuality } from './AdaptiveQuality';
import { AudioBridge } from './AudioBridge';
import { PostFX } from './fx/PostFX';
import { Ghost } from './Ghost';
import { ReplayDirector } from './replay/ReplayDirector';
import { DriverNametags } from './car/DriverNametags';

/** Pre-warms the GPU shader cache for all scene materials so the cutscene doesn't hitch. */
function PrewarmScene() {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    if (isMobileDevice()) return;
    try {
      gl.compile(scene, camera);
    } catch (err) {
      console.debug('Shader prewarm skipped or deferred', err);
    }
  }, [gl, scene, camera]);
  return null;
}

/** Handles webglcontextlost to prevent the browser from destroying the context permanently on mobile. */
function WebGLContextGuard() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    const handleLost = (e: Event) => {
      e.preventDefault();
      console.warn('[GameCanvas] WebGL context lost: prevented default to allow recovery');
    };
    const handleRestored = () => {
      console.info('[GameCanvas] WebGL context restored');
      gl.toneMapping = THREE.ACESFilmicToneMapping;
      gl.toneMappingExposure = 1.1;
    };
    canvas.addEventListener('webglcontextlost', handleLost, false);
    canvas.addEventListener('webglcontextrestored', handleRestored, false);
    return () => {
      canvas.removeEventListener('webglcontextlost', handleLost);
      canvas.removeEventListener('webglcontextrestored', handleRestored);
    };
  }, [gl]);
  return null;
}

/**
 * Scene composition root. Each workstream mounts its components here:
 *  - world/environment: <Environment/>, <Track/>, <TrackProps/>
 *  - cars: <Cars/>
 *  - fx & post-processing: <Effects/>
 *  - cameras: <Camera/>
 *  - simulation bridge: <GameLoop/> (must stay mounted)
 */
export function GameCanvas() {
  // The Canvas is created once per session and never remounted for a quality change: resolution is adjusted live by
  // <AdaptiveQuality/> and tiers (shadows, particles, foliage, post) react through the store. Only the initial
  // resolution is read here; MSAA is off at every tier (SMAA runs inside the composer; LOW has no AA by design),
  // and PostFX switches renderer tone mapping off while its composer is mounted.
  const isMobile = isMobileDevice();
  const currentQuality = useGameStore.getState().quality;
  const initialDpr = useRef(
    isMobile
      ? Math.min(QUALITY_PRESETS[currentQuality].pixelRatio, 0.85)
      : QUALITY_PRESETS[currentQuality].pixelRatio
  ).current;
  const shadows = isMobile ? false : QUALITY_PRESETS[useGameStore((s) => s.quality)].shadows;

  return (
    <div className="relative w-full h-full select-none overflow-hidden bg-slate-900">
      <Canvas
        shadows={shadows}
        dpr={initialDpr}
        // near 1 (was 0.5): depth precision scales with near, and at 0.5 the terrain 0.3 m under the
        // asphalt z-fought through it a few hundred metres out. The closest on-board geometry (halo,
        // steering wheel) is still >2 units from the cockpit eye.
        camera={{ position: [0, 30, -100], fov: 65, near: 1, far: 14000 }}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
      >
        <Suspense fallback={null}>
          <Environment />
          <Track />
          <TrackProps />
          <TestingGroundProps />
          <Cars />
          <RacingLine />
          <Ghost />
          <Effects />
          <Camera />
          <DriverNametags />
          <ReplayDirector />
          <PostFX />
          <PrewarmScene />
        </Suspense>
        <GameLoop />
        <AdaptiveQuality />
        <DevStats />
        <AudioBridge />
        <WebGLContextGuard />
      </Canvas>
    </div>
  );
}
