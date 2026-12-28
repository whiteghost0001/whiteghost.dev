"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, Stars, Html } from "@react-three/drei";
import * as THREE from "three";
import type { Skill } from "@/data/skills";

const GLOBE_RADIUS = 2.1;

const CATEGORY_COLORS: Record<Skill["category"], { light: string; dark: string }> = {
  FRONTEND: { light: "#0284c7", dark: "#38bdf8" },
  BLOCKCHAIN: { light: "#7c3aed", dark: "#a855f7" },
  BACKEND: { light: "#d97706", dark: "#f59e0b" },
  TOOLS: { light: "#059669", dark: "#10b981" },
};

interface SkillsGlobeProps {
  skills: Skill[];
  selectedCategory: string;
  selectedSkill: Skill | null;
  onSelectSkill: (skill: Skill) => void;
  hoveredSkillName: string | null;
  onHoverSkill: (name: string | null) => void;
  isLight: boolean;
  /** Stops the R3F render loop entirely (e.g. while a boot overlay covers the page). */
  paused?: boolean;
}

/** Evenly distributes `total` points across a sphere surface (golden-angle spiral). */
function fibonacciSpherePoint(index: number, total: number, radius: number): THREE.Vector3 {
  const offset = 2 / total;
  const increment = Math.PI * (3 - Math.sqrt(5));
  const y = index * offset - 1 + offset / 2;
  const r = Math.sqrt(Math.max(0, 1 - y * y));
  const phi = index * increment;
  return new THREE.Vector3(Math.cos(phi) * r * radius, y * radius, Math.sin(phi) * r * radius);
}

/** Points along a curve bowed outward from the globe surface, like a flight-path arc. */
function buildArcPoints(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const dist = a.distanceTo(b);
  mid.normalize().multiplyScalar(GLOBE_RADIUS + dist * 0.4);
  const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
  return curve.getPoints(24);
}

function GlobeScene({
  skills,
  selectedCategory,
  selectedSkill,
  onSelectSkill,
  hoveredSkillName,
  onHoverSkill,
  isLight,
  reducedMotion,
}: SkillsGlobeProps & { reducedMotion: boolean }) {
  const coreRef = useRef<THREE.Mesh>(null);

  const pins = useMemo(
    () =>
      skills.map((skill, idx) => ({
        skill,
        position: fibonacciSpherePoint(idx, skills.length, GLOBE_RADIUS),
      })),
    [skills]
  );

  // Chain consecutive same-category skills into a small constellation of arcs.
  const arcs = useMemo(() => {
    const result: { points: THREE.Vector3[]; color: string; a: Skill; b: Skill }[] = [];
    for (let i = 0; i < pins.length - 1; i++) {
      const current = pins[i];
      const next = pins[i + 1];
      if (current.skill.category !== next.skill.category) continue;
      result.push({
        points: buildArcPoints(current.position, next.position),
        color: CATEGORY_COLORS[current.skill.category][isLight ? "light" : "dark"],
        a: current.skill,
        b: next.skill,
      });
    }
    return result;
  }, [pins, isLight]);

  useFrame(({ clock }) => {
    if (coreRef.current) {
      const t = reducedMotion ? 0 : clock.getElapsedTime();
      coreRef.current.rotation.y = t * 0.08;
      coreRef.current.rotation.x = Math.sin(t * 0.1) * 0.05;
    }
  });

  return (
    <group>
      {/* Glowing inner core */}
      <mesh ref={coreRef}>
        <icosahedronGeometry args={[GLOBE_RADIUS * 0.55, 1]} />
        <meshStandardMaterial
          color={isLight ? "#06b6d4" : "#38bdf8"}
          emissive={isLight ? "#0891b2" : "#0ea5e9"}
          emissiveIntensity={0.6}
          transparent
          opacity={0.35}
          roughness={0.3}
        />
      </mesh>

      {/* Outer wireframe "grid" skin */}
      <mesh>
        <icosahedronGeometry args={[GLOBE_RADIUS, 2]} />
        <meshBasicMaterial
          color={isLight ? "#0284c7" : "#38bdf8"}
          wireframe
          transparent
          opacity={isLight ? 0.3 : 0.4}
        />
      </mesh>

      {/* Constellation arcs between related skills */}
      {arcs.map((arc, i) => {
        const filteredOut =
          selectedCategory !== "ALL" &&
          (arc.a.category !== selectedCategory || arc.b.category !== selectedCategory);
        return <Arc key={i} points={arc.points} color={arc.color} opacity={filteredOut ? 0.04 : 0.35} />;
      })}

      {/* Skill pins */}
      {pins.map(({ skill, position }) => (
        <Pin
          key={skill.name}
          skill={skill}
          position={position}
          color={CATEGORY_COLORS[skill.category][isLight ? "light" : "dark"]}
          isFilteredOut={selectedCategory !== "ALL" && skill.category !== selectedCategory}
          isHovered={hoveredSkillName === skill.name}
          isSelected={selectedSkill?.name === skill.name}
          isLight={isLight}
          onSelect={() => onSelectSkill(skill)}
          onHoverChange={(hovered) => onHoverSkill(hovered ? skill.name : null)}
        />
      ))}
    </group>
  );
}

