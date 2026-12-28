"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const ORBIT_LABELS = ["REACT", "NEXT.JS", "TS", "SOLIDITY", "RUST", "STELLAR"];

function makeLabelTexture(text: string, color: string): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.font = "bold 36px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

interface Hero3DSceneProps {
  /** Skip per-frame rendering while this canvas is hidden behind another full-screen layer. */
  paused?: boolean;
}

export default function Hero3DScene({ paused = false }: Hero3DSceneProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isLight, setIsLight] = useState(false);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    const checkTheme = () => setIsLight(document.documentElement.classList.contains("light"));
    checkTheme();
    const observer = new MutationObserver(checkTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const accent = isLight ? "#06B6D4" : "#38bdf8";
    const accentDim = isLight ? "#0e7490" : "#0ea5e9";
    const coreColor = isLight ? "#111827" : "#e2e8f0";

    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = container.clientWidth || 1;
    let height = container.clientHeight || 1;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0, 6.2);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const group = new THREE.Group();
    scene.add(group);

    // Central wireframe core
    const coreGeo = new THREE.IcosahedronGeometry(1.35, 1);
    const wireGeo = new THREE.WireframeGeometry(coreGeo);
    const wireMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.55 });
    const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
    group.add(wireMesh);

    const innerGeo = new THREE.IcosahedronGeometry(0.4, 0);
    const innerMat = new THREE.MeshBasicMaterial({ color: accent });
    const innerMesh = new THREE.Mesh(innerGeo, innerMat);
    group.add(innerMesh);

    // Orbiting tech-stack nodes
    interface OrbitNode {
      pivot: THREE.Object3D;
      speed: number;
      sprite: THREE.Sprite;
      texture: THREE.Texture;
    }
    const orbitNodes: OrbitNode[] = [];

    ORBIT_LABELS.forEach((label, idx) => {
      const pivot = new THREE.Object3D();
      pivot.rotation.x = (idx % 3) * 0.6 + 0.3;
      pivot.rotation.z = idx * 0.9;
      group.add(pivot);

      const radius = 2.15 + (idx % 3) * 0.35;
      const nodeGeo = new THREE.SphereGeometry(0.09, 16, 16);
      const nodeMat = new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? accent : accentDim });
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      node.position.set(radius, 0, 0);
      pivot.add(node);

      const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(radius, 0, 0)]);
      const lineMat = new THREE.LineBasicMaterial({ color: accent, transparent: true, opacity: 0.25 });
      pivot.add(new THREE.Line(lineGeo, lineMat));

      const texture = makeLabelTexture(label, accent);
      const spriteMat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.scale.set(0.9, 0.22, 1);
      sprite.position.set(radius, 0.22, 0);
      pivot.add(sprite);

      orbitNodes.push({ pivot, speed: (idx % 2 === 0 ? 1 : -1) * (0.08 + (idx % 3) * 0.03), sprite, texture });
    });

    void coreColor;

    // Mouse-reactive parallax tilt
    const target = { x: 0, y: 0 };
    const current = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      target.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      target.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    const handlePointerLeave = () => {
      target.x = 0;
      target.y = 0;
    };
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("pointerleave", handlePointerLeave);

    let rafId = 0;
    let time = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || pausedRef.current) return;

      if (!prefersReducedMotion) {
        time += 0.01;
        group.rotation.y += 0.0025;
        orbitNodes.forEach((n) => {
          n.pivot.rotation.y += n.speed * 0.02;
        });
        wireMesh.rotation.x = Math.sin(time * 0.3) * 0.08;
      }

      current.x += (target.x - current.x) * 0.06;
      current.y += (target.y - current.y) * 0.06;
      group.rotation.x = -current.y * 0.35;
      group.rotation.z = current.x * 0.12;

      renderer.render(scene, camera);
    };
    animate();

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      width = container.clientWidth || 1;
      height = container.clientHeight || 1;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    });
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("pointerleave", handlePointerLeave);

      wireGeo.dispose();
      wireMat.dispose();
      innerGeo.dispose();
      innerMat.dispose();
      orbitNodes.forEach((n) => {
        n.texture.dispose();
        (n.sprite.material as THREE.SpriteMaterial).dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isLight]);

  return (
    <div
      ref={containerRef}
      className="h-56 w-full sm:h-64 cursor-grab active:cursor-grabbing"
      aria-hidden="true"
    />
  );
}
