import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  DroneConfig,
  LatLng,
  ObstacleFeature,
  SurveyGridResult,
} from '../../types/survey';
import { latLngToLocal, terrainHeightAt } from '../../utils/geospatial';

export type LightingPreset = 'night' | 'dawn' | 'day' | 'sunset';
export type CameraPreset = 'isometric' | 'top' | 'chase' | 'horizon';

export interface TerrainSceneData {
  center: LatLng;
  polygon: LatLng[];
  droneConfig: DroneConfig;
  grid: SurveyGridResult;
  obstacles: ObstacleFeature[];
  terrainSeed: number;
  reliefM: number;
}

export interface TerrainSceneOptions {
  lowEndMode: boolean;
  lighting: LightingPreset;
  showWireframe: boolean;
  showGrid: boolean;
  showObstacles: boolean;
  showFovCone: boolean;
  playing: boolean;
  speedMultiplier: number;
  heroMode?: boolean;
}

const _tmpVecA = new THREE.Vector3();
const _tmpVecB = new THREE.Vector3();
const _tmpVecC = new THREE.Vector3();
const _dummyObj = new THREE.Object3D();
const _tmpColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Generate a procedural topographic contour & surveying grid CanvasTexture. */
function createTerrainGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#d4dae0';
  ctx.fillRect(0, 0, size, size);

  // Fine mineral grain so terrain reads tactile at close angles
  for (let i = 0; i < 4200; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * size;
    const py = Math.abs(y) * size;
    const bright = i % 2 === 0 ? 255 : 120;
    ctx.fillStyle = `rgba(${bright}, ${bright}, ${bright}, 0.045)`;
    ctx.fillRect(px, py, 3, 3);
  }

  // Minor coordinate grid
  ctx.strokeStyle = 'rgba(20, 32, 46, 0.22)';
  ctx.lineWidth = 1;
  const minor = 64;
  for (let g = 0; g <= size; g += minor) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.stroke();
  }

  // Major surveying grid
  ctx.strokeStyle = 'rgba(183, 227, 160, 0.34)';
  ctx.lineWidth = 2;
  const major = 256;
  for (let g = 0; g <= size; g += major) {
    ctx.beginPath();
    ctx.moveTo(g, 0);
    ctx.lineTo(g, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, g);
    ctx.lineTo(size, g);
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(6, 6);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/** Generate architectural facade texture with subtle lit windows for 3D buildings. */
function createBuildingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1e2836';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal concrete slab lines
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = 'rgba(14, 20, 28, 0.65)';
    ctx.fillRect(0, y, 256, 4);
    for (let x = 12; x < 244; x += 28) {
      const hash = Math.abs(Math.sin(x * 13.7 + y * 29.1));
      if (hash > 0.64) {
        ctx.fillStyle = hash > 0.85 ? 'rgba(218, 240, 204, 0.72)' : 'rgba(126, 196, 207, 0.52)';
      } else {
        ctx.fillStyle = 'rgba(12, 18, 26, 0.82)';
      }
      ctx.fillRect(x, y + 9, 18, 16);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/** Generate crisp photovoltaic grid texture for 3D solar arrays. */
function createSolarTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#0e1d30';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(126, 196, 207, 0.42)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 256; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 256);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(154, 175, 200, 0.25)';
  ctx.lineWidth = 1;
  for (let j = 0; j <= 256; j += 16) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(256, j);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Builds a composite 10-part industrial survey quadcopter drone model.
 * Includes carbon-fiber fuselage, dual RTK pucks, 4 arms, 4 rotors, landing skids,
 * gimballed optical camera pod, and nadir FOV projection pyramid.
 */
function buildDroneModel(): {
  group: THREE.Group;
  rotors: THREE.Object3D[];
  fovCone: THREE.Mesh;
} {
  const group = new THREE.Group();
  const rotors: THREE.Object3D[] = [];

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x262f3c,
    roughness: 0.42,
    metalness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x4b5869,
    roughness: 0.26,
    metalness: 0.85,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x161c24,
    roughness: 0.55,
    metalness: 0.35,
  });
  const rotorMat = new THREE.MeshStandardMaterial({
    color: 0x8ea0b2,
    roughness: 0.35,
    metalness: 0.5,
    transparent: true,
    opacity: 0.62,
    side: THREE.DoubleSide,
  });
  const greenBeaconMat = new THREE.MeshStandardMaterial({
    color: 0xb7e3a0,
    emissive: 0xb7e3a0,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });
  const cyanLensMat = new THREE.MeshPhysicalMaterial({
    color: 0x0c1b29,
    roughness: 0.08,
    metalness: 0.9,
    clearcoat: 1.0,
  });

  // 1. Primary fuselage hull
  const hullGeo = new THREE.BoxGeometry(7.2, 2.5, 9.6);
  const hull = new THREE.Mesh(hullGeo, bodyMat);
  hull.position.set(0, 1.4, 0);
  hull.castShadow = true;
  group.add(hull);

  // 2. Top avionics cap plate
  const cap = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.0, 6.8), trimMat);
  cap.position.set(0, 3.0, -0.3);
  group.add(cap);

  // 3. Dual RTK GNSS antennas
  const rtkGeo = new THREE.CylinderGeometry(0.95, 1.1, 0.7, 16);
  [-1.8, 1.8].forEach((xOff) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.5, 8), carbonMat);
    mast.position.set(xOff, 3.9, -1.6);
    const puck = new THREE.Mesh(rtkGeo, trimMat);
    puck.position.set(xOff, 4.8, -1.6);
    group.add(mast, puck);
  });

  // 4. Forward sensor visor / beacon
  const noseLed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 0.6), greenBeaconMat);
  noseLed.position.set(0, 1.5, 4.9);
  group.add(noseLed);

  // 5. Four angled arms, motor bells, and spinning rotor discs
  const armAngles = [Math.PI * 0.25, -Math.PI * 0.25, Math.PI * 0.75, -Math.PI * 0.75];
  armAngles.forEach((angle) => {
    const armLen = 11.2;
    const armGroup = new THREE.Group();
    armGroup.rotation.y = angle;

    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, armLen, 10), carbonMat);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(armLen * 0.5, 1.6, 0);
    armGroup.add(arm);

    const bell = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 1.4, 16), trimMat);
    bell.position.set(armLen, 2.35, 0);
    armGroup.add(bell);

    const rotorHolder = new THREE.Group();
    rotorHolder.position.set(armLen, 3.25, 0);
    const bladeA = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.14, 0.85), bodyMat);
    const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 9.6), bodyMat);
    const blurDisc = new THREE.Mesh(new THREE.RingGeometry(1.2, 4.8, 24), rotorMat);
    blurDisc.rotation.x = -Math.PI / 2;
    rotorHolder.add(bladeA, bladeB, blurDisc);
    armGroup.add(rotorHolder);
    rotors.push(rotorHolder);

    const tipLight = new THREE.Mesh(new THREE.SphereGeometry(0.38, 10, 10), greenBeaconMat);
    tipLight.position.set(armLen, 1.4, 0);
    armGroup.add(tipLight);

    group.add(armGroup);
  });

  // 6. Twin landing skids
  [-3.8, 3.8].forEach((xSide) => {
    const strutFront = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 4.2, 8), carbonMat);
    strutFront.position.set(xSide * 0.72, -1.0, 2.1);
    strutFront.rotation.z = xSide > 0 ? -0.25 : 0.25;
    const strutRear = strutFront.clone();
    strutRear.position.z = -2.1;
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 10.6, 8), trimMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(xSide * 0.86, -2.9, 0);
    group.add(strutFront, strutRear, rail);
  });

  // 7. Gimballed nadir survey camera pod
  const gimbal = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 2.8), carbonMat);
  gimbal.position.set(0, -1.1, 1.6);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.05, 1.2, 18), cyanLensMat);
  lens.position.set(0, -2.4, 1.6);
  group.add(gimbal, lens);

  // 8. Nadir camera FOV scanning cone projecting toward ground
  const coneGeo = new THREE.ConeGeometry(1, 1, 4, 1, true);
  coneGeo.rotateY(Math.PI / 4);
  coneGeo.translate(0, -0.5, 0);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xb7e3a0,
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const fovCone = new THREE.Mesh(coneGeo, coneMat);
  fovCone.position.set(0, -2.4, 1.6);
  group.add(fovCone);

  return { group, rotors, fovCone };
}

