"use client";

/* eslint-disable react/no-unknown-property -- three.js props, read by React Three Fiber rather than the DOM. */

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useMotionValueEvent, type MotionValue } from "motion/react";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";

import {
  buildFormations,
  buildSeeds,
  STAGE_COUNT,
  type Formation,
  type Layout,
} from "./formations";
import { stageAt, type StageHold } from "./stage";

/*
 * Every point carries where it is now (`position`) and where it is going
 * (`aTo`). The scene only ever holds two formations; crossing into a new
 * chapter swaps which two.
 */
const VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uMix;
  uniform float uIntro;
  uniform float uWave;
  uniform float uSize;
  uniform vec3 uPointer;
  uniform float uPointerStrength;

  attribute vec3 aTo;
  attribute vec3 aFromColor;
  attribute vec3 aToColor;
  attribute vec4 aSeed;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // Each point sets off at its own moment, so a morph pours rather than snaps.
    float m = clamp(uMix * 1.4 - aSeed.w * 0.4, 0.0, 1.0);
    m = m * m * (3.0 - 2.0 * m);
    vec3 p = mix(position, aTo, m);

    // Mid-flight, points swing wide on arcs of their own; at rest they barely breathe.
    float flight = sin(m * 3.14159265);
    vec3 phase = aSeed.xyz * 6.2831853;
    vec3 sway = vec3(
      sin(uTime * 0.50 + phase.x),
      cos(uTime * 0.43 + phase.y),
      sin(uTime * 0.37 + phase.z)
    );
    p += sway * (0.025 + flight * (0.35 + aSeed.x * 0.9));

    // Swells roll across the field chapter.
    p.y += uWave * (sin(p.x * 0.9 + uTime * 0.9) * 0.22 + cos(p.z * 0.7 + uTime * 0.7) * 0.22);

    // The opening: every point arrives from somewhere far off.
    float arrive = clamp(uIntro * 1.5 - aSeed.w * 0.5, 0.0, 1.0);
    arrive = 1.0 - pow(1.0 - arrive, 3.0);
    vec3 origin = (aSeed.xyz - 0.5) * vec3(30.0, 18.0, 24.0);
    p = mix(origin, p, arrive);

    // Points part around the cursor and brighten as they do.
    vec2 away = p.xy - uPointer.xy;
    float reach = smoothstep(1.3, 0.0, length(away)) * uPointerStrength;
    p.xy += normalize(away + 1e-4) * reach * 0.55;
    p.z += reach * 0.4;

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;

    // One point in sixteen is a wide, faint halo: a cheap bloom that makes
    // every shape glow without a post-processing pass.
    float halo = step(0.94, aSeed.z);
    gl_PointSize = uSize * (0.55 + aSeed.y * 0.9) * mix(1.0, 5.0, halo) * (1.0 + reach * 0.6) / -view.z;

    // Nearer points are a touch brighter, so depth reads even in a still frame.
    float near = smoothstep(-14.0, -5.0, view.z);
    vColor = mix(aFromColor, aToColor, m) * (0.7 + near * 0.5) * (1.0 + reach * 0.8);
    vAlpha = (0.78 + 0.22 * sin(uTime * 1.7 + aSeed.x * 40.0)) * arrive * mix(1.0, 0.08, halo);
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float glow = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(vColor, glow * glow * vAlpha * uOpacity);
    #include <colorspace_fragment>
  }