function Arc({ points, color, opacity }: { points: THREE.Vector3[]; color: string; opacity: number }) {
  const geometry = useMemo(() => new THREE.BufferGeometry().setFromPoints(points), [points]);
  return (
    <primitive object={new THREE.Line(geometry, new THREE.LineBasicMaterial({ color, transparent: true, opacity }))} />
  );
}

function Pin({
  skill,
  position,
  color,
  isFilteredOut,
  isHovered,
  isSelected,
  isLight,
  onSelect,
  onHoverChange,
}: {
  skill: Skill;
  position: THREE.Vector3;
  color: string;
  isFilteredOut: boolean;
  isHovered: boolean;
  isSelected: boolean;
  isLight: boolean;
  onSelect: () => void;
  onHoverChange: (hovered: boolean) => void;
}) {
  const scale = isSelected || isHovered ? 1.8 : 1;
  const opacity = isFilteredOut ? 0.15 : 1;

  return (
    <group position={position}>
      <mesh
        scale={scale}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          onHoverChange(true);
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => {
          onHoverChange(false);
          document.body.style.cursor = "auto";
        }}
      >
        <sphereGeometry args={[0.065, 12, 12]} />
        <meshStandardMaterial
          color={isSelected ? color : isLight ? "#ffffff" : "#0d1424"}
          emissive={color}
          emissiveIntensity={isSelected || isHovered ? 1.4 : 0.8}
          transparent
          opacity={opacity}
        />
      </mesh>
      {isHovered && !isFilteredOut && (
        <Html center distanceFactor={8} style={{ pointerEvents: "none" }}>
          <div className="px-2 py-1 rounded-md border border-[var(--accent)] bg-[var(--surface)] text-[10px] font-mono font-bold text-[var(--fg)] whitespace-nowrap shadow-lg">
            {skill.shortLabel}
          </div>
        </Html>
      )}
    </group>
  );
}

export default function SkillsGlobe(props: SkillsGlobeProps) {
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const handler = () => setReducedMotion(mq.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Skip creating the WebGL context entirely while paused (e.g. behind the
  // boot overlay) rather than just stopping its render loop — on low-end or
  // software-rendered GPUs, several concurrent WebGL contexts initializing
  // at once is itself expensive, on top of whatever else is already drawing.
  if (props.paused) {
    return <div className="h-full w-full" aria-hidden="true" />;
  }

  return (
    <Canvas camera={{ position: [0, 0, 5.6], fov: 45 }} dpr={[1, 1.5]} gl={{ antialias: true, alpha: true }}>
      <ambientLight intensity={props.isLight ? 0.9 : 0.5} />
      <pointLight position={[5, 4, 5]} intensity={props.isLight ? 0.6 : 1.1} color={props.isLight ? "#0ea5e9" : "#38bdf8"} />
      <Stars
        radius={55}
        depth={25}
        count={props.isLight ? 900 : 2200}
        factor={props.isLight ? 1.5 : 2.5}
        fade
        speed={reducedMotion ? 0 : 0.4}
        saturation={0}
      />
      <GlobeScene {...props} reducedMotion={reducedMotion} />
      <OrbitControls
        enablePan={false}
        enableZoom={false}
        autoRotate={!reducedMotion}
        autoRotateSpeed={0.7}
        minPolarAngle={Math.PI / 2 - 0.8}
        maxPolarAngle={Math.PI / 2 + 0.8}
      />
    </Canvas>
  );
}
