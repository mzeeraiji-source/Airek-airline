'use client';

/**
 * AERIQ Spatial 3D Studio:
 * Mode 1: Interactive Kenya & Global Route Globe with clickable airport beacons,
 *         great-circle arcs, and animated cruising aircraft.
 * Mode 2: Interactive 3D Fleet Aircraft Inspector with livery switcher,
 *         spinning turbofans, landing gear, and engineering exploded-view toggle.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Globe2,
  Layers,
  Pause,
  Plane,
  Play,
  Search,
  Sun,
  Moon,
} from 'lucide-react';
import {
  afterDraw,
  buildCompositeAircraft,
  createAirlineLiveryTexture,
  createProceduralEarthTexture,
  detectSoftwareWebGL,
  latLngToVector3,
  type AircraftBuildHandles,
} from './threeUtils';
import { formatMoney } from '@/lib/money';
import type { Airline, Airport } from '@/lib/types';

export type SpatialMode = 'globe' | 'fleet';

interface AeriqSpatialStudioProps {
  airports: Airport[];
  airlines: Airline[];
  minFareByDest: Record<string, { price: number; currency: 'KES' | 'USD' }>;
  defaultDate: string;
}

const KENYA_HUB_CORRIDORS: Array<[string, string]> = [
  ['NBO', 'MBA'],
  ['NBO', 'KIS'],
  ['NBO', 'EDL'],
  ['WIL', 'NYK'],
  ['WIL', 'LAU'],
  ['WIL', 'UKA'],
  ['NBO', 'MYD'],
  ['NBO', 'LOK'],
];

const GLOBAL_CORRIDORS: Array<[string, string]> = [
  ['NBO', 'DXB'],
  ['NBO', 'LHR'],
  ['NBO', 'DOH'],
  ['NBO', 'IST'],
  ['NBO', 'ADD'],
  ['NBO', 'KGL'],
  ['NBO', 'JNB'],
  ['NBO', 'AMS'],
];

export function AeriqSpatialStudio({
  airports,
  airlines,
  minFareByDest,
  defaultDate,
}: AeriqSpatialStudioProps) {
  const router = useRouter();
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<SpatialMode>('globe');
  const [regionFocus, setRegionFocus] = useState<'kenya' | 'global'>('kenya');
  const [lightingPreset, setLightingPreset] = useState<'dusk' | 'day'>('dusk');
  const [exploded, setExploded] = useState(false);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [selectedAirlineCode, setSelectedAirlineCode] = useState('KQ');
  const [selectedIata, setSelectedIata] = useState<string>('MBA');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const stateRef = useRef({
    mode,
    regionFocus,
    lightingPreset,
    exploded,
    autoOrbit,
    selectedAirlineCode,
    selectedIata,
  });

  useEffect(() => {
    stateRef.current = {
      mode,
      regionFocus,
      lightingPreset,
      exploded,
      autoOrbit,
      selectedAirlineCode,
      selectedIata,
    };
  }, [mode, regionFocus, lightingPreset, exploded, autoOrbit, selectedAirlineCode, selectedIata]);

  const selectedAirport = useMemo(
    () => airports.find((a) => a.iata === selectedIata) ?? airports[2] ?? airports[0],
    [airports, selectedIata]
  );

  const selectedFare = minFareByDest[selectedAirport.iata];
  const fleetAirlines = useMemo(
    () => airlines.filter((a) => ['KQ', 'JM', 'F2', 'EK', 'BA', 'ET'].includes(a.code)),
    [airlines]
  );

  const cameraPresetRequestRef = useRef<((focus: 'kenya' | 'global' | 'fleet') => void) | null>(null);
  const liveryUpdateRequestRef = useRef<((code: string) => void) | null>(null);
  const requestRenderRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (mode === 'fleet') {
      cameraPresetRequestRef.current?.('fleet');
    } else {
      cameraPresetRequestRef.current?.(regionFocus);
    }
    requestRenderRef.current?.();
  }, [mode, regionFocus]);

  useEffect(() => {
    liveryUpdateRequestRef.current?.(selectedAirlineCode);
    requestRenderRef.current?.();
  }, [selectedAirlineCode]);

  useEffect(() => {
    requestRenderRef.current?.();
  }, [lightingPreset, exploded, autoOrbit, selectedIata]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      queueMicrotask(() => setWebglUnavailable(true));
      return;
    }

    const caps = detectSoftwareWebGL(renderer);
    const dpr = caps.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 460);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !caps.isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#071324');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / (container.clientHeight || 460),
      0.1,
      100
    );

    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.4;
    controls.maxDistance = 8.2;
    controls.enablePan = false;

    // Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#B8DCFF', '#09172B', 0.9);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E0', 1.85);
    keyLight.position.set(5, 6, 4);
    if (!caps.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#1E9BFF', 1.1);
    rimLight.position.set(-5, 2, -4);
    scene.add(rimLight);

    // Background Starfield
    const starPositions = new Float32Array(240 * 3);
    for (let i = 0; i < 240; i++) {
      const r = 16 + (i % 7) * 2;
      const theta = i * 2.39996;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / 240);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({ color: '#93C5FD', size: 0.06, transparent: true, opacity: 0.65 });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // ---------------- MODE 1: ROUTE GLOBE GROUP ----------------
    const globeGroup = new THREE.Group();
    scene.add(globeGroup);

    const earthRadius = 2.0;
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const earthTexDusk = createProceduralEarthTexture(maxAniso, true);
    const earthTexDay = createProceduralEarthTexture(maxAniso, false);

    const earthGeo = new THREE.SphereGeometry(earthRadius, 56, 40);
    const earthMat = new THREE.MeshStandardMaterial({
      map: earthTexDusk,
      roughness: 0.65,
      metalness: 0.14,
    });
    const earthMesh = new THREE.Mesh(earthGeo, earthMat);
    earthMesh.receiveShadow = true;
    globeGroup.add(earthMesh);

    // Subtle atmosphere rim shell
    const atmoGeo = new THREE.SphereGeometry(earthRadius * 1.035, 42, 32);
    const atmoMat = new THREE.MeshBasicMaterial({
      color: '#1E9BFF',
      transparent: true,
      opacity: 0.12,
      side: THREE.BackSide,
    });
    globeGroup.add(new THREE.Mesh(atmoGeo, atmoMat));

    // Interactive Airport Beacons
    const beaconMeshes: THREE.Mesh[] = [];
    const beaconGeo = new THREE.SphereGeometry(0.044, 14, 14);
    const ringGeo = new THREE.RingGeometry(0.058, 0.078, 20);
    const ringMat = new THREE.MeshBasicMaterial({ color: '#F5B301', side: THREE.DoubleSide });

    for (const ap of airports) {
      const pos = latLngToVector3(ap.lat, ap.lng, earthRadius + 0.025);
      const isHub = ap.iata === 'NBO' || ap.iata === 'WIL';
      const beaconMat = new THREE.MeshStandardMaterial({
        color: isHub ? '#F5B301' : ap.scope === 'domestic' ? '#38BDF8' : '#FFFFFF',
        emissive: isHub ? '#F5B301' : '#1E9BFF',
        emissiveIntensity: isHub ? 0.9 : 0.45,
        roughness: 0.25,
        metalness: 0.3,
      });
      const marker = new THREE.Mesh(beaconGeo, beaconMat);
      marker.position.copy(pos);
      marker.scale.setScalar(isHub ? 1.35 : 0.95);
      marker.userData = { iata: ap.iata };
      globeGroup.add(marker);
      beaconMeshes.push(marker);

      if (isHub) {
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.copy(pos);
        ring.lookAt(pos.clone().multiplyScalar(2));
        globeGroup.add(ring);
      }
    }

    // Flight Route Arcs + Animated Cruisers
    const airportLookup = new Map(airports.map((a) => [a.iata, a]));
    const allArcs: Array<{
      curve: THREE.QuadraticBezierCurve3;
      tube: THREE.Mesh;
      scope: 'domestic' | 'international';
    }> = [];
    const arcDisposables: Array<{ dispose: () => void }> = [];

    const buildRouteArc = (fromCode: string, toCode: string, scope: 'domestic' | 'international') => {
      const a = airportLookup.get(fromCode);
      const b = airportLookup.get(toCode);
      if (!a || !b) return;
      const p1 = latLngToVector3(a.lat, a.lng, earthRadius + 0.02);
      const p2 = latLngToVector3(b.lat, b.lng, earthRadius + 0.02);
      const dist = p1.distanceTo(p2);
      const mid = p1
        .clone()
        .add(p2)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(earthRadius + Math.min(0.68, dist * 0.28 + 0.08));

      const curve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
      const tubeGeo = new THREE.TubeGeometry(curve, 32, scope === 'domestic' ? 0.011 : 0.013, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: scope === 'domestic' ? '#F5B301' : '#1E9BFF',
        transparent: true,
        opacity: 0.78,
      });
      const tube = new THREE.Mesh(tubeGeo, tubeMat);
      globeGroup.add(tube);
      allArcs.push({ curve, tube, scope });
      arcDisposables.push(tubeGeo, tubeMat);
    };

    KENYA_HUB_CORRIDORS.forEach(([o, d]) => buildRouteArc(o, d, 'domestic'));
    GLOBAL_CORRIDORS.forEach(([o, d]) => buildRouteArc(o, d, 'international'));

    // Cruising mini-planes traversing arcs
    const cruiserHandles: Array<{ aircraft: AircraftBuildHandles; arcIdx: number; offset: number }> = [];
    for (let i = 0; i < 4; i++) {
      const mini = buildCompositeAircraft({
        accentColor: i % 2 === 0 ? '#C8102E' : '#1E9BFF',
        airlineCode: i % 2 === 0 ? 'KQ' : 'JM',
        anisotropy: maxAniso,
        scale: 0.065,
      });
      globeGroup.add(mini.root);
      cruiserHandles.push({
        aircraft: mini,
        arcIdx: (i * 3) % Math.max(1, allArcs.length),
        offset: i * 0.25,
      });
    }

    // ---------------- MODE 2: FLEET 3D INSPECTOR GROUP ----------------
    const fleetGroup = new THREE.Group();
    fleetGroup.visible = false;
    scene.add(fleetGroup);

    // Circular studio plinth
    const plinthGeo = new THREE.CylinderGeometry(2.6, 2.75, 0.14, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: '#0F2747',
      roughness: 0.35,
      metalness: 0.65,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.82;
    plinth.receiveShadow = true;
    fleetGroup.add(plinth);

    const plinthRingGeo = new THREE.RingGeometry(2.35, 2.42, 48);
    plinthRingGeo.rotateX(-Math.PI / 2);
    const plinthRingMat = new THREE.MeshBasicMaterial({ color: '#1E9BFF' });
    const plinthRing = new THREE.Mesh(plinthRingGeo, plinthRingMat);
    plinthRing.position.y = -0.745;
    fleetGroup.add(plinthRing);

    const heroJet = buildCompositeAircraft({
      accentColor: '#C8102E',
      airlineCode: 'KQ',
      anisotropy: maxAniso,
      scale: 0.95,
    });
    heroJet.root.position.y = 0.05;
    fleetGroup.add(heroJet.root);

    // Camera target smoothing
    const desiredCamPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3(0, 0, 0);
    let cameraAnimating = false;

    const applyCameraFocus = (focus: 'kenya' | 'global' | 'fleet') => {
      if (focus === 'fleet') {
        desiredCamPos.set(3.2, 1.35, 3.1);
        desiredTarget.set(0, -0.05, 0);
      } else if (focus === 'kenya') {
        const nboDir = latLngToVector3(-1.3, 36.9, 1).normalize();
        desiredCamPos.copy(nboDir.multiplyScalar(3.55)).add(new THREE.Vector3(0.4, 0.35, 0));
        desiredTarget.set(0, 0, 0);
      } else {
        const midDir = latLngToVector3(16, 26, 1).normalize();
        desiredCamPos.copy(midDir.multiplyScalar(4.9));
        desiredTarget.set(0, 0, 0);
      }
      cameraAnimating = true;
    };

    cameraPresetRequestRef.current = applyCameraFocus;
    applyCameraFocus(stateRef.current.regionFocus);
    camera.position.copy(desiredCamPos);
    controls.target.copy(desiredTarget);
    controls.update();

    liveryUpdateRequestRef.current = (code: string) => {
      const al = airlines.find((a) => a.code === code) ?? airlines[0];
      const nextTex = createAirlineLiveryTexture(al.accentColor, al.code, maxAniso);
      const oldMap = heroJet.liveryMat.map;
      heroJet.liveryMat.map = nextTex;
      heroJet.liveryMat.needsUpdate = true;
      heroJet.accentMat.color.set(al.accentColor);
      oldMap?.dispose();
    };

    // Raycasting for clickable airport beacons
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
      cameraAnimating = false; // User interaction cancels preset glide
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moved > 8 || stateRef.current.mode !== 'globe') return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(beaconMeshes, false);
      if (hits.length > 0) {
        const hitIata = hits[0].object.userData?.iata;
        if (typeof hitIata === 'string') {
          setSelectedIata(hitIata);
        }
      }
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglUnavailable(true);
    };
    canvas.addEventListener('webglcontextlost', onContextLost);

    let disposed = false;
    let frameTimerId = 0;
    let rafPending = false;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let explodeLerp = 0;

    const renderFrame = () => {
      if (disposed) return;
      rafPending = false;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsedTotal += dt;

      const s = stateRef.current;
      const isGlobe = s.mode === 'globe';
      globeGroup.visible = isGlobe;
      fleetGroup.visible = !isGlobe;

      // Update lighting & Earth texture theme
      const isDay = s.lightingPreset === 'day';
      scene.background = new THREE.Color(isDay ? '#0E2A4D' : '#071324');
      earthMat.map = isDay ? earthTexDay : earthTexDusk;
      hemiLight.intensity = isDay ? 1.35 : 0.85;
      keyLight.intensity = isDay ? 2.1 : 1.75;

      // Highlight selected airport beacon
      for (const m of beaconMeshes) {
        const code = m.userData?.iata;
        const active = code === s.selectedIata;
        const isHub = code === 'NBO' || code === 'WIL';
        const targetScale = active ? 1.8 : isHub ? 1.3 : 0.9;
        const curr = m.scale.x;
        const nextScale = THREE.MathUtils.damp(curr, targetScale, 8, dt);
        m.scale.setScalar(nextScale);
      }

      // Highlight Kenya vs Global route tubes
      for (const arc of allArcs) {
        const mat = arc.tube.material as THREE.MeshBasicMaterial;
        mat.opacity =
          s.regionFocus === 'kenya'
            ? arc.scope === 'domestic'
              ? 0.92
              : 0.25
            : arc.scope === 'international'
              ? 0.9
              : 0.35;
      }

      // Animate mini cruising planes along great-circle arcs
      if (isGlobe) {
        for (const c of cruiserHandles) {
          const arc = allArcs[c.arcIdx];
          if (!arc) continue;
          const t = (elapsedTotal * 0.14 + c.offset) % 1;
          const pos = arc.curve.getPointAt(t);
          const nextPos = arc.curve.getPointAt(Math.min(0.999, t + 0.01));
          c.aircraft.root.position.copy(pos);
          c.aircraft.root.lookAt(nextPos);
        }
        if (s.autoOrbit) {
          globeGroup.rotation.y += dt * 0.08;
        }
      } else {
        // Fleet 3D spin turbofans + exploded view interpolation
        heroJet.leftFan.rotation.z += dt * 14;
        heroJet.rightFan.rotation.z -= dt * 14;
        const targetExp = s.exploded ? 1 : 0;
        explodeLerp = THREE.MathUtils.damp(explodeLerp, targetExp, 14, dt);
        heroJet.leftWingGroup.position.x = -0.72 * explodeLerp;
        heroJet.rightWingGroup.position.x = 0.72 * explodeLerp;
        heroJet.tailGroup.position.z = -0.78 * explodeLerp;
        heroJet.gearGroup.position.y = -0.42 * explodeLerp;
        if (s.autoOrbit) {
          heroJet.root.rotation.y += dt * 0.35;
        }
      }

      if (cameraAnimating) {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPos.x, 5, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPos.y, 5, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPos.z, 5, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, 5, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, 5, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, 5, dt);
        if (camera.position.distanceTo(desiredCamPos) < 0.03) {
          cameraAnimating = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      const keepAnimating = s.autoOrbit || cameraAnimating || isGlobe || !isGlobe;
      if (keepAnimating && !disposed) {
        frameTimerId = afterDraw(renderer.getContext(), () => {
          if (!disposed) requestRender();
        });
      }
    };

    const requestRender = () => {
      if (disposed || rafPending) return;
      rafPending = true;
      window.requestAnimationFrame(renderFrame);
    };
    requestRenderRef.current = requestRender;

    controls.addEventListener('change', requestRender);

    const resizeObserver = new ResizeObserver(() => {
      if (!container || disposed) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    requestRender();

    return () => {
      disposed = true;
      window.clearTimeout(frameTimerId);
      resizeObserver.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);

      starGeo.dispose();
      starMat.dispose();
      earthGeo.dispose();
      earthMat.dispose();
      earthTexDusk.dispose();
      earthTexDay.dispose();
      atmoGeo.dispose();
      atmoMat.dispose();
      beaconGeo.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      beaconMeshes.forEach((b) => (b.material as THREE.Material).dispose());
      arcDisposables.forEach((d) => d.dispose());
      cruiserHandles.forEach((c) => c.aircraft.dispose());
      heroJet.dispose();
      plinthGeo.dispose();
      plinthMat.dispose();
      plinthRingGeo.dispose();
      plinthRingMat.dispose();
      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [airports, airlines]);

  return (
    <section
      aria-label="Interactive 3D Route Network and Aircraft Studio"
      className="relative overflow-hidden rounded-3xl border border-[var(--border)] bg-[#071324] text-white shadow-xl"
    >
      {/* Clean Header Bar (above canvas, never blurs WebGL canvas) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0B1F3A] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E9BFF]/15 text-[#1E9BFF]">
            {mode === 'globe' ? <Globe2 className="h-5 w-5" /> : <Plane className="h-5 w-5" />}
          </div>
          <div>
            <h2 className="font-display text-sm font-bold sm:text-base">
              {mode === 'globe'
                ? 'Interactive 3D Route Globe'
                : '3D Fleet Aircraft Inspector'}
            </h2>
            <p className="text-[11px] text-sky-200/80">
              {mode === 'globe'
                ? 'Drag to orbit · Tap any Kenyan or global airport beacon'
                : 'Inspect composite airframe, spinning turbofans & airline liveries'}
            </p>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="inline-flex rounded-xl bg-[#071324] p-1">
          <button
            type="button"
            onClick={() => setMode('globe')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
              mode === 'globe' ? 'bg-[#1E9BFF] text-slate-950' : 'text-sky-100 hover:bg-white/5'
            }`}
          >
            <Globe2 className="h-3.5 w-3.5" />
            <span>Route Globe</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('fleet')}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition ${
              mode === 'fleet' ? 'bg-[#F5B301] text-[#0B1F3A]' : 'text-sky-100 hover:bg-white/5'
            }`}
          >
            <Plane className="h-3.5 w-3.5" />
            <span>Fleet 3D</span>
          </button>
        </div>
      </div>

      {/* Isolated 3D WebGL Viewport Container */}
      <div className="relative h-[380px] w-full sm:h-[460px]">
        {webglUnavailable ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <Globe2 className="h-10 w-10 text-[#1E9BFF]" />
            <p className="mt-3 text-sm font-semibold">3D WebGL view unavailable in this browser</p>
            <p className="mt-1 text-xs text-sky-200/80">
              Browse all Kenyan and international destinations in the directory below.
            </p>
          </div>
        ) : (
          <div
            ref={mountRef}
            data-testid="aeriq-3d-viewport"
            className="h-full w-full cursor-grab active:cursor-grabbing"
          />
        )}

        {/* Selected Airport Action Strip (compact, single-line solid surface at bottom-left on desktop) */}
        {mode === 'globe' && !webglUnavailable && (
          <div className="absolute left-3 top-3 flex max-w-[calc(100%-24px)] flex-wrap items-center gap-3 rounded-2xl border border-white/15 bg-[#0B1F3A]/95 px-3.5 py-2.5 shadow-lg">
            <div>
              <p className="font-mono-code text-xs font-bold text-[#F5B301]">
                {selectedAirport.iata} · {selectedAirport.city}
              </p>
              <p className="text-[11px] text-sky-100">
                {selectedAirport.name}
                {selectedFare
                  ? ` · From ${formatMoney(selectedFare.price, selectedFare.currency)}`
                  : ''}
              </p>
            </div>
            {selectedAirport.iata !== 'NBO' && (
              <button
                type="button"
                onClick={() => {
                  const qs = new URLSearchParams({
                    origin: selectedAirport.iata === 'NYK' ? 'WIL' : 'NBO',
                    dest: selectedAirport.iata,
                    date: defaultDate,
                    cabin: 'economy',
                    adults: '1',
                    scope: selectedAirport.scope,
                    source: 'explore_3d',
                  });
                  router.push(`/search?${qs.toString()}`);
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1E9BFF] px-3 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
              >
                <Search className="h-3.5 w-3.5" />
                <span>Find Flights</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="border-t border-white/10 bg-[#0B1F3A] px-4 py-2.5 sm:px-6">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-sky-200/80">
            {mode === 'globe'
              ? 'Active Hub: Nairobi (NBO & Wilson WIL) · 20 Airports'
              : `Livery: ${fleetAirlines.find((a) => a.code === selectedAirlineCode)?.name || 'Kenya Airways'}`}
          </span>
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-sky-200 hover:bg-white/10"
          >
            <span>{dockCollapsed ? 'Controls' : 'Hide'}</span>
            {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
        </div>

        {!dockCollapsed && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5">
            {mode === 'globe' ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRegionFocus('kenya')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                    regionFocus === 'kenya'
                      ? 'bg-[#F5B301] text-[#0B1F3A]'
                      : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  Kenya Network
                </button>
                <button
                  type="button"
                  onClick={() => setRegionFocus('global')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                    regionFocus === 'global'
                      ? 'bg-[#1E9BFF] text-slate-950'
                      : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  Global Routes
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {fleetAirlines.map((al) => (
                  <button
                    key={al.code}
                    type="button"
                    onClick={() => setSelectedAirlineCode(al.code)}
                    className={`min-h-[36px] rounded-lg px-3 text-xs font-semibold transition ${
                      selectedAirlineCode === al.code
                        ? 'bg-[#F5B301] text-[#0B1F3A]'
                        : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                    }`}
                  >
                    {al.code}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setExploded((v) => !v)}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${
                    exploded
                      ? 'bg-[#1E9BFF] text-slate-950'
                      : 'border border-white/15 bg-white/5 text-white hover:bg-white/10'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>{exploded ? 'Assemble' : 'Explode Parts'}</span>
                </button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLightingPreset((v) => (v === 'dusk' ? 'day' : 'dusk'))}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
              >
                {lightingPreset === 'dusk' ? (
                  <Sun className="h-3.5 w-3.5 text-[#F5B301]" />
                ) : (
                  <Moon className="h-3.5 w-3.5 text-sky-300" />
                )}
                <span>{lightingPreset === 'dusk' ? 'Daylight' : 'Nairobi Dusk'}</span>
              </button>
              <button
                type="button"
                onClick={() => setAutoOrbit((v) => !v)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/10"
              >
                {autoOrbit ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                <span>{autoOrbit ? 'Pause' : 'Orbit'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