`;

type Pointer = { x: number; y: number; active: boolean };

const scratch = new THREE.Vector3();
const inverse = new THREE.Matrix4();

function write(geometry: THREE.BufferGeometry, name: string, values: Float32Array) {
  const attribute = geometry.getAttribute(name) as THREE.BufferAttribute;
  (attribute.array as Float32Array).set(values);
  attribute.needsUpdate = true;
}

function Particles({
  layout,
  scrollY,
  holds,
  pointer,
  still,
}: {
  layout: Layout;
  scrollY: MotionValue<number>;
  holds: RefObject<StageHold[]>;
  pointer: RefObject<Pointer>;
  still: boolean;
}) {
  const count = layout === "wide" ? 9000 : 4200;
  const formations = useMemo(() => buildFormations(count, layout), [count, layout]);
  const seeds = useMemo(() => buildSeeds(count), [count]);
  const initial = useMemo(() => start(formations), [formations]);
  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uMix: { value: 0 },
      uIntro: { value: 0 },
      uWave: { value: 0 },
      uSize: { value: 24 },
      uPointer: { value: new THREE.Vector3(99, 99, 0) },
      uPointerStrength: { value: 0 },
      uOpacity: { value: 1 },
    }),
    [],
  );

  const cloud = useRef<THREE.Points>(null);
  const geometry = useRef<THREE.BufferGeometry>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const stage = useRef<number | null>(null);
  const pair = useRef(0);
  /** Which formations the buffers were last filled from; a new layout means refilling. */
  const filled = useRef<Formation[] | null>(null);

  useFrame((state, delta) => {
    const points = cloud.current;
    const shape = geometry.current;
    const shader = material.current;
    if (!points || !shape || !shader) return;
    const u = shader.uniforms as typeof uniforms;

    const target = stageAt(scrollY.get() + state.size.height / 2, holds.current);
    // Arriving mid-page starts the story where the reader is, not at the top.
    stage.current ??= target;
    stage.current = still
      ? target
      : THREE.MathUtils.damp(stage.current, target, 2.4, delta);

    const at = THREE.MathUtils.clamp(stage.current, 0, STAGE_COUNT - 1);
    const from = Math.min(Math.floor(at), STAGE_COUNT - 2);
    const mix = at - from;
    if (from !== pair.current || filled.current !== formations) {
      const a = formations[from];
      const b = formations[from + 1];
      if (a && b) {
        write(shape, "position", a.positions);
        write(shape, "aFromColor", a.colors);
        write(shape, "aTo", b.positions);
        write(shape, "aToColor", b.colors);
      }
      pair.current = from;
      filled.current = formations;
    }

    u.uMix.value = still ? Math.round(mix) : mix;
    u.uWave.value = Math.max(0, 1 - Math.abs(at - 4));
    u.uSize.value =
      Math.min(40, Math.max(22, (state.size.height / 900) * 31)) * state.viewport.dpr;
    if (still) {
      u.uIntro.value = 1;
    } else {
      u.uTime.value += delta;
      u.uIntro.value = Math.min(1, u.uIntro.value + delta / 2.8);
    }

    // The whole field sways a little, and leans with the cursor, so every
    // shape shows its depth; the camera drifts the other way for parallax.
    const cursor = pointer.current;
    const { camera } = state;
    const lean = still || !cursor.active ? { x: 0, y: 0 } : cursor;
    const sway = still ? 0 : Math.sin(u.uTime.value * 0.22) * 0.1;
    points.rotation.y = THREE.MathUtils.damp(
      points.rotation.y,
      lean.x * 0.22 + sway,
      2.5,
      delta,
    );
    points.rotation.x = THREE.MathUtils.damp(
      points.rotation.x,
      -lean.y * 0.1,
      2.5,
      delta,
    );
    camera.position.x = THREE.MathUtils.damp(camera.position.x, lean.x * 0.35, 2, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, lean.y * 0.2, 2, delta);
    camera.lookAt(0, 0, -3);

    // The cursor, as a point on the plane through the middle of the scene,
    // in the field's own (swaying) coordinates.
    u.uPointerStrength.value = THREE.MathUtils.damp(
      u.uPointerStrength.value,
      cursor.active && !still ? 1 : 0,
      3,
      delta,
    );
    if (cursor.active) {
      scratch
        .set(cursor.x, cursor.y, 0.5)
        .unproject(camera)
        .sub(camera.position)
        .normalize();
      u.uPointer.value
        .copy(camera.position)
        .addScaledVector(scratch, -camera.position.z / scratch.z);
      points.updateMatrixWorld();
      u.uPointer.value.applyMatrix4(inverse.copy(points.matrixWorld).invert());
    }
  });

  return (
    <points ref={cloud} frustumCulled={false}>
      <bufferGeometry key={layout} ref={geometry}>
        <bufferAttribute attach="attributes-position" args={[initial.from, 3]} />
        <bufferAttribute attach="attributes-aFromColor" args={[initial.fromColor, 3]} />
        <bufferAttribute attach="attributes-aTo" args={[initial.to, 3]} />
        <bufferAttribute attach="attributes-aToColor" args={[initial.toColor, 3]} />
        <bufferAttribute attach="attributes-aSeed" args={[seeds, 4]} />
      </bufferGeometry>
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={VERTEX}
        fragmentShader={FRAGMENT}
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
      />
    </points>
  );
}

/** Copies of the first two formations, which the scene then overwrites as the story moves. */
function start(formations: Formation[]) {
  const [a, b] = formations;
  return {
    from: a?.positions.slice() ?? new Float32Array(),
    fromColor: a?.colors.slice() ?? new Float32Array(),
    to: b?.positions.slice() ?? new Float32Array(),
    toColor: b?.colors.slice() ?? new Float32Array(),
  };
}

/** With reduced motion the canvas draws on demand: once per scroll, never per frame. */
function RedrawOnScroll({ scrollY }: { scrollY: MotionValue<number> }) {
  const invalidate = useThree((state) => state.invalidate);
  useMotionValueEvent(scrollY, "change", () => {
    invalidate();
  });
  return null;
}

export default function StoryScene({
  scrollY,
  holds,
  layout,
  running,
  onReady,
}: {
  scrollY: MotionValue<number>;
  holds: RefObject<StageHold[]>;
  layout: Layout;
  /** False once the story has scrolled out of sight; the canvas stops drawing. */
  running: boolean;
  onReady: () => void;
}) {
  const reduce = useReducedMotion();
  const pointer = useRef<Pointer>({ x: 0, y: 0, active: false });

  // Mouse and pen only: on a touchscreen the same movement is a scroll.
  useEffect(() => {
    function onMove(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      pointer.current = {
        x: (event.clientX / window.innerWidth) * 2 - 1,
        y: -((event.clientY / window.innerHeight) * 2 - 1),
        active: true,
      };
    }
    function onLeave() {
      pointer.current = { ...pointer.current, active: false };
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <Canvas
      frameloop={!running ? "never" : reduce ? "demand" : "always"}
      dpr={[1, 1.5]}
      camera={{ position: [0, 0, 8], fov: 40, near: 0.1, far: 60 }}
      gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
      onCreated={onReady}
      fallback={null}
    >
      <Particles
        layout={layout}
        scrollY={scrollY}
        holds={holds}
        pointer={pointer}
        still={reduce}
      />
      {reduce ? <RedrawOnScroll scrollY={scrollY} /> : null}
    </Canvas>
  );
}
