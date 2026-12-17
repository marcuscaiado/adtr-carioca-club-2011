import * as THREE from 'three';
import { LightingCue } from '../data/setlist';
import {
  createBackdropTexture,
  createGlowTexture,
  createKickDrumHeadTexture,
  createMarshallCabTexture,
  createOrlandoJerseyTexture,
} from './textures';

export type CameraPresetId = 'front' | 'pit' | 'mezanino' | 'stageLeft' | 'drums' | 'orbit';

export interface CameraPreset {
  id: CameraPresetId;
  label: string;
  subtitle: string;
  position: [number, number, number];
  target: [number, number, number];
}

export const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'front',
    label: 'Grade / Front Row',
    subtitle: 'Colado na grade, olhando pro Jeremy e Kevin (#12)',
    position: [0.35, 2.15, 7.6],
    target: [0, 2.85, -3.5],
  },
  {
    id: 'pit',
    label: 'Mosh Pit',
    subtitle: 'No meio da roda na pista do Carioca Club',
    position: [-1.1, 1.95, 11.4],
    target: [0, 2.75, -3.2],
  },
  {
    id: 'mezanino',
    label: 'Mezanino',
    subtitle: 'Vista elevada clássica do andar superior',
    position: [6.4, 5.8, 12.2],
    target: [0, 2.3, -2.6],
  },
  {
    id: 'stageLeft',
    label: 'Palco · Lado Neil',
    subtitle: 'Atrás dos Marshalls vendo banda e pista lotada',
    position: [-6.4, 3.0, -1.8],
    target: [1.6, 2.2, 1.4],
  },
  {
    id: 'drums',
    label: 'Bateria · POV Alex',
    subtitle: 'Atrás do kit olhando pro mar de gente',
    position: [0.2, 3.6, -5.2],
    target: [0, 1.8, 8.5],
  },
  {
    id: 'orbit',
    label: 'Órbita Livre',
    subtitle: 'Arraste para girar · Scroll para zoom',
    position: [-3.8, 3.8, 12.8],
    target: [0, 2.5, -2.2],
  },
];

interface BeamRig {
  pivot: THREE.Group;
  cone: THREE.Mesh;
  material: THREE.ShaderMaterial;
  baseAngleX: number;
  baseAngleZ: number;
  phase: number;
  role: 'primary' | 'secondary' | 'accent';
}

interface BandMemberRig {
  group: THREE.Group;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  basePos: THREE.Vector3;
  role: 'vocal' | 'lead' | 'rhythm' | 'bass' | 'drums';
}

interface CrowdAgent {
  baseX: number;
  baseZ: number;
  height: number;
  phase: number;
  armUp: number;
  inPit: boolean;
  pitAngle: number;
  pitRadius: number;
}

const BEAM_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewPos = -mvPos.xyz;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  uniform float uPhase;
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewPos;

  void main() {
    // vUv.y goes 0 at tip (fixture) to 1 at wide end (inverted cylinder cone)
    float along = clamp(1.0 - vUv.y, 0.0, 1.0);
    float fadeLength = pow(along, 1.45) * smoothstep(0.0, 0.08, vUv.y);
    vec3 viewDir = normalize(vViewPos);
    float edge = abs(dot(normalize(vNormalView), viewDir));
    float fresnel = pow(edge, 1.65);

    // Subtle animated stage haze streaks
    float haze = 0.84 + 0.16 * sin(vUv.y * 12.0 - uTime * 2.2 + uPhase)
                      * cos(vUv.x * 18.0 + uTime * 0.9);

    float alpha = fadeLength * fresnel * haze * uIntensity * 0.42;
    gl_FragColor = vec4(uColor * (1.1 + along * 0.4), clamp(alpha, 0.0, 0.85));
  }
