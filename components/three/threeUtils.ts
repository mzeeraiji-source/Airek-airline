/**
 * Shared Three.js procedural geometry, CanvasTexture generators, lighting/environment
 * helpers, and software-WebGL (SwiftShader) detection for AERIQ Kenya 3D experiences.
 */

import * as THREE from 'three';

export interface WebGLCapabilityReport {
  isSoftwareGl: boolean;
  rendererLabel: string;
}

/**
 * Inspects active WebGL renderer string to detect SwiftShader / llvmpipe / software rendering
 * so we keep DPR at 1, disable expensive multi-pass shadows/transmission, and stay ultra-smooth.
 */
export function detectSoftwareWebGL(renderer: THREE.WebGLRenderer): WebGLCapabilityReport {
  try {
    const gl = renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rawRenderer = debugExt
      ? String(gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL) || '')
      : String(gl.getParameter(gl.RENDERER) || '');
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rawRenderer);
    return { isSoftwareGl, rendererLabel: rawRenderer || 'WebGL' };
  } catch {
    return { isSoftwareGl: false, rendererLabel: 'WebGL' };
  }
}

/**
 * Coalesces sync polling after draw on software/low-end renderers instead of blind requestAnimationFrame loops.
 */
export function afterDraw(gl: WebGLRenderingContext | WebGL2RenderingContext, cb: () => void): number {
  const gl2 = gl as WebGL2RenderingContext;
  if (typeof gl2.fenceSync === 'function' && gl2.SYNC_GPU_COMMANDS_COMPLETE) {
    const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) {
      let timerId = 0;
      const poll = () => {
        const res = gl2.clientWaitSync(sync, 0, 0);
        if (res === gl2.ALREADY_SIGNALED || res === gl2.CONDITION_SATISFIED || res === gl2.WAIT_FAILED) {
          gl2.deleteSync(sync);
          cb();
        } else {
          timerId = window.setTimeout(poll, 8);
        }
      };
      timerId = window.setTimeout(poll, 0);
      return timerId;
    }
  }
  return window.setTimeout(cb, 16);
}

/**
 * Generates an equirectangular world Earth CanvasTexture highlighting East Africa & Kenya,
 * ocean bathymetry gradients, and crisp latitude/longitude graticules.
 */