/** Dispose all geometries, materials, and textures recursively in a group. */
function disposeGroup(group: THREE.Object3D): void {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => m.dispose());
      } else {
        mesh.material.dispose();
      }
    }
  });
}

export class TerrainSceneEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmrem: THREE.PMREMGenerator;
  private isSoftwareGl: boolean;

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private terrainTex: THREE.CanvasTexture;
  private buildingTex: THREE.CanvasTexture;
  private solarTex: THREE.CanvasTexture;

  private worldGroup = new THREE.Group();
  private wireframeOverlay: THREE.LineSegments | null = null;
  private gridGroup = new THREE.Group();
  private obstacleGroup = new THREE.Group();
  private droneRig: { group: THREE.Group; rotors: THREE.Object3D[]; fovCone: THREE.Mesh };

  private flightCurve: THREE.CatmullRomCurve3 | null = null;
  private flightProgress = 0;
  private flightAltWorld = 78;

  private cameraGoalPos: THREE.Vector3 | null = null;
  private cameraGoalTarget: THREE.Vector3 | null = null;
  private resizeObserver: ResizeObserver;

  private frameId = 0;
  private lastTime = 0;
  private destroyed = false;
  private contextLost = false;
  private currentData: TerrainSceneData;
  private currentOptions: TerrainSceneOptions;
  private onContextLost?: () => void;

  constructor(
    container: HTMLElement,
    initialData: TerrainSceneData,
    initialOptions: TerrainSceneOptions,
    onContextLost?: () => void,
  ) {
    this.container = container;
    this.currentData = initialData;
    this.currentOptions = initialOptions;
    this.onContextLost = onContextLost;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x080b10);
    this.scene.fog = new THREE.FogExp2(0x080b10, 0.00085);

    const w = Math.max(container.clientWidth, 320);
    const h = Math.max(container.clientHeight, 240);
    this.camera = new THREE.PerspectiveCamera(42, w / h, 2, 4200);
    this.camera.position.set(340, 260, 410);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && !initialOptions.lowEndMode,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(
      this.isSoftwareGl || initialOptions.lowEndMode ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && !initialOptions.lowEndMode;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(w, h);
    container.appendChild(this.renderer.domElement);

    // Handle WebGL context loss safely
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.onContextLost?.();
    });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
    });

    // Studio environment map for crisp metallic/lens PBR reflections
    this.pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = this.pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // 3-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x8bb6d6, 0x1a222b, 0.9);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff1dc, 1.9);
    this.keyLight.position.set(360, 520, 280);
    this.keyLight.castShadow = !this.isSoftwareGl && !initialOptions.lowEndMode;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    const d = 420;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.camera.near = 60;
    this.keyLight.shadow.camera.far = 1400;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.04;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x7ec4cf, 0.75);
    this.rimLight.position.set(-400, 220, -360);
    this.scene.add(this.rimLight);

    // Procedural textures
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.terrainTex = createTerrainGridTexture(maxAniso);
    this.buildingTex = createBuildingTexture(maxAniso);
    this.solarTex = createSolarTexture(maxAniso);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.485;
    this.controls.minDistance = 85;
    this.controls.maxDistance = 1280;
    this.controls.target.set(0, 20, 0);
    if (initialOptions.heroMode) {
      this.controls.autoRotate = !this.isSoftwareGl;
      this.controls.autoRotateSpeed = 0.35;
      this.camera.position.set(310, 215, 385);
    }
    this.controls.addEventListener('start', () => {
      this.cameraGoalPos = null;
      this.cameraGoalTarget = null;
    });

    this.scene.add(this.worldGroup);
    this.scene.add(this.gridGroup);
    this.scene.add(this.obstacleGroup);

    this.droneRig = buildDroneModel();
    this.scene.add(this.droneRig.group);

    this.applyLighting(initialOptions.lighting);
    this.rebuildScene(initialData);
    this.applyVisibilityOptions(initialOptions);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.startLoop();
  }

  private handleResize(): void {
    if (this.destroyed) return;
    const w = Math.max(this.container.clientWidth, 1);
    const h = Math.max(this.container.clientHeight, 1);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  public applyLighting(preset: LightingPreset): void {
    const configs: Record<
      LightingPreset,
      { bg: number; fogDensity: number; key: number; keyInt: number; hemiSky: number; hemiGnd: number; hemiInt: number; rim: number; rimInt: number; pos: [number, number, number] }
    > = {
      night: {
        bg: 0x080b10,
        fogDensity: 0.00088,
        key: 0xdbeafe,
        keyInt: 1.55,
        hemiSky: 0x5c80a8,
        hemiGnd: 0x0f1620,
        hemiInt: 0.85,
        rim: 0xb7e3a0,
        rimInt: 0.72,
        pos: [340, 480, 260],
      },
      dawn: {
        bg: 0x101824,
        fogDensity: 0.00082,
        key: 0xffcda3,
        keyInt: 2.1,
        hemiSky: 0x7ba0c7,
        hemiGnd: 0x262124,
        hemiInt: 0.95,
        rim: 0x7ec4cf,
        rimInt: 0.7,
        pos: [480, 175, 220],
      },
      day: {
        bg: 0x1c2b3c,
        fogDensity: 0.00062,
        key: 0xfff7e6,
        keyInt: 2.4,
        hemiSky: 0x99c9ed,
        hemiGnd: 0x2e353d,
        hemiInt: 1.1,
        rim: 0x7ec4cf,
        rimInt: 0.55,
        pos: [290, 580, 280],
      },
      sunset: {
        bg: 0x14131c,
        fogDensity: 0.00086,
        key: 0xffaa75,
        keyInt: 2.2,
        hemiSky: 0x806a99,
        hemiGnd: 0x241d22,
        hemiInt: 0.92,
        rim: 0x7ec4cf,
        rimInt: 0.65,
        pos: [-460, 165, 220],
      },
    };
    const cfg = configs[preset];
    this.scene.background = new THREE.Color(cfg.bg);
    this.scene.fog = new THREE.FogExp2(cfg.bg, cfg.fogDensity);
    this.keyLight.color.setHex(cfg.key);
    this.keyLight.intensity = cfg.keyInt;
    this.keyLight.position.set(...cfg.pos);
    this.hemiLight.color.setHex(cfg.hemiSky);
    this.hemiLight.groundColor.setHex(cfg.hemiGnd);
    this.hemiLight.intensity = cfg.hemiInt;
    this.rimLight.color.setHex(cfg.rim);
    this.rimLight.intensity = cfg.rimInt;
  }

  public setCameraPreset(preset: CameraPreset): void {
    const alt = this.flightAltWorld;
    switch (preset) {
      case 'isometric':
        this.cameraGoalPos = new THREE.Vector3(330, 240, 390);
        this.cameraGoalTarget = new THREE.Vector3(0, 18, 0);
        break;
      case 'top':
        this.cameraGoalPos = new THREE.Vector3(0, 620, 45);
        this.cameraGoalTarget = new THREE.Vector3(0, 0, 0);
        break;
      case 'horizon':
        this.cameraGoalPos = new THREE.Vector3(-340, 92, 310);
        this.cameraGoalTarget = new THREE.Vector3(20, alt * 0.45, -20);
        break;
      case 'chase':
        if (this.flightCurve) {
          const p = this.flightCurve.getPointAt(this.flightProgress);
          const tan = this.flightCurve.getTangentAt(this.flightProgress);
          this.cameraGoalPos = p.clone().addScaledVector(tan, -85).add(new THREE.Vector3(0, 48, 0));
          this.cameraGoalTarget = p.clone().addScaledVector(tan, 35);
        }
        break;
    }
  }

  public updateOptions(opts: TerrainSceneOptions): void {
    const qualityChanged = opts.lowEndMode !== this.currentOptions.lowEndMode;
    const lightingChanged = opts.lighting !== this.currentOptions.lighting;
    this.currentOptions = opts;

    if (lightingChanged) {
      this.applyLighting(opts.lighting);
    }
    if (qualityChanged) {
      this.renderer.setPixelRatio(
        this.isSoftwareGl || opts.lowEndMode ? 1 : Math.min(window.devicePixelRatio, 2),
      );
      this.renderer.shadowMap.enabled = !this.isSoftwareGl && !opts.lowEndMode;
      this.keyLight.castShadow = !this.isSoftwareGl && !opts.lowEndMode;
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.applyVisibilityOptions(opts);
  }

  private applyVisibilityOptions(opts: TerrainSceneOptions): void {
    if (this.wireframeOverlay) {
      this.wireframeOverlay.visible = opts.showWireframe;
    }
    this.gridGroup.visible = opts.showGrid;
    this.obstacleGroup.visible = opts.showObstacles;
    this.droneRig.fovCone.visible = opts.showFovCone;
  }

  public rebuildScene(data: TerrainSceneData): void {
    this.currentData = data;
    disposeGroup(this.worldGroup);
    this.worldGroup.clear();
    disposeGroup(this.gridGroup);
    this.gridGroup.clear();
    disposeGroup(this.obstacleGroup);
    this.obstacleGroup.clear();
    this.wireframeOverlay = null;

    const { terrainSeed, reliefM, center, polygon, grid, droneConfig, obstacles } = data;
    const hAt = (x: number, z: number) => terrainHeightAt(x, z, terrainSeed, reliefM);

    // 1. Continuous sculpted 3D terrain mesh (no floating box sides!)
    const segs = 112;
    const size = 1800;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const lowCol = new THREE.Color(0x162230);
    const midCol = new THREE.Color(0x28363a);
    const highCol = new THREE.Color(0x3b454f);
    const ridgeCol = new THREE.Color(0x525d69);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const y = hAt(x, z);
      posAttr.setY(i, y);

      const t = THREE.MathUtils.clamp((y + reliefM * 0.65) / (reliefM * 2.1), 0, 1);
      if (t < 0.35) {
        _tmpColor.copy(lowCol).lerp(midCol, t / 0.35);
      } else if (t < 0.72) {
        _tmpColor.copy(midCol).lerp(highCol, (t - 0.35) / 0.37);
      } else {
        _tmpColor.copy(highCol).lerp(ridgeCol, (t - 0.72) / 0.28);
      }
      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }
    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      map: this.terrainTex,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.08,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.worldGroup.add(terrainMesh);

    // Subtle elevation wireframe contour overlay for clear 3D model reading
    const wireGeo = new THREE.WireframeGeometry(terrainGeo);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x7ec4cf,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    });
    const wireMesh = new THREE.LineSegments(wireGeo, wireMat);
    wireMesh.position.y = 0.28;
    this.wireframeOverlay = wireMesh;
    this.worldGroup.add(wireMesh);

    // 2. Crisp concentric radar/range rings on ground around plot center
    [160, 300, 460].forEach((radius, idx) => {
      const ringGeo = new THREE.RingGeometry(radius - 0.8, radius + 0.8, 96);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: idx === 0 ? 0xb7e3a0 : 0x7ec4cf,
        transparent: true,
        opacity: idx === 0 ? 0.25 : 0.11,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = hAt(0, 0) + 1.1;
      this.worldGroup.add(ring);
    });

    // 3. Architectural 3D Obstacles (buildings, towers, solar arrays, water basins)
    const bldgMat = new THREE.MeshStandardMaterial({
      map: this.buildingTex,
      roughness: 0.62,
      metalness: 0.28,
    });
    const roofMat = new THREE.MeshStandardMaterial({
      color: 0x263140,
      roughness: 0.78,
      metalness: 0.2,
    });
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x627385,
      roughness: 0.34,
      metalness: 0.82,
    });
    const solarMat = new THREE.MeshPhysicalMaterial({
      map: this.solarTex,
      roughness: 0.2,
      metalness: 0.75,
      clearcoat: 0.75,
    });
    const redBeaconMat = new THREE.MeshStandardMaterial({
      color: 0xf87171,
      emissive: 0xef4444,
      emissiveIntensity: 1.9,
    });

    obstacles.forEach((obs) => {
      const gy = hAt(obs.x, obs.z);
      const group = new THREE.Group();
      group.position.set(obs.x, gy, obs.z);
      if (obs.rotation) group.rotation.y = obs.rotation;

      if (obs.kind === 'building') {
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width + 4, 3, obs.depth + 4),
          roofMat,
        );
        plinth.position.y = 0.2;
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width, obs.height, obs.depth),
          bldgMat,
        );
        body.position.y = obs.height * 0.5;
        body.castShadow = true;
        body.receiveShadow = true;
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width + 1.2, 1.4, obs.depth + 1.2),
          roofMat,
        );
        parapet.position.y = obs.height + 0.5;
        const hvac = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width * 0.36, 3.2, obs.depth * 0.32),
          metalMat,
        );
        hvac.position.set(-obs.width * 0.16, obs.height + 2.1, 0);
        group.add(plinth, body, parapet, hvac);
      } else if (obs.kind === 'tower') {
        const base = new THREE.Mesh(new THREE.BoxGeometry(obs.width * 1.4, 2.2, obs.depth * 1.4), roofMat);
        base.position.y = 0.8;
        const mast = new THREE.Mesh(
          new THREE.CylinderGeometry(1.0, obs.width * 0.45, obs.height, 4),
          metalMat,
        );
        mast.position.y = obs.height * 0.5;
        mast.castShadow = true;
        const crossArmA = new THREE.Mesh(new THREE.BoxGeometry(obs.width * 2.2, 0.9, 1.1), metalMat);
        crossArmA.position.y = obs.height * 0.72;
        const crossArmB = new THREE.Mesh(new THREE.BoxGeometry(obs.width * 1.6, 0.8, 1.0), metalMat);
        crossArmB.position.y = obs.height * 0.86;
        const beacon = new THREE.Mesh(new THREE.SphereGeometry(1.1, 10, 10), redBeaconMat);
        beacon.position.y = obs.height + 1.1;
        group.add(base, mast, crossArmA, crossArmB, beacon);
      } else if (obs.kind === 'solar') {
        const rows = 4;
        const cols = Math.max(2, Math.round(obs.width / 16));
        const rowDepth = obs.depth / rows;
        const panelW = obs.width / cols - 2;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = -obs.width * 0.5 + (c + 0.5) * (obs.width / cols);
            const pz = -obs.depth * 0.5 + (r + 0.5) * rowDepth;
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, obs.height, 6), metalMat);
            post.position.set(px, obs.height * 0.5, pz);
            const panel = new THREE.Mesh(new THREE.BoxGeometry(panelW, 0.55, rowDepth * 0.65), solarMat);
            panel.position.set(px, obs.height + 0.4, pz);
            panel.rotation.x = 0.28;
            panel.castShadow = true;
            group.add(post, panel);
          }
        }
      } else if (obs.kind === 'water') {
        const waterMat = new THREE.MeshPhysicalMaterial({
          color: 0x0f3b54,
          roughness: 0.14,
          metalness: 0.2,
          clearcoat: 0.9,
          transparent: true,
          opacity: 0.88,
        });
        const basin = new THREE.Mesh(new THREE.BoxGeometry(obs.width, 1.4, obs.depth), waterMat);
        basin.position.y = 0.1;
        const rim = new THREE.Mesh(
          new THREE.BoxGeometry(obs.width + 5, 0.8, obs.depth + 5),
          roofMat,
        );
        rim.position.y = -0.35;
        group.add(rim, basin);
      }

      this.obstacleGroup.add(group);
    });

    // 4. Instanced vegetation groves surrounding the survey zone
    const treeCount = 86;
    const trunkGeo = new THREE.CylinderGeometry(0.55, 0.85, 6.2, 6);
    trunkGeo.translate(0, 3.1, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.95 });
    const canopyGeo = new THREE.ConeGeometry(4.8, 12.5, 7);
    canopyGeo.translate(0, 10.5, 0);
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x2c473b, roughness: 0.86 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, treeCount);
    let placed = 0;
    for (let i = 0; i < 240 && placed < treeCount; i++) {
      const ang = i * 2.39996 + terrainSeed;
      const rad = 195 + (Math.abs(Math.sin(i * 19.3 + terrainSeed)) * 340);
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const ty = hAt(tx, tz);
      const scale = 0.8 + Math.abs(Math.sin(i * 7.7)) * 0.45;
      _dummyObj.position.set(tx, ty - 0.5, tz);
      _dummyObj.rotation.set(0, ang, 0);
      _dummyObj.scale.set(scale, scale, scale);
      _dummyObj.updateMatrix();
      trunks.setMatrixAt(placed, _dummyObj.matrix);
      canopies.setMatrixAt(placed, _dummyObj.matrix);
      const shade = 0.85 + Math.abs(Math.cos(i * 5.3)) * 0.35;
      _tmpColor.setRGB(0.18 * shade, 0.34 * shade, 0.27 * shade);
      canopies.setColorAt(placed, _tmpColor);
      placed++;
    }
    trunks.count = placed;
    canopies.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    canopies.instanceMatrix.needsUpdate = true;
    if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    canopies.computeBoundingSphere();
    this.obstacleGroup.add(trunks, canopies);

    // 5. Survey Polygon Boundary + Vertical Airspace Curtain
    const flightAltWorld = THREE.MathUtils.clamp(droneConfig.altitudeM * 0.82, 34, 150);
    this.flightAltWorld = flightAltWorld;

    if (polygon.length >= 3) {
      const worldPts = polygon.map((p) => {
        const local = latLngToLocal(p, center);
        const x = local.x;
        const z = -local.y;
        return new THREE.Vector3(x, hAt(x, z) + 1.8, z);
      });
      const closedPts = [...worldPts, worldPts[0].clone()];
      const boundaryCurve = new THREE.CatmullRomCurve3(closedPts, false, 'catmullrom', 0.02);
      const boundaryTube = new THREE.Mesh(
        new THREE.TubeGeometry(boundaryCurve, Math.max(48, polygon.length * 16), 1.6, 8, false),
        new THREE.MeshBasicMaterial({ color: 0xb7e3a0 }),
      );
      this.gridGroup.add(boundaryTube);

      // Vertical translucent boundary curtain rising to flight altitude
      const curtainPositions: number[] = [];
      for (let i = 0; i < worldPts.length; i++) {
        const a = worldPts[i];
        const b = worldPts[(i + 1) % worldPts.length];
        const topA = hAt(a.x, a.z) + flightAltWorld;
        const topB = hAt(b.x, b.z) + flightAltWorld;
        curtainPositions.push(
          a.x, a.y, a.z,
          b.x, b.y, b.z,
          b.x, topB, b.z,
          a.x, a.y, a.z,
          b.x, topB, b.z,
          a.x, topA, a.z,
        );
      }
      const curtainGeo = new THREE.BufferGeometry();
      curtainGeo.setAttribute('position', new THREE.Float32BufferAttribute(curtainPositions, 3));
      const curtainMat = new THREE.MeshBasicMaterial({
        color: 0xb7e3a0,
        transparent: true,
        opacity: 0.075,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.gridGroup.add(new THREE.Mesh(curtainGeo, curtainMat));

      // Corner survey pins
      const pinGeo = new THREE.CylinderGeometry(1.4, 0.3, 10, 8);
      const pinMat = new THREE.MeshStandardMaterial({
        color: 0xb7e3a0,
        emissive: 0x6ea858,
        emissiveIntensity: 0.55,
      });
      worldPts.forEach((pt) => {
        const pin = new THREE.Mesh(pinGeo, pinMat);
        pin.position.set(pt.x, pt.y + 4, pt.z);
        this.gridGroup.add(pin);
      });
    }

    // 6. Lawnmower Flight Path Tube + Photography Capture Waypoints
    if (grid.pathLocal.length >= 2) {
      const pathPts = grid.pathLocal.map((lp) => {
        const x = lp.x;
        const z = -lp.y;
        return new THREE.Vector3(x, hAt(x, z) + flightAltWorld, z);
      });
      this.flightCurve = new THREE.CatmullRomCurve3(pathPts, false, 'catmullrom', 0.05);

      const pathGeo = new THREE.TubeGeometry(
        this.flightCurve,
        Math.min(420, pathPts.length * 10),
        1.05,
        6,
        false,
      );
      const pathMat = new THREE.MeshBasicMaterial({
        color: 0x7ec4cf,
        transparent: true,
        opacity: 0.88,
      });
      this.gridGroup.add(new THREE.Mesh(pathGeo, pathMat));

      // Vertical launch & return stem lines
      [pathPts[0], pathPts[pathPts.length - 1]].forEach((endPt, i) => {
        const gY = hAt(endPt.x, endPt.z);
        const stemGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(endPt.x, gY, endPt.z),
          endPt.clone(),
        ]);
        const stem = new THREE.Line(
          stemGeo,
          new THREE.LineBasicMaterial({ color: i === 0 ? 0xb7e3a0 : 0xf59e0b, transparent: true, opacity: 0.65 }),
        );
        this.gridGroup.add(stem);

        const pad = new THREE.Mesh(
          new THREE.CylinderGeometry(7, 7.6, 0.8, 24),
          new THREE.MeshStandardMaterial({ color: 0x1e2836, roughness: 0.6 }),
        );
        pad.position.set(endPt.x, gY + 0.4, endPt.z);
        const padRing = new THREE.Mesh(
          new THREE.RingGeometry(4.6, 5.8, 24),
          new THREE.MeshBasicMaterial({
            color: i === 0 ? 0xb7e3a0 : 0xf59e0b,
            side: THREE.DoubleSide,
          }),
        );
        padRing.rotation.x = -Math.PI / 2;
        padRing.position.set(endPt.x, gY + 0.85, endPt.z);
        this.gridGroup.add(pad, padRing);
      });

      // Instanced capture waypoints
      const maxPts = Math.min(grid.capturePoints.length, 320);
      if (maxPts > 0) {
        const wpGeo = new THREE.SphereGeometry(1.5, 8, 8);
        const wpMat = new THREE.MeshBasicMaterial({ color: 0xb7e3a0 });
        const wpInst = new THREE.InstancedMesh(wpGeo, wpMat, maxPts);
        for (let i = 0; i < maxPts; i++) {
          const cp = grid.capturePoints[Math.floor((i * grid.capturePoints.length) / maxPts)];
          const x = cp.local.x;
          const z = -cp.local.y;
          _dummyObj.position.set(x, hAt(x, z) + flightAltWorld, z);
          _dummyObj.scale.set(1, 1, 1);
          _dummyObj.updateMatrix();
          wpInst.setMatrixAt(i, _dummyObj.matrix);
        }
        wpInst.instanceMatrix.needsUpdate = true;
        wpInst.computeBoundingSphere();
        this.gridGroup.add(wpInst);
      }

      // Position drone immediately at start of path
      this.positionDrone(0);
    } else {
      this.flightCurve = null;
      this.droneRig.group.position.set(0, hAt(0, 0) + flightAltWorld, 0);
    }

    // Re-apply visibility toggles
    this.applyVisibilityOptions(this.currentOptions);
  }

  private positionDrone(t: number): void {
    if (!this.flightCurve) return;
    const clamped = ((t % 1) + 1) % 1;
    this.flightCurve.getPointAt(clamped, _tmpVecA);
    this.flightCurve.getTangentAt(clamped, _tmpVecB);
    this.droneRig.group.position.copy(_tmpVecA);
    _tmpVecC.copy(_tmpVecA).add(_tmpVecB);
    this.droneRig.group.lookAt(_tmpVecC);

    // Update FOV cone height to touch actual terrain directly beneath the drone
    const groundY = terrainHeightAt(
      _tmpVecA.x,
      _tmpVecA.z,
      this.currentData.terrainSeed,
      this.currentData.reliefM,
    );
    const heightAboveGround = Math.max(12, _tmpVecA.y - groundY - 2.4);
    const spread = Math.max(14, Math.min(48, heightAboveGround * 0.44));
    this.droneRig.fovCone.scale.set(spread, heightAboveGround, spread);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.destroyed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private startLoop(): void {
    const tick = () => {
      if (this.destroyed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (!this.contextLost) {
        // Spin quadcopter rotors continuously when playing
        const rotorSpin = this.currentOptions.playing ? dt * 26 : dt * 3;
        for (const r of this.droneRig.rotors) {
          r.rotation.y += rotorSpin;
        }

        // Advance drone smoothly along lawnmower flight path
        if (this.currentOptions.playing && this.flightCurve) {
          const speed = 0.018 * this.currentOptions.speedMultiplier;
          this.flightProgress = (this.flightProgress + dt * speed) % 1;
          this.positionDrone(this.flightProgress);
        }

        // Smooth camera preset transitions
        if (this.cameraGoalPos && this.cameraGoalTarget) {
          this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.cameraGoalPos.x, 4.5, dt);
          this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.cameraGoalPos.y, 4.5, dt);
          this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.cameraGoalPos.z, 4.5, dt);
          this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.cameraGoalTarget.x, 4.5, dt);
          this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.cameraGoalTarget.y, 4.5, dt);
          this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.cameraGoalTarget.z, 4.5, dt);
          if (this.camera.position.distanceTo(this.cameraGoalPos) < 1.2) {
            this.cameraGoalPos = null;
            this.cameraGoalTarget = null;
          }
        }

        this.controls.update();
        this.renderer.render(this.scene, this.camera);
      }

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };
    this.frameId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.controls.dispose();
    disposeGroup(this.worldGroup);
    disposeGroup(this.gridGroup);
    disposeGroup(this.obstacleGroup);
    disposeGroup(this.droneRig.group);
    this.terrainTex.dispose();
    this.buildingTex.dispose();
    this.solarTex.dispose();
    this.pmrem.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