`;

export interface StageStateInput {
  isPlaying: boolean;
  bpm: number;
  cue: LightingCue;
  crowdAnimated: boolean;
  cameraPreset: CameraPresetId;
  strobeFlashOverride?: number;
}

export class CariocaStageScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private rafId: number | null = null;
  private clock = new THREE.Clock();
  private elapsed = 0;

  private state: StageStateInput = {
    isPlaying: true,
    bpm: 176,
    cue: {
      at: 0,
      label: 'Intro',
      primary: '#22d3ee',
      secondary: '#ec4899',
      accent: '#ffffff',
      intensity: 1.2,
      strobe: 0.2,
      mosh: 0.7,
      blinders: true,
      fogDensity: 0.03,
    },
    crowdAnimated: true,
    cameraPreset: 'front',
  };

  // Smooth lighting color interpolation
  private curPrimary = new THREE.Color('#22d3ee');
  private curSecondary = new THREE.Color('#ec4899');
  private curAccent = new THREE.Color('#ffffff');
  private targetPrimary = new THREE.Color('#22d3ee');
  private targetSecondary = new THREE.Color('#ec4899');
  private targetAccent = new THREE.Color('#ffffff');

  // Camera smoothing + Free orbit
  private camPos = new THREE.Vector3(0.35, 2.15, 7.6);
  private camTarget = new THREE.Vector3(0, 2.85, -3.5);
  private orbitTheta = -0.22;
  private orbitPhi = 1.32;
  private orbitRadius = 14.2;
  private isDragging = false;
  private lastPointer = { x: 0, y: 0 };

  // Dynamic rig references
  private beams: BeamRig[] = [];
  private blinderSprites: THREE.Sprite[] = [];
  private ledBarMaterials: THREE.MeshBasicMaterial[] = [];
  private stageSpotLeft!: THREE.PointLight;
  private stageSpotRight!: THREE.PointLight;
  private stageCenterLight!: THREE.PointLight;
  private backWashLight!: THREE.PointLight;
  private strobeLight!: THREE.PointLight;
  private bandMembers: BandMemberRig[] = [];
  private cymbals: THREE.Mesh[] = [];

  // Instanced crowd + 2011 glowing screens + crowdsurfers
  private crowdAgents: CrowdAgent[] = [];
  private crowdBodyMesh!: THREE.InstancedMesh;
  private crowdHeadMesh!: THREE.InstancedMesh;
  private crowdArmMesh!: THREE.InstancedMesh;
  private phoneScreenMesh!: THREE.InstancedMesh;
  private phoneCount = 44;
  private phoneSeeds: { x: number; z: number; y: number; phase: number; color: THREE.Color }[] = [];
  private surfers: { mesh: THREE.Group; phase: number; laneX: number }[] = [];
  private hazeParticles!: THREE.Points;

  private dummy = new THREE.Object3D();
  private resizeObserver: ResizeObserver;
  private strobePulse = 0;

  constructor(container: HTMLElement) {
    this.container = container;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#040407');
    this.scene.fog = new THREE.FogExp2('#050509', 0.032);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(54, w / h, 0.1, 90);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.buildVenue();
    this.buildStageAndTruss();
    this.buildBacklineAndBand();
    this.buildLightingRig();
    this.buildInstancedCrowd();
    this.buildHazeParticles();
    this.bindPointerControls();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  public updateState(partial: Partial<StageStateInput>): void {
    this.state = { ...this.state, ...partial };
    this.targetPrimary.set(this.state.cue.primary);
    this.targetSecondary.set(this.state.cue.secondary);
    this.targetAccent.set(this.state.cue.accent);
    if (partial.strobeFlashOverride) {
      this.strobePulse = Math.max(this.strobePulse, partial.strobeFlashOverride);
    }
  }

  public triggerStrobeBurst(): void {
    this.strobePulse = 1.0;
  }

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private bindPointerControls(): void {
    const dom = this.renderer.domElement;
    dom.style.cursor = 'grab';

    const onDown = (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      dom.style.cursor = 'grabbing';
      if (this.state.cameraPreset !== 'orbit') {
        // Compute current orbit angles from camera position relative to target
        const offset = this.camPos.clone().sub(this.camTarget);
        this.orbitRadius = Math.max(6, Math.min(24, offset.length()));
        this.orbitTheta = Math.atan2(offset.x, offset.z);
        this.orbitPhi = Math.acos(THREE.MathUtils.clamp(offset.y / this.orbitRadius, -0.95, 0.95));
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!this.isDragging) return;
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer = { x: e.clientX, y: e.clientY };
      this.orbitTheta -= dx * 0.0065;
      this.orbitPhi = THREE.MathUtils.clamp(this.orbitPhi - dy * 0.005, 0.65, 1.54);
      this.state.cameraPreset = 'orbit';
    };

    const onUp = () => {
      this.isDragging = false;
      dom.style.cursor = 'grab';
    };

    const onWheel = (e: WheelEvent) => {
      if (this.state.cameraPreset !== 'orbit') return;
      e.preventDefault();
      this.orbitRadius = THREE.MathUtils.clamp(this.orbitRadius + e.deltaY * 0.01, 6.5, 23);
    };

    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
  }

  private buildVenue(): void {
    // Ambient base so silhouettes stay crisp against glowing backdrop
    const ambient = new THREE.AmbientLight('#1d2030', 0.65);
    this.scene.add(ambient);

    // Floor (Carioca Club dark club floor)
    const floorGeo = new THREE.PlaneGeometry(36, 42);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#0a0a0e',
      roughness: 0.72,
      metalness: 0.15,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, 7);
    this.scene.add(floor);

    // Side walls & ceiling
    const wallMat = new THREE.MeshStandardMaterial({
      color: '#0c0c12',
      roughness: 0.9,
      metalness: 0.1,
    });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12, 36), wallMat);
    leftWall.position.set(-10.5, 6, 6);
    this.scene.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 12, 36), wallMat);
    rightWall.position.set(10.5, 6, 6);
    this.scene.add(rightWall);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(24, 38), wallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 10.6, 6);
    this.scene.add(ceiling);

    // Iconic Carioca Club Side Mezanino (Balconies on left & right)
    const mezMat = new THREE.MeshStandardMaterial({
      color: '#161620',
      roughness: 0.65,
      metalness: 0.35,
    });
    const railMat = new THREE.MeshStandardMaterial({
      color: '#3f3f4e',
      roughness: 0.4,
      metalness: 0.7,
    });

    for (const side of [-1, 1]) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 19), mezMat);
      deck.position.set(side * 8.8, 4.4, 9.5);
      this.scene.add(deck);

      // Front fascia lip
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.95, 19), mezMat);
      fascia.position.set(side * 7.25, 4.7, 9.5);
      this.scene.add(fascia);

      // Metal handrail
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 19, 8), railMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * 7.25, 5.45, 9.5);
      this.scene.add(rail);

      // Balcony silhouetted spectators
      const specMat = new THREE.MeshBasicMaterial({ color: '#050508' });
      for (let z = 1.5; z < 17; z += 1.25) {
        const person = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.55, 4, 6), specMat);
        person.position.set(side * 7.65, 5.15, z + (Math.sin(z * 4) * 0.15));
        this.scene.add(person);
      }
    }
  }

  private buildStageAndTruss(): void {
    // Raised stage deck (Carioca Club proscenium height ~1.35m)
    const stageDeck = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 1.35, 8.6),
      new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.78, metalness: 0.12 }),
    );
    stageDeck.position.set(0, 0.675, -3.2);
    this.scene.add(stageDeck);

    // Stage front edge trim + barrier rail (a grade!)
    const barrierMat = new THREE.MeshStandardMaterial({
      color: '#2d313d',
      roughness: 0.45,
      metalness: 0.8,
    });
    const barrierTop = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 14.5, 10), barrierMat);
    barrierTop.rotation.z = Math.PI / 2;
    barrierTop.position.set(0, 1.15, 2.2);
    this.scene.add(barrierTop);

    for (let x = -6.5; x <= 6.5; x += 1.625) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.15, 0.12), barrierMat);
      post.position.set(x, 0.575, 2.2);
      this.scene.add(post);
    }

    // Front stage monitors / stomping boxes (Jeremy & Kevin stood on these in the real footage!)
    const monitorMat = new THREE.MeshStandardMaterial({ color: '#17171c', roughness: 0.85 });
    for (const mx of [-3.4, -1.35, 0, 1.55, 3.55]) {
      const wedge = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.42, 0.68), monitorMat);
      wedge.position.set(mx, 1.56, 0.72);
      wedge.rotation.x = 0.22;
      this.scene.add(wedge);
    }

    // Iconic June 9, 2011 ADTR Eagle & Stars-and-Stripes Backdrop
    const backdropTex = createBackdropTexture();
    const backdrop = new THREE.Mesh(
      new THREE.PlaneGeometry(12.2, 5.8),
      new THREE.MeshStandardMaterial({
        map: backdropTex,
        roughness: 0.88,
        metalness: 0.04,
      }),
    );
    backdrop.position.set(0, 4.4, -7.2);
    this.scene.add(backdrop);

    // Carioca Club proscenium warm beige/gold side curtains (visible in real 09/06/2011 photos!)
    const curtainMat = new THREE.MeshStandardMaterial({
      color: '#8f754d',
      roughness: 0.92,
      metalness: 0.05,
    });
    for (const side of [-1, 1]) {
      const curtain = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 6.8, 10), curtainMat);
      curtain.scale.set(0.75, 1, 0.55);
      curtain.position.set(side * 6.5, 4.6, -0.35);
      this.scene.add(curtain);
    }

    // Proscenium header beam
    const header = new THREE.Mesh(
      new THREE.BoxGeometry(16.4, 0.6, 0.9),
      new THREE.MeshStandardMaterial({ color: '#15151a', roughness: 0.8 }),
    );
    header.position.set(0, 7.65, -0.1);
    this.scene.add(header);

    // Aluminum Box-Truss Towers (left & right front stage — visible in Wb_fhffgKeI.jpg & AAehlPfZ-Qg.jpg)
    const trussMat = new THREE.MeshStandardMaterial({
      color: '#9ca3af',
      roughness: 0.35,
      metalness: 0.85,
    });

    const buildVerticalTruss = (x: number, z: number, height: number) => {
      const g = new THREE.Group();
      for (const ox of [-0.22, 0.22]) {
        for (const oz of [-0.22, 0.22]) {
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, height, 6), trussMat);
          pole.position.set(ox, height / 2, oz);
          g.add(pole);
        }
      }
      for (let y = 0.5; y < height; y += 0.65) {
        const rung = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.035, 0.46), trussMat);
        rung.position.set(0, y, 0);
        g.add(rung);
      }
      g.position.set(x, 1.35, z);
      this.scene.add(g);
    };

    buildVerticalTruss(-6.1, 0.2, 5.4);
    buildVerticalTruss(6.1, 0.2, 5.4);

    // Horizontal overhead trusses (FOH + Mid Stage + Back Stage)
    const buildHorizontalTruss = (y: number, z: number, width: number) => {
      const g = new THREE.Group();
      for (const oy of [-0.2, 0.2]) {
        for (const oz of [-0.2, 0.2]) {
          const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, width, 6), trussMat);
          rail.rotation.z = Math.PI / 2;
          rail.position.set(0, oy, oz);
          g.add(rail);
        }
      }
      for (let x = -width / 2 + 0.5; x < width / 2; x += 0.9) {
        const strut = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.42), trussMat);
        strut.position.set(x, 0, 0);
        g.add(strut);
      }
      g.position.set(0, y, z);
      this.scene.add(g);
    };

    buildHorizontalTruss(7.35, 3.2, 13.8);
    buildHorizontalTruss(7.0, -1.8, 12.6);
    buildHorizontalTruss(6.8, -5.6, 12.0);
  }

  private buildBacklineAndBand(): void {
    const cabTex = createMarshallCabTexture();
    const cabMat = new THREE.MeshStandardMaterial({ map: cabTex, roughness: 0.72, metalness: 0.15 });
    const headMat = new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.5, metalness: 0.4 });
    const goldPlateMat = new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.3, metalness: 0.8 });

    // Dual Marshall 4x12 double-stacks flanking the stage (just like SfyQJVlW-IY.jpg & Wb_fhffgKeI.jpg!)
    const buildMarshallStack = (x: number, z: number, rotY: number) => {
      const g = new THREE.Group();
      const lower = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.55), cabMat);
      lower.position.y = 0.575;
      g.add(lower);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.12, 0.52), cabMat);
      upper.position.y = 1.71;
      g.add(upper);

      const ampHead = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 0.42), headMat);
      ampHead.position.y = 2.48;
      g.add(ampHead);

      const faceplate = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.16), goldPlateMat);
      faceplate.position.set(0, 2.42, 0.215);
      g.add(faceplate);

      g.position.set(x, 1.35, z);
      g.rotation.y = rotY;
      this.scene.add(g);
    };

    buildMarshallStack(-5.0, -3.5, 0.22);
    buildMarshallStack(-3.8, -4.1, 0.14);
    buildMarshallStack(5.0, -3.5, -0.22);
    buildMarshallStack(3.8, -4.1, -0.14);

    // Drum Riser + Alex Shelnutt's Kit
    const riser = new THREE.Mesh(
      new THREE.BoxGeometry(3.5, 0.52, 2.6),
      new THREE.MeshStandardMaterial({ color: '#121217', roughness: 0.85 }),
    );
    riser.position.set(0, 1.61, -4.5);
    this.scene.add(riser);

    const drumGroup = new THREE.Group();
    drumGroup.position.set(0, 1.87, -4.45);

    const kickTex = createKickDrumHeadTexture();
    const kick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.72, 20),
      [
        new THREE.MeshStandardMaterial({ color: '#1b1d26', roughness: 0.4, metalness: 0.5 }),
        new THREE.MeshStandardMaterial({ map: kickTex, roughness: 0.5 }),
        new THREE.MeshStandardMaterial({ color: '#111', roughness: 0.8 }),
      ],
    );
    kick.rotation.x = Math.PI / 2;
    kick.position.set(0, 0.55, 0.35);
    drumGroup.add(kick);

    const shellMat = new THREE.MeshStandardMaterial({ color: '#272a35', roughness: 0.35, metalness: 0.55 });
    const tom1 = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 14), shellMat);
    tom1.position.set(-0.34, 1.15, 0.25);
    tom1.rotation.x = 0.4;
    drumGroup.add(tom1);

    const floorTom = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 14), shellMat);
    floorTom.position.set(0.68, 0.65, 0.15);
    drumGroup.add(floorTom);

    const cymbalMat = new THREE.MeshStandardMaterial({
      color: '#eab308',
      roughness: 0.22,
      metalness: 0.92,
      emissive: '#422006',
      emissiveIntensity: 0.3,
    });
    const cymbalPositions: [number, number, number, number][] = [
      [-0.85, 1.55, 0.45, 0.38],
      [-0.38, 1.72, 0.55, 0.36],
      [0.42, 1.72, 0.52, 0.36],
      [0.98, 1.52, 0.35, 0.42], // China cymbal!
    ];
    for (const [cx, cy, cz, rad] of cymbalPositions) {
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.022, cy, 6),
        new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.9, roughness: 0.2 }),
      );
      stand.position.set(cx, cy / 2, cz);
      drumGroup.add(stand);

      const cym = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad * 0.98, 0.025, 18), cymbalMat);
      cym.position.set(cx, cy, cz);
      cym.rotation.x = 0.22;
      drumGroup.add(cym);
      this.cymbals.push(cym);
    }
    this.scene.add(drumGroup);

    // Helper to build stylized band performers matching June 9, 2011 outfits!
    const skinMat = new THREE.MeshStandardMaterial({ color: '#d6a584', roughness: 0.72 });
    const darkPantsMat = new THREE.MeshStandardMaterial({ color: '#14151b', roughness: 0.85 });
    const khakiShortsMat = new THREE.MeshStandardMaterial({ color: '#8f7d60', roughness: 0.85 });
    const orlandoTex = createOrlandoJerseyTexture();

    const buildPerformer = (opts: {
      role: BandMemberRig['role'];
      pos: [number, number, number];
      torsoMat: THREE.Material;
      legsMat: THREE.Material;
      guitarColor?: string;
      isBass?: boolean;
      hasMic?: boolean;
      sleeveless?: boolean;
    }): BandMemberRig => {
      const group = new THREE.Group();
      group.position.set(...opts.pos);

      // Legs
      const legL = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 4, 8), opts.legsMat);
      legL.position.set(-0.16, 0.45, 0);
      group.add(legL);
      const legR = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.62, 4, 8), opts.legsMat);
      legR.position.set(0.16, 0.45, 0);
      group.add(legR);

      // Torso
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.68, 0.28), opts.torsoMat);
      torso.position.set(0, 1.14, 0);
      group.add(torso);

      // Head + hair
      const headGroup = new THREE.Group();
      headGroup.position.set(0, 1.66, 0);
      const skull = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), skinMat);
      headGroup.add(skull);
      const hair = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        new THREE.MeshStandardMaterial({ color: '#1b1614', roughness: 0.9 }),
      );
      hair.position.y = 0.02;
      headGroup.add(hair);
      group.add(headGroup);

      // Arms
      const armMat = opts.sleeveless ? skinMat : opts.torsoMat;
      const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.48, 4, 6), armMat);
      leftArm.position.set(-0.33, 1.14, 0.08);
      leftArm.rotation.z = 0.25;
      group.add(leftArm);

      const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.48, 4, 6), armMat);
      rightArm.position.set(0.33, 1.14, 0.14);
      rightArm.rotation.z = -0.25;
      group.add(rightArm);

      // Guitar or Bass
      if (opts.guitarColor) {
        const gtrGroup = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.5, 0.08),
          new THREE.MeshStandardMaterial({
            color: opts.guitarColor,
            roughness: 0.22,
            metalness: 0.25,
          }),
        );
        gtrGroup.add(body);
        const neck = new THREE.Mesh(
          new THREE.BoxGeometry(0.075, opts.isBass ? 0.92 : 0.72, 0.05),
          new THREE.MeshStandardMaterial({ color: '#3b281c', roughness: 0.6 }),
        );
        neck.position.set(0, opts.isBass ? 0.66 : 0.56, 0);
        gtrGroup.add(neck);
        gtrGroup.position.set(0.04, 0.96, 0.22);
        gtrGroup.rotation.z = 1.05;
        torso.add(gtrGroup);
      }

      if (opts.hasMic) {
        const mic = new THREE.Mesh(
          new THREE.CylinderGeometry(0.028, 0.02, 0.22, 8),
          new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.85, roughness: 0.25 }),
        );
        mic.position.set(0, 0.24, 0.12);
        mic.rotation.x = 0.7;
        rightArm.add(mic);
      }

      this.scene.add(group);
      return {
        group,
        torso,
        head: headGroup,
        leftArm,
        rightArm,
        basePos: new THREE.Vector3(...opts.pos),
        role: opts.role,
      };
    };

    // 1. Jeremy McKinnon (Center vocals, black graphic tee)
    this.bandMembers.push(
      buildPerformer({
        role: 'vocal',
        pos: [0.35, 1.35, -0.35],
        torsoMat: new THREE.MeshStandardMaterial({ color: '#14151c', roughness: 0.82 }),
        legsMat: darkPantsMat,
        hasMic: true,
      }),
    );

    // 2. Kevin Skaff (Viewer's right — iconic ORLANDO #12 jersey + khaki shorts + dark guitar!)
    this.bandMembers.push(
      buildPerformer({
        role: 'lead',
        pos: [2.85, 1.35, -1.2],
        torsoMat: new THREE.MeshStandardMaterial({ map: orlandoTex, roughness: 0.7 }),
        legsMat: khakiShortsMat,
        guitarColor: '#1a1c24',
        sleeveless: true,
      }),
    );

    // 3. Neil Westfall (Viewer's left — dark shirt + white Les Paul!)
    this.bandMembers.push(
      buildPerformer({
        role: 'rhythm',
        pos: [-3.15, 1.35, -1.35],
        torsoMat: new THREE.MeshStandardMaterial({ color: '#22242c', roughness: 0.82 }),
        legsMat: darkPantsMat,
        guitarColor: '#f8fafc',
      }),
    );

    // 4. Joshua Woodard (Center-left — white t-shirt + bass!)
    this.bandMembers.push(
      buildPerformer({
        role: 'bass',
        pos: [-1.45, 1.35, -2.55],
        torsoMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.85 }),
        legsMat: darkPantsMat,
        guitarColor: '#27272a',
        isBass: true,
      }),
    );

    // 5. Alex Shelnutt (Center-back drum riser)
    this.bandMembers.push(
      buildPerformer({
        role: 'drums',
        pos: [0, 1.92, -4.95],
        torsoMat: new THREE.MeshStandardMaterial({ color: '#171921', roughness: 0.85 }),
        legsMat: darkPantsMat,
      }),
    );
  }

  private buildLightingRig(): void {
    const glowTex = createGlowTexture();

    // Dynamic point lights illuminating band, Marshall stacks, and backdrop
    this.stageSpotLeft = new THREE.PointLight('#22d3ee', 26, 26, 1.5);
    this.stageSpotLeft.position.set(-4.5, 6.2, -1.2);
    this.scene.add(this.stageSpotLeft);

    this.stageSpotRight = new THREE.PointLight('#ec4899', 26, 26, 1.5);
    this.stageSpotRight.position.set(4.5, 6.2, -1.2);
    this.scene.add(this.stageSpotRight);

    this.stageCenterLight = new THREE.PointLight('#ffffff', 22, 22, 1.6);
    this.stageCenterLight.position.set(0, 6.4, 0.8);
    this.scene.add(this.stageCenterLight);

    this.backWashLight = new THREE.PointLight('#3b82f6', 24, 20, 1.5);
    this.backWashLight.position.set(0, 4.6, -5.0);
    this.scene.add(this.backWashLight);

    this.strobeLight = new THREE.PointLight('#ffffff', 0, 34, 1.2);
    this.strobeLight.position.set(0, 6.8, 1.5);
    this.scene.add(this.strobeLight);

    // Volumetric spotlight beams (overhead stage truss + side vertical truss moving heads)
    const beamSpecs: {
      pos: [number, number, number];
      angleX: number;
      angleZ: number;
      len: number;
      rad: number;
      role: BeamRig['role'];
      phase: number;
    }[] = [
      // Back-truss sweeping beams
      { pos: [-4.6, 6.7, -5.2], angleX: 0.36, angleZ: 0.25, len: 12.5, rad: 1.85, role: 'primary', phase: 0.0 },
      { pos: [-2.3, 6.7, -5.2], angleX: 0.42, angleZ: 0.08, len: 12.5, rad: 1.75, role: 'secondary', phase: 1.1 },
      { pos: [0.0, 6.7, -5.2], angleX: 0.32, angleZ: 0.0, len: 12.0, rad: 1.9, role: 'accent', phase: 2.2 },
      { pos: [2.3, 6.7, -5.2], angleX: 0.42, angleZ: -0.08, len: 12.5, rad: 1.75, role: 'secondary', phase: 3.1 },
      { pos: [4.6, 6.7, -5.2], angleX: 0.36, angleZ: -0.25, len: 12.5, rad: 1.85, role: 'primary', phase: 4.2 },
      // Mid-stage truss angled down onto band
      { pos: [-3.6, 6.85, -1.7], angleX: 0.08, angleZ: 0.16, len: 9.8, rad: 1.55, role: 'secondary', phase: 0.7 },
      { pos: [-1.2, 6.85, -1.7], angleX: 0.05, angleZ: -0.05, len: 9.8, rad: 1.55, role: 'primary', phase: 2.4 },
      { pos: [1.4, 6.85, -1.7], angleX: 0.05, angleZ: 0.06, len: 9.8, rad: 1.55, role: 'primary', phase: 3.8 },
      { pos: [3.8, 6.85, -1.7], angleX: 0.08, angleZ: -0.18, len: 9.8, rad: 1.55, role: 'secondary', phase: 5.1 },
      // Side vertical box-truss moving heads (exact Carioca Club layout!)
      { pos: [-6.1, 6.8, 0.2], angleX: 0.18, angleZ: -0.45, len: 11.2, rad: 1.4, role: 'primary', phase: 1.6 },
      { pos: [6.1, 6.8, 0.2], angleX: 0.18, angleZ: 0.45, len: 11.2, rad: 1.4, role: 'primary', phase: 4.7 },
    ];

    for (const spec of beamSpecs) {
      const pivot = new THREE.Group();
      pivot.position.set(...spec.pos);

      // Moving-head fixture housing
      const housing = new THREE.Mesh(
        new THREE.CylinderGeometry(0.14, 0.18, 0.35, 10),
        new THREE.MeshStandardMaterial({ color: '#11131a', metalness: 0.7, roughness: 0.3 }),
      );
      pivot.add(housing);

      // Volumetric beam cone (origin at fixture, extending down -Y)
      const coneGeo = new THREE.CylinderGeometry(0.14, spec.rad, spec.len, 22, 1, true);
      coneGeo.translate(0, -spec.len / 2, 0);

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#22d3ee') },
          uIntensity: { value: 1.0 },
          uTime: { value: 0 },
          uPhase: { value: spec.phase },
        },
        vertexShader: BEAM_VERTEX_SHADER,
        fragmentShader: BEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });

      const cone = new THREE.Mesh(coneGeo, mat);
      pivot.add(cone);

      // Lens flare sprite right at the lamp
      const flare = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#ffffff',
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      flare.scale.set(1.1, 1.1, 1);
      flare.position.set(0, -0.15, 0);
      pivot.add(flare);

      pivot.rotation.set(spec.angleX, 0, spec.angleZ);
      this.scene.add(pivot);

      this.beams.push({
        pivot,
        cone,
        material: mat,
        baseAngleX: spec.angleX,
        baseAngleZ: spec.angleZ,
        phase: spec.phase,
        role: spec.role,
      });
    }

    // Overhead white square LED Blinders (clearly visible in Wb_fhffgKeI.jpg!)
    for (let i = -3; i <= 3; i++) {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: '#fff7ed',
          transparent: true,
          opacity: 0.65,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.position.set(i * 1.55, 6.95, -1.4);
      sprite.scale.set(1.65, 1.65, 1);
      this.scene.add(sprite);
      this.blinderSprites.push(sprite);
    }

    // Vertical Cyan/Blue LED Pixel Bars flanking the drum riser (visible in m9VfOFn8pok.jpg!)
    for (const bx of [-2.45, 2.45]) {
      const barMat = new THREE.MeshBasicMaterial({ color: '#22d3ee' });
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.9, 0.11), barMat);
      bar.position.set(bx, 3.25, -4.35);
      this.scene.add(bar);
      this.ledBarMaterials.push(barMat);
    }
  }

  private buildInstancedCrowd(): void {
    const count = 420;
    const bodyGeo = new THREE.CapsuleGeometry(0.21, 0.55, 4, 6);
    const headGeo = new THREE.SphereGeometry(0.155, 8, 8);
    const armGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.56, 6);

    const crowdMat = new THREE.MeshStandardMaterial({
      color: '#07070b',
      roughness: 0.9,
      metalness: 0.05,
    });

    this.crowdBodyMesh = new THREE.InstancedMesh(bodyGeo, crowdMat, count);
    this.crowdHeadMesh = new THREE.InstancedMesh(headGeo, crowdMat, count);
    this.crowdArmMesh = new THREE.InstancedMesh(armGeo, crowdMat, count);

    let seed = 42011;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < count; i++) {
      // Spread across the Carioca Club floor from barrier (z=2.6) to back (z=16.5)
      const row = Math.pow(rand(), 0.85);
      const z = 2.55 + row * 13.8;
      const x = (rand() - 0.5) * 14.4;
      const distCenter = Math.hypot(x, z - 8.2);
      const inPit = distCenter < 3.6 && distCenter > 0.7;

      this.crowdAgents.push({
        baseX: x,
        baseZ: z,
        height: 1.56 + rand() * 0.28,
        phase: rand() * Math.PI * 2,
        armUp: rand(),
        inPit,
        pitAngle: Math.atan2(z - 8.2, x),
        pitRadius: Math.max(1.2, distCenter),
      });
    }

    this.scene.add(this.crowdBodyMesh);
    this.scene.add(this.crowdHeadMesh);
    this.scene.add(this.crowdArmMesh);

    // Glowing 2011 digital camera / flip-phone screens in the crowd (just like AAehlPfZ-Qg.jpg!)
    const phoneGeo = new THREE.PlaneGeometry(0.18, 0.12);
    const phoneMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      side: THREE.DoubleSide,
    });
    this.phoneScreenMesh = new THREE.InstancedMesh(phoneGeo, phoneMat, this.phoneCount);
    for (let i = 0; i < this.phoneCount; i++) {
      const col = new THREE.Color().setHSL(0.55 + rand() * 0.08, 0.85, 0.78);
      this.phoneScreenMesh.setColorAt(i, col);
      this.phoneSeeds.push({
        x: (rand() - 0.5) * 11.8,
        z: 2.9 + rand() * 10.5,
        y: 1.95 + rand() * 0.35,
        phase: rand() * Math.PI * 2,
        color: col,
      });
    }
    this.scene.add(this.phoneScreenMesh);

    // 3 Crowdsurfers riding over the pit during high-energy moments!
    for (let s = 0; s < 3; s++) {
      const surfer = new THREE.Group();
      const sBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.85, 4, 6), crowdMat);
      sBody.rotation.x = Math.PI / 2;
      surfer.add(sBody);
      const sHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), crowdMat);
      sHead.position.set(0, 0.08, -0.58);
      surfer.add(sHead);
      surfer.visible = false;
      this.scene.add(surfer);
      this.surfers.push({ mesh: surfer, phase: s * 2.3, laneX: (s - 1) * 2.4 });
    }
  }

  private buildHazeParticles(): void {
    const count = 220;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = 1.2 + Math.random() * 6.5;
      positions[i * 3 + 2] = -6 + Math.random() * 19;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.14,
      map: createGlowTexture(),
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: '#cbd5e1',
    });
    this.hazeParticles = new THREE.Points(geo, mat);
    this.scene.add(this.hazeParticles);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const speedFactor = this.state.isPlaying ? 1.0 : 0.18;
    this.elapsed += dt * speedFactor;

    const { cue, bpm, crowdAnimated } = this.state;
    const beatHz = bpm / 60;
    const beatPhase = this.elapsed * beatHz * Math.PI * 2;
    const beatKick = Math.pow(Math.max(0, Math.sin(beatPhase)), 4);
    const halfBeat = Math.sin(beatPhase * 0.5);

    // Smoothly interpolate lighting palette & fog
    this.curPrimary.lerp(this.targetPrimary, dt * 3.5);
    this.curSecondary.lerp(this.targetSecondary, dt * 3.5);
    this.curAccent.lerp(this.targetAccent, dt * 3.5);

    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = THREE.MathUtils.lerp(this.scene.fog.density, cue.fogDensity, dt * 2.2);
    }

    // Strobe logic
    this.strobePulse = Math.max(0, this.strobePulse - dt * 3.2);
    const autoStrobe =
      this.state.isPlaying && cue.strobe > 0.25
        ? Math.sin(this.elapsed * 34) > 1.0 - cue.strobe * 0.65
          ? cue.strobe
          : 0
        : 0;
    const strobeVal = Math.max(autoStrobe, this.strobePulse);
    this.strobeLight.intensity = strobeVal * 58;

    // Stage point lights
    const baseI = cue.intensity * (0.85 + beatKick * 0.42);
    this.stageSpotLeft.color.copy(this.curPrimary);
    this.stageSpotLeft.intensity = 22 * baseI;
    this.stageSpotRight.color.copy(this.curSecondary);
    this.stageSpotRight.intensity = 22 * baseI;
    this.stageCenterLight.color.copy(this.curAccent);
    this.stageCenterLight.intensity = (cue.blinders ? 28 : 14) * baseI + strobeVal * 26;
    this.backWashLight.color.copy(this.curPrimary).lerp(this.curSecondary, 0.45);
    this.backWashLight.intensity = 18 * baseI;

    // Volumetric spotlight beams sweeping in time with BPM
    for (const b of this.beams) {
      const col =
        b.role === 'primary' ? this.curPrimary : b.role === 'secondary' ? this.curSecondary : this.curAccent;
      b.material.uniforms.uColor.value.copy(col);
      b.material.uniforms.uTime.value = this.elapsed;
      const pulse = 0.72 + beatKick * 0.4 + strobeVal * 0.55;
      b.material.uniforms.uIntensity.value = cue.intensity * pulse;

      const sweepAmt = 0.16 + cue.mosh * 0.22;
      b.pivot.rotation.z = b.baseAngleZ + Math.sin(this.elapsed * (0.8 + cue.mosh * 0.7) + b.phase) * sweepAmt;
      b.pivot.rotation.x = b.baseAngleX + Math.cos(this.elapsed * 0.65 + b.phase * 1.3) * 0.12;
    }

    // Overhead white LED blinders
    for (let i = 0; i < this.blinderSprites.length; i++) {
      const sp = this.blinderSprites[i];
      const mat = sp.material as THREE.SpriteMaterial;
      const on = cue.blinders ? 0.62 + beatKick * 0.35 : 0.14;
      mat.opacity = Math.min(1, on + strobeVal * 0.5);
      const scale = cue.blinders ? 1.55 + beatKick * 0.45 : 0.85;
      sp.scale.set(scale, scale, 1);
    }

    // Vertical LED bars
    for (let i = 0; i < this.ledBarMaterials.length; i++) {
      const m = this.ledBarMaterials[i];
      m.color.copy(i % 2 === 0 ? this.curPrimary : this.curSecondary).multiplyScalar(0.85 + beatKick * 0.4);
    }

    // Animate Band Members!
    for (const member of this.bandMembers) {
      const energy = this.state.isPlaying ? 0.35 + cue.mosh * 0.85 : 0.08;
      if (member.role === 'vocal') {
        // Jeremy pacing across the front & jumping on the monitor wedge
        member.group.position.x = member.basePos.x + Math.sin(this.elapsed * 0.65) * 1.15;
        member.group.position.y = member.basePos.y + Math.max(0, beatKick) * 0.26 * energy;
        member.torso.rotation.x = 0.18 + Math.sin(beatPhase) * 0.16 * energy;
        member.leftArm.rotation.z = 1.9 + Math.sin(beatPhase * 0.5) * 0.55 * energy;
        member.rightArm.rotation.x = -0.95 + Math.sin(beatPhase) * 0.18;
      } else if (member.role === 'lead' || member.role === 'rhythm' || member.role === 'bass') {
        const offset = member.role === 'lead' ? 0 : member.role === 'rhythm' ? 1.4 : 2.6;
        const headbang = Math.sin(beatPhase + offset) * 0.32 * energy;
        member.torso.rotation.x = 0.15 + Math.max(0, headbang);
        member.head.rotation.x = headbang * 1.4;
        member.group.position.y = member.basePos.y + Math.max(0, Math.sin(beatPhase * 0.5 + offset)) * 0.2 * energy;
        member.rightArm.rotation.x = -0.5 + Math.sin(beatPhase * 2 + offset) * 0.25 * energy;
      } else if (member.role === 'drums') {
        member.leftArm.rotation.x = -0.75 + Math.sin(beatPhase * 2) * 0.45 * energy;
        member.rightArm.rotation.x = -0.75 + Math.cos(beatPhase * 2) * 0.45 * energy;
        member.head.rotation.x = Math.sin(beatPhase) * 0.2 * energy;
      }
    }

    // Cymbal shimmer on heavy hits
    for (let i = 0; i < this.cymbals.length; i++) {
      this.cymbals[i].rotation.z = Math.sin(this.elapsed * 18 + i) * 0.08 * beatKick;
    }

    // Animate Instanced Crowd (Jump, Circle Pit, Arms Up, 2011 Digital Cameras!)
    const moshAmt = crowdAnimated && this.state.isPlaying ? cue.mosh : 0.05;
    const isAcoustic = cue.mosh < 0.28;

    for (let i = 0; i < this.crowdAgents.length; i++) {
      const a = this.crowdAgents[i];
      let x = a.baseX;
      let z = a.baseZ;

      // Circle pit vortex in the center during high-mosh breakdowns!
      if (crowdAnimated && a.inPit && moshAmt > 0.68) {
        const swirlSpeed = (moshAmt - 0.55) * 1.65;
        const ang = a.pitAngle + this.elapsed * swirlSpeed;
        const rad = a.pitRadius + Math.sin(this.elapsed * 2 + a.phase) * 0.32;
        x = Math.cos(ang) * rad;
        z = 8.2 + Math.sin(ang) * rad;
      }

      const jump =
        crowdAnimated && !isAcoustic
          ? Math.max(0, Math.sin(beatPhase * 0.5 + a.phase)) * (0.12 + moshAmt * 0.34)
          : 0;
      const sway = isAcoustic ? Math.sin(this.elapsed * 1.8 + a.phase) * 0.14 : 0;

      // Body
      this.dummy.position.set(x + sway, a.height * 0.46 + jump, z);
      this.dummy.rotation.set(0, 0, sway * 0.5);
      this.dummy.scale.set(1, a.height / 1.72, 1);
      this.dummy.updateMatrix();
      this.crowdBodyMesh.setMatrixAt(i, this.dummy.matrix);

      // Head
      this.dummy.position.set(x + sway * 1.15, a.height * 0.88 + jump, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.crowdHeadMesh.setMatrixAt(i, this.dummy.matrix);

      // Raised arms (rock horns / clapping / swaying)
      const raiseProb = isAcoustic ? 0.55 : 0.35 + moshAmt * 0.5;
      if (a.armUp < raiseProb) {
        this.dummy.position.set(x + 0.18 + sway * 1.4, a.height * 1.05 + jump + halfBeat * 0.08 * moshAmt, z);
        this.dummy.rotation.set(0, 0, -0.22 + sway * 1.2);
        this.dummy.scale.set(1, 1, 1);
      } else {
        this.dummy.scale.set(0, 0, 0);
      }
      this.dummy.updateMatrix();
      this.crowdArmMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.crowdBodyMesh.instanceMatrix.needsUpdate = true;
    this.crowdHeadMesh.instanceMatrix.needsUpdate = true;
    this.crowdArmMesh.instanceMatrix.needsUpdate = true;

    // 2011 Phone / Digital Camera screens (turns warm golden lighter-style on acoustic!)
    const warmCol = new THREE.Color('#fde68a');
    for (let i = 0; i < this.phoneCount; i++) {
      const p = this.phoneSeeds[i];
      const swayX = Math.sin(this.elapsed * 1.7 + p.phase) * (isAcoustic ? 0.25 : 0.08);
      const bobY = Math.sin(beatPhase * 0.5 + p.phase) * (isAcoustic ? 0.05 : 0.12 * moshAmt);
      this.dummy.position.set(p.x + swayX, p.y + bobY, p.z);
      this.dummy.rotation.set(0, 0, swayX * 0.4);
      const sc = isAcoustic ? 1.25 : 0.92;
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      this.phoneScreenMesh.setMatrixAt(i, this.dummy.matrix);
      this.phoneScreenMesh.setColorAt(i, isAcoustic ? warmCol : p.color);
    }
    this.phoneScreenMesh.instanceMatrix.needsUpdate = true;
    if (this.phoneScreenMesh.instanceColor) this.phoneScreenMesh.instanceColor.needsUpdate = true;

    // Crowdsurfers moving toward the front rail during high-mosh sections
    for (const s of this.surfers) {
      if (crowdAnimated && moshAmt > 0.72) {
        s.mesh.visible = true;
        const cycle = (this.elapsed * 0.14 + s.phase) % 1;
        s.mesh.position.set(
          s.laneX + Math.sin(this.elapsed * 2 + s.phase) * 0.5,
          2.08 + Math.sin(this.elapsed * 6 + s.phase) * 0.12,
          10.8 - cycle * 8.2,
        );
        s.mesh.rotation.z = Math.sin(this.elapsed * 4 + s.phase) * 0.2;
      } else {
        s.mesh.visible = false;
      }
    }

    // Subtle rising stage haze drift
    this.hazeParticles.rotation.y = this.elapsed * 0.02;

    // Camera transition / Orbit / Subtle pit energy shake
    const targetCamPos = new THREE.Vector3();
    const targetLookAt = new THREE.Vector3();

    if (this.state.cameraPreset === 'orbit') {
      targetLookAt.set(0, 2.5, -2.0);
      targetCamPos.set(
        targetLookAt.x + this.orbitRadius * Math.sin(this.orbitPhi) * Math.sin(this.orbitTheta),
        Math.max(1.2, targetLookAt.y + this.orbitRadius * Math.cos(this.orbitPhi)),
        targetLookAt.z + this.orbitRadius * Math.sin(this.orbitPhi) * Math.cos(this.orbitTheta),
      );
    } else {
      const preset = CAMERA_PRESETS.find((p) => p.id === this.state.cameraPreset) ?? CAMERA_PRESETS[0];
      targetCamPos.set(...preset.position);
      targetLookAt.set(...preset.target);

      // Gentle handheld concert camera breathing + pit shake during breakdowns
      const shakeAmt = this.state.isPlaying
        ? (this.state.cameraPreset === 'pit' ? 0.11 : 0.04) * (0.3 + moshAmt * 0.9)
        : 0.01;
      targetCamPos.x += Math.sin(this.elapsed * 1.9) * shakeAmt;
      targetCamPos.y += Math.cos(this.elapsed * 2.7) * shakeAmt * 0.8 + beatKick * 0.04 * moshAmt;
    }

    this.camPos.lerp(targetCamPos, Math.min(1, dt * 4.5));
    this.camTarget.lerp(targetLookAt, Math.min(1, dt * 4.5));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.renderer.render(this.scene, this.camera);
  };

  public dispose(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
