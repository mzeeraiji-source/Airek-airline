'use client';

/**
 * Interactive 3D Aircraft Cabin Cutaway & Seat Selector.
 * Synced 1:1 with live SeatRow inventory and seat holds.
 */

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { afterDraw, detectSoftwareWebGL } from './threeUtils';
import type { SeatCell, SeatRow } from '@/lib/seatmap';

interface CabinSeatMap3DProps {
  rows: SeatRow[];
  aircraftName: string;
  onSelectSeat: (cell: SeatCell) => void;
}

export function CabinSeatMap3D({ rows, aircraftName, onSelectSeat }: CabinSeatMap3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredSeat, setHoveredSeat] = useState<SeatCell | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const onSelectRef = useRef(onSelectSeat);
  useEffect(() => {
    onSelectRef.current = onSelectSeat;
  }, [onSelectSeat]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || rows.length === 0) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
      return;
    }

    const caps = detectSoftwareWebGL(renderer);
    renderer.setPixelRatio(caps.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 720, container.clientHeight || 360);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !caps.isSoftwareGl;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#091930');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.78;

    const camera = new THREE.PerspectiveCamera(
      44,
      (container.clientWidth || 720) / (container.clientHeight || 360),
      0.1,
      80
    );
    camera.position.set(0, 5.6, 7.2);

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 3.2;
    controls.maxDistance = 15;
    controls.maxPolarAngle = Math.PI * 0.46;

    const hemi = new THREE.HemisphereLight('#DCEEFF', '#0B1F3A', 1.1);
    const dir = new THREE.DirectionalLight('#FFF7E8', 1.45);
    dir.position.set(4, 9, 5);
    scene.add(hemi, dir);

    const visibleRows = rows.slice(0, 14);
    const rowSpacing = 0.72;
    const cabinLength = visibleRows.length * rowSpacing + 1.8;

    const disposables: Array<{ dispose: () => void }> = [];

    // Cabin Floor & Aisle Strip
    const floorGeo = new THREE.BoxGeometry(3.8, 0.14, cabinLength);
    const floorMat = new THREE.MeshStandardMaterial({ color: '#1E293B', roughness: 0.75, metalness: 0.1 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -0.08, 0);
    scene.add(floor);

    const aisleGeo = new THREE.PlaneGeometry(0.56, cabinLength - 0.5);
    aisleGeo.rotateX(-Math.PI / 2);
    const aisleMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.88 });
    const aisle = new THREE.Mesh(aisleGeo, aisleMat);
    aisle.position.set(0, -0.005, 0);
    scene.add(aisle);

    // Side cabin lower walls + window sill accents
    const wallGeo = new THREE.BoxGeometry(0.12, 0.9, cabinLength);
    const wallMat = new THREE.MeshStandardMaterial({ color: '#E2E8F0', roughness: 0.45, metalness: 0.1 });
    const leftWall = new THREE.Mesh(wallGeo, wallMat);
    leftWall.position.set(-1.92, 0.35, 0);
    const rightWall = new THREE.Mesh(wallGeo, wallMat);
    rightWall.position.set(1.92, 0.35, 0);
    scene.add(leftWall, rightWall);

    // Cabin aisle guidance LED strips
    const stripGeo = new THREE.BoxGeometry(0.03, 0.015, cabinLength - 0.6);
    const stripMat = new THREE.MeshBasicMaterial({ color: '#1E9BFF' });
    const stripL = new THREE.Mesh(stripGeo, stripMat);
    stripL.position.set(-0.28, 0.002, 0);
    const stripR = stripL.clone();
    stripR.position.x = 0.28;
    scene.add(stripL, stripR);

    disposables.push(floorGeo, floorMat, aisleGeo, aisleMat, wallGeo, wallMat, stripGeo, stripMat);

    // Build sculpted seats
    const cushionGeo = new THREE.BoxGeometry(0.34, 0.1, 0.34);
    const backrestGeo = new THREE.BoxGeometry(0.34, 0.48, 0.09);
    const headrestGeo = new THREE.BoxGeometry(0.28, 0.14, 0.08);
    const legGeo = new THREE.BoxGeometry(0.24, 0.14, 0.2);

    const matAvailable = new THREE.MeshStandardMaterial({ color: '#F8FAFC', roughness: 0.52, metalness: 0.08 });
    const matMine = new THREE.MeshStandardMaterial({
      color: '#1E9BFF',
      emissive: '#0284C7',
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.15,
    });
    const matLegroom = new THREE.MeshStandardMaterial({ color: '#F5B301', roughness: 0.45, metalness: 0.12 });
    const matTaken = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.72, metalness: 0.1 });
    const frameMat = new THREE.MeshStandardMaterial({ color: '#0F172A', roughness: 0.4, metalness: 0.75 });

    disposables.push(
      cushionGeo,
      backrestGeo,
      headrestGeo,
      legGeo,
      matAvailable,
      matMine,
      matLegroom,
      matTaken,
      frameMat
    );

    const pickables: THREE.Mesh[] = [];

    visibleRows.forEach((row, rIdx) => {
      const z = -cabinLength / 2 + 0.9 + rIdx * rowSpacing;
      const flatCells = row.groups.flat();
      const totalCols = flatCells.length;
      const numGroups = row.groups.length;
      let colCursor = 0;

      row.groups.forEach((group, gIdx) => {
        group.forEach((cell) => {
          const centeredIdx = colCursor - (totalCols - 1) / 2;
          // Add aisle gap spacing between groups
          const aisleOffset =
            numGroups === 2
              ? gIdx === 0
                ? -0.26
                : 0.26
              : gIdx === 0
                ? -0.34
                : gIdx === 2
                  ? 0.34
                  : 0;
          const x = centeredIdx * 0.42 + aisleOffset;

          const seatMat =
            cell.status === 'held_mine'
              ? matMine
              : cell.status === 'taken' || cell.status === 'held_other'
                ? matTaken
                : cell.extraLegroom
                  ? matLegroom
                  : matAvailable;

          const seatGroup = new THREE.Group();
          seatGroup.position.set(x, 0, z);

          const base = new THREE.Mesh(legGeo, frameMat);
          base.position.y = 0.08;
          const cushion = new THREE.Mesh(cushionGeo, seatMat);
          cushion.position.y = 0.18;
          cushion.userData = { cell };
          const back = new THREE.Mesh(backrestGeo, seatMat);
          back.position.set(0, 0.42, 0.14);
          back.rotation.x = 0.14;
          back.userData = { cell };
          const head = new THREE.Mesh(headrestGeo, seatMat);
          head.position.set(0, 0.68, 0.19);
          head.userData = { cell };

          seatGroup.add(base, cushion, back, head);
          scene.add(seatGroup);
          pickables.push(cushion, back, head);
          colCursor++;
        });
      });
    });

    controls.target.set(0, 0.2, -1.2);
    controls.update();

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const c = hits[0].object.userData?.cell as SeatCell | undefined;
        setHoveredSeat(c ?? null);
        canvas.style.cursor = c && c.status !== 'taken' && c.status !== 'held_other' ? 'pointer' : 'not-allowed';
      } else {
        setHoveredSeat(null);
        canvas.style.cursor = 'grab';
      }
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0) {
        const c = hits[0].object.userData?.cell as SeatCell | undefined;
        if (c) onSelectRef.current(c);
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);

    let disposed = false;
    let rafPending = false;
    let timerId = 0;

    const renderFrame = () => {
      if (disposed) return;
      rafPending = false;
      controls.update();
      renderer.render(scene, camera);
      timerId = afterDraw(renderer.getContext(), () => {
        /* idle until controls/state change */
      });
    };

    const requestRender = () => {
      if (disposed || rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(renderFrame);
    };

    controls.addEventListener('change', requestRender);
    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 360;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);
    requestRender();

    return () => {
      disposed = true;
      window.clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [rows]);

  if (webglFailed) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 text-center text-xs text-[var(--muted)]">
        3D cabin preview is unavailable on this device. Use the 2D seat grid to pick your seat.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[#091930] text-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0B1F3A] px-4 py-2.5 text-xs">
        <span className="font-semibold">3D Cabin View · {aircraftName} (Rows 1–{Math.min(14, rows.length)})</span>
        <span className="font-mono-code text-sky-200">
          {hoveredSeat
            ? `Seat ${hoveredSeat.code} (${hoveredSeat.position}) · ${hoveredSeat.status.replace('_', ' ')}`
            : 'Drag to rotate · Tap any 3D seat to hold'}
        </span>
      </div>
      <div ref={mountRef} className="h-[340px] w-full sm:h-[400px]" />
    </div>
  );
}