export function createProceduralEarthTexture(anisotropy: number, darkMode: boolean): THREE.CanvasTexture {
  const width = 1024;
  const height = 512;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Deep aviation ocean base
  const oceanGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (darkMode) {
    oceanGrad.addColorStop(0, '#071529');
    oceanGrad.addColorStop(0.5, '#0B2344');
    oceanGrad.addColorStop(1, '#061224');
  } else {
    oceanGrad.addColorStop(0, '#0D2A4E');
    oceanGrad.addColorStop(0.5, '#133C6D');
    oceanGrad.addColorStop(1, '#0A1F3C');
  }
  ctx.fillStyle = oceanGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle navigation grid (15-deg intervals)
  ctx.strokeStyle = 'rgba(120, 195, 255, 0.10)';
  ctx.lineWidth = 1;
  for (let lon = -165; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * width;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let lat = -75; lat <= 75; lat += 15) {
    const y = ((90 - lat) / 180) * height;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Equator subtle highlight (passes right through Kenya!)
  ctx.strokeStyle = 'rgba(245, 179, 1, 0.22)';
  ctx.beginPath();
  ctx.moveTo(0, height / 2);
  ctx.lineTo(width, height / 2);
  ctx.stroke();

  const toXY = (lat: number, lng: number): [number, number] => [
    ((lng + 180) / 360) * width,
    ((90 - lat) / 180) * height,
  ];

  const drawLandPoly = (coords: Array<[number, number]>, fill: string, stroke?: string) => {
    ctx.beginPath();
    coords.forEach(([lat, lng], idx) => {
      const [x, y] = toXY(lat, lng);
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  };

  const landFill = darkMode ? '#183C5A' : '#1E4E6E';
  const landEdge = 'rgba(135, 210, 255, 0.35)';

  // Africa continent polygon
  drawLandPoly(
    [
      [36, -6], [37, 10], [31, 32], [22, 37], [12, 44], [11, 51], [2, 45], [-4, 40],
      [-11, 40], [-25, 35], [-34, 26], [-34, 18], [-22, 14], [-10, 13], [4, 9],
      [5, -8], [15, -17], [26, -14], [35, -6],
    ],
    landFill,
    landEdge
  );

  // Madagascar
  drawLandPoly([[-12, 49], [-16, 50], [-25, 47], [-24, 44], [-15, 46]], landFill, landEdge);

  // Europe
  drawLandPoly(
    [
      [36, -9], [43, -9], [48, -4], [51, 2], [54, 8], [58, 10], [64, 14], [70, 28],
      [62, 32], [55, 28], [46, 30], [41, 29], [38, 23], [40, 18], [44, 12], [41, 2], [37, -2],
    ],
    landFill,
    landEdge
  );
  // UK & Ireland
  drawLandPoly([[50, -5], [58, -5], [57, -2], [51, 1]], landFill, landEdge);

  // Arabian Peninsula & Middle East
  drawLandPoly(
    [[37, 27], [37, 44], [30, 48], [26, 56], [22, 59], [13, 45], [16, 41], [28, 34], [34, 35]],
    landFill,
    landEdge
  );

  // Asia
  drawLandPoly(
    [
      [70, 32], [72, 100], [66, 170], [50, 142], [38, 128], [30, 122], [20, 108],
      [10, 104], [2, 103], [8, 77], [22, 68], [27, 57], [37, 45], [44, 40], [55, 38],
    ],
    landFill,
    landEdge
  );

  // North America
  drawLandPoly(
    [
      [70, -165], [70, -80], [52, -55], [42, -70], [26, -80], [20, -88], [15, -84],
      [8, -78], [16, -95], [24, -110], [34, -120], [50, -128], [60, -150],
    ],
    landFill,
    landEdge
  );

  // South America
  drawLandPoly(
    [[11, -74], [10, -62], [-5, -35], [-23, -42], [-42, -64], [-54, -68], [-44, -74], [-18, -71], [-2, -80]],
    landFill,
    landEdge
  );

  // Australia
  drawLandPoly(
    [[-12, 130], [-14, 144], [-28, 153], [-38, 146], [-34, 115], [-22, 114]],
    landFill,
    landEdge
  );

  // Highlight Kenya territory in warm gold/emerald accent
  drawLandPoly(
    [[4.6, 34.2], [4.2, 41.8], [-1.6, 41.5], [-4.6, 39.4], [-1.0, 34.1], [1.4, 34.9]],
    '#2978A0',
    '#F5B301'
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates crisp airline fuselage stripe & cabin window row CanvasTexture
 * oriented along the cylinder's longitudinal axis (for fuselage rotateX(PI/2)).
 */
export function createAirlineLiveryTexture(accentColor: string, code: string, anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Gloss pearl fuselage paint
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, 512, 512);

  // CylinderGeometry + rotateX(+PI/2) UV mapping:
  // u=0 / u=1 (x=0, x=512) -> Belly (-Y)
  // u=0.25 (x=128) -> Right side (+X)
  // u=0.50 (x=256) -> Top crown (+Y)
  // u=0.75 (x=384) -> Left side (-X)
  // v=1 -> Nose (+Z, canvas y=0), v=0 -> Tail (-Z, canvas y=512)

  // Belly navy band wrapped around x=0 and x=512
  ctx.fillStyle = '#0B1F3A';
  ctx.fillRect(0, 0, 74, 512);
  ctx.fillRect(438, 0, 74, 512);

  // Airline accent stripes along lower-mid right & left flanks
  ctx.fillStyle = accentColor;
  ctx.fillRect(74, 0, 22, 512);
  ctx.fillRect(416, 0, 22, 512);

  // Gold hairline cheatlines
  ctx.fillStyle = '#F5B301';
  ctx.fillRect(98, 0, 6, 512);
  ctx.fillRect(408, 0, 6, 512);

  // Cabin windows along right (x=122) and left (x=374) flanks running nose -> tail
  ctx.fillStyle = '#0F172A';
  for (let y = 52; y < 448; y += 22) {
    ctx.beginPath();
    ctx.roundRect(120, y, 16, 10, 4);
    ctx.roundRect(376, y, 16, 10, 4);
    ctx.fill();
  }

  // Right side airline title (+X flank: nose-to-tail is +canvasY, crown-up is +canvasX)
  ctx.save();
  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 20px sans-serif';
  ctx.translate(152, 82);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(`AERIQ · ${code}`, 0, 0);
  ctx.restore();

  // Left side airline title (-X flank: left-to-right is -canvasY, crown-up is -canvasX)
  ctx.save();
  ctx.fillStyle = '#0B1F3A';
  ctx.font = 'bold 20px sans-serif';
  ctx.translate(360, 205);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(`AERIQ · ${code}`, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Converts geographic latitude/longitude (degrees) into a 3D point on a sphere of radius r.
 */
export function latLngToVector3(lat: number, lng: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

export interface AircraftBuildHandles {
  root: THREE.Group;
  leftFan: THREE.Group;
  rightFan: THREE.Group;
  fuselageGroup: THREE.Group;
  leftWingGroup: THREE.Group;
  rightWingGroup: THREE.Group;
  tailGroup: THREE.Group;
  gearGroup: THREE.Group;
  liveryMat: THREE.MeshStandardMaterial;
  accentMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Builds a composite 12+ part commercial jet model (fuselage, nose radome, tinted cockpit glass,
 * swept wings, winglets, horizontal & vertical stabilizers, twin turbofans with spinning blades,
 * retractable landing gear, and navigation lights).
 */
export function buildCompositeAircraft(params: {
  accentColor: string;
  airlineCode: string;
  anisotropy: number;
  scale?: number;
}): AircraftBuildHandles {
  const root = new THREE.Group();
  const s = params.scale ?? 1;
  root.scale.setScalar(s);

  const disposables: Array<{ dispose: () => void }> = [];
  const liveryTex = createAirlineLiveryTexture(params.accentColor, params.airlineCode, params.anisotropy);
  disposables.push(liveryTex);

  const liveryMat = new THREE.MeshStandardMaterial({
    map: liveryTex,
    roughness: 0.28,
    metalness: 0.18,
  });
  const whiteMat = new THREE.MeshStandardMaterial({
    color: '#F1F5F9',
    roughness: 0.25,
    metalness: 0.15,
  });
  const wingMetalMat = new THREE.MeshStandardMaterial({
    color: '#CBD5E1',
    roughness: 0.24,
    metalness: 0.72,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: params.accentColor,
    roughness: 0.32,
    metalness: 0.25,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0F172A',
    roughness: 0.08,
    metalness: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
  });
  const nacelleMat = new THREE.MeshStandardMaterial({
    color: '#E2E8F0',
    roughness: 0.22,
    metalness: 0.78,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: '#1E293B',
    roughness: 0.55,
    metalness: 0.75,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#0F172A',
    roughness: 0.88,
    metalness: 0.05,
  });
  const beaconRedMat = new THREE.MeshStandardMaterial({
    color: '#EF4444',
    emissive: '#EF4444',
    emissiveIntensity: 0.8,
    roughness: 0.3,
  });
  const beaconGreenMat = new THREE.MeshStandardMaterial({
    color: '#22C55E',
    emissive: '#22C55E',
    emissiveIntensity: 0.8,
    roughness: 0.3,
  });
  disposables.push(
    liveryMat,
    whiteMat,
    wingMetalMat,
    accentMat,
    glassMat,
    nacelleMat,
    darkMetalMat,
    rubberMat,
    beaconRedMat,
    beaconGreenMat
  );

  // 1. Fuselage assembly (+Z = nose, -Z = tail)
  const fuselageGroup = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.32, 0.32, 2.5, 28);
  bodyGeo.rotateX(Math.PI / 2);
  const bodyMesh = new THREE.Mesh(bodyGeo, liveryMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  fuselageGroup.add(bodyMesh);

  // Seamless nose radome flush with forward bulkhead (z = +1.25, y = 0)
  const noseGeo = new THREE.SphereGeometry(0.32, 28, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  noseGeo.rotateX(Math.PI / 2);
  noseGeo.scale(1, 1, 1.9);
  const noseMesh = new THREE.Mesh(noseGeo, whiteMat);
  noseMesh.position.set(0, 0, 1.25);
  fuselageGroup.add(noseMesh);

  // Tinted wrap cockpit windshield
  const cockpitGeo = new THREE.BoxGeometry(0.32, 0.1, 0.22);
  const cockpitMesh = new THREE.Mesh(cockpitGeo, glassMat);
  cockpitMesh.position.set(0, 0.145, 1.54);
  cockpitMesh.rotation.x = 0.42;
  fuselageGroup.add(cockpitMesh);

  // Seamless tapered aft tail cone flush with aft bulkhead (z = -1.25, y = 0)
  const tailConeGeo = new THREE.CylinderGeometry(0.32, 0.055, 1.0, 28);
  tailConeGeo.rotateX(Math.PI / 2);
  const tailConeMesh = new THREE.Mesh(tailConeGeo, whiteMat);
  tailConeMesh.position.set(0, 0, -1.75);
  fuselageGroup.add(tailConeMesh);

  // Belly wingbox fairing
  const fairingGeo = new THREE.BoxGeometry(0.46, 0.18, 1.05);
  const fairingMesh = new THREE.Mesh(fairingGeo, darkMetalMat);
  fairingMesh.position.set(0, -0.24, 0.02);
  fuselageGroup.add(fairingMesh);

  root.add(fuselageGroup);
  disposables.push(bodyGeo, noseGeo, cockpitGeo, tailConeGeo, fairingGeo);

  // Helper to build swept-aft wing + swept sharklet winglet + underwing turbofan
  // Note: ExtrudeGeometry with rotateX(-PI/2) maps (x2d, y2d) -> (x2d, 0, -y2d).
  // Thus negative y2d points forward (+Z) and positive y2d sweeps aft (-Z).
  const buildWingAndEngine = (side: -1 | 1) => {
    const wingGroup = new THREE.Group();
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.34);
    shape.lineTo(side * 1.95, 0.44);
    shape.lineTo(side * 1.95, 0.68);
    shape.lineTo(0, 0.34);
    shape.closePath();

    const wingGeo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    wingGeo.rotateX(-Math.PI / 2);
    const wingMesh = new THREE.Mesh(wingGeo, wingMetalMat);
    wingMesh.position.set(0, -0.06, 0.05);
    wingMesh.rotation.z = side * 0.065; // upward dihedral
    wingMesh.castShadow = true;
    wingGroup.add(wingMesh);

    const tipY = -0.06 + Math.sin(0.065) * 1.95;

    // Swept sharklet / winglet extruded in YZ plane (rotateY(+PI/2) maps x2d -> -Z)
    const sharkletShape = new THREE.Shape();
    sharkletShape.moveTo(0.44, 0);
    sharkletShape.lineTo(0.68, 0);
    sharkletShape.lineTo(0.84, 0.25);
    sharkletShape.lineTo(0.68, 0.25);
    sharkletShape.closePath();

    const wingletGeo = new THREE.ExtrudeGeometry(sharkletShape, {
      depth: 0.025,
      bevelEnabled: false,
    });
    wingletGeo.rotateY(Math.PI / 2);
    const wingletMesh = new THREE.Mesh(wingletGeo, accentMat);
    wingletMesh.position.set(side * 1.95 - (side === 1 ? 0.012 : -0.012), tipY + 0.01, 0.05);
    wingletMesh.rotation.z = -side * 0.24;
    wingGroup.add(wingletMesh);

    // Navigation strobe beacon right on wingtip leading corner
    const navGeo = new THREE.SphereGeometry(0.03, 10, 10);
    const navMesh = new THREE.Mesh(navGeo, side === -1 ? beaconRedMat : beaconGreenMat);
    navMesh.position.set(side * 1.95, tipY + 0.025, -0.39);
    wingGroup.add(navMesh);

    // Pylon & Turbofan Nacelle mounted cleanly under forward wing spar
    const pylonGeo = new THREE.BoxGeometry(0.07, 0.18, 0.36);
    const pylonMesh = new THREE.Mesh(pylonGeo, wingMetalMat);
    pylonMesh.position.set(side * 0.78, -0.11, 0.12);
    wingGroup.add(pylonMesh);

    const nacelleGeo = new THREE.CylinderGeometry(0.155, 0.14, 0.54, 22, 1, true);
    nacelleGeo.rotateX(Math.PI / 2);
    const nacelleMesh = new THREE.Mesh(nacelleGeo, nacelleMat);
    nacelleMesh.position.set(side * 0.78, -0.22, 0.22);
    wingGroup.add(nacelleMesh);

    const lipGeo = new THREE.TorusGeometry(0.15, 0.02, 12, 24);
    const lipMesh = new THREE.Mesh(lipGeo, wingMetalMat);
    lipMesh.position.set(side * 0.78, -0.22, 0.49);
    wingGroup.add(lipMesh);

    // Spinning Turbofan Blade Group
    const fanGroup = new THREE.Group();
    fanGroup.position.set(side * 0.78, -0.22, 0.41);
    const spinnerGeo = new THREE.ConeGeometry(0.052, 0.13, 14);
    spinnerGeo.rotateX(Math.PI / 2);
    fanGroup.add(new THREE.Mesh(spinnerGeo, darkMetalMat));
    const bladeGeo = new THREE.BoxGeometry(0.23, 0.026, 0.014);
    for (let b = 0; b < 6; b++) {
      const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
      blade.rotation.z = (b * Math.PI) / 3;
      fanGroup.add(blade);
    }
    wingGroup.add(fanGroup);

    disposables.push(wingGeo, wingletGeo, navGeo, pylonGeo, nacelleGeo, lipGeo, spinnerGeo, bladeGeo);
    return { wingGroup, fanGroup };
  };

  const left = buildWingAndEngine(-1);
  const right = buildWingAndEngine(1);
  root.add(left.wingGroup);
  root.add(right.wingGroup);

  // Tail Fin + Swept-Aft Horizontal Stabilizers
  // Note: finGeo.rotateY(+PI/2) maps (x2d, y2d) -> (0, y2d, -x2d), so positive x2d sweeps aft (-Z).
  const tailGroup = new THREE.Group();
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(0.62, 0);
  finShape.lineTo(0.92, 0.88);
  finShape.lineTo(0.56, 0.88);
  finShape.closePath();

  const finGeo = new THREE.ExtrudeGeometry(finShape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  finGeo.rotateY(Math.PI / 2);
  const finMesh = new THREE.Mesh(finGeo, accentMat);
  finMesh.position.set(-0.02, 0.13, -1.32);
  finMesh.castShadow = true;
  tailGroup.add(finMesh);

  const stabShape = new THREE.Shape();
  stabShape.moveTo(0, -0.14);
  stabShape.lineTo(0.74, 0.2);
  stabShape.lineTo(0.74, 0.34);
  stabShape.lineTo(0, 0.18);
  stabShape.closePath();
  const stabGeo = new THREE.ExtrudeGeometry(stabShape, { depth: 0.028, bevelEnabled: false });
  stabGeo.rotateX(-Math.PI / 2);
  const stabR = new THREE.Mesh(stabGeo, wingMetalMat);
  stabR.position.set(0, 0.05, -1.78);
  const stabL = stabR.clone();
  stabL.scale.x = -1;
  tailGroup.add(stabR, stabL);

  root.add(tailGroup);
  disposables.push(finGeo, stabGeo);

  // Landing Gear Group (Nose + Left/Right Main Bogies)
  const gearGroup = new THREE.Group();
  const strutGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.34, 10);
  const wheelGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.048, 16);
  wheelGeo.rotateZ(Math.PI / 2);

  const addGear = (x: number, y: number, z: number) => {
    const strut = new THREE.Mesh(strutGeo, darkMetalMat);
    strut.position.set(x, y, z);
    const wheel = new THREE.Mesh(wheelGeo, rubberMat);
    wheel.position.set(x, y - 0.16, z);
    gearGroup.add(strut, wheel);
  };
  addGear(0, -0.44, 1.05);
  addGear(-0.42, -0.42, -0.15);
  addGear(0.42, -0.42, -0.15);
  root.add(gearGroup);
  disposables.push(strutGeo, wheelGeo);

  return {
    root,
    leftFan: left.fanGroup,
    rightFan: right.fanGroup,
    fuselageGroup,
    leftWingGroup: left.wingGroup,
    rightWingGroup: right.wingGroup,
    tailGroup,
    gearGroup,
    liveryMat,
    accentMat,
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
