import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  EnvelopeConfig,
  EnvelopePhase,
  getPaperTonePreset,
} from '../types/envelope';
import {
  buildWaxSealAssembly,
  createBottomFlapGeometry,
  createConformedBackShadowGeometry,
  createEnvelopeEdgeFrameGeometry,
  createFlexibleTopFlap,
  createFrontPillowedGeometry,
  createInvitationCardGeometry,
  createPostageStampGeometries,
  createSideWingGeometry,
  createTopPocketLipGeometries,
  ENVELOPE_H,
  ENVELOPE_W,
  FlexibleFlapMeshData,
  WaxSealAssembly,
} from './envelopeGeometry';
import {
  BackdropTextures,
  createBackdropTextures,
  createBottomFlapOnWingsShadowTexture,
  createCardDropShadowTexture,
  createContactShadowTexture,
  createFrontAddressingTextures,
  createInvitationCardTexture,
  createLinerTexture,
  createOpenFlapTableShadowTexture,
  createPostageStampTextures,
  createSealShadowTexture,
  createStampShadowTexture,
  createTopFlapClosedShadowTexture,
  createWaxSealMaps,
  FrontAddressingTextures,
  generatePaperPbrBundle,
  PaperPbrBundle,
  PostageStampTextures,
  WaxSealMaps,
} from './paperTextureEngine';
import {
  BACK_REST_POSE,
  ENTRANCE_DROP_DURATION,
  evaluateCardEmergence,
  evaluateEntranceDrop,
  evaluateFlapOpening,
  evaluateFlipPose,
  evaluateFloatingIdle,
  evaluateHandoff,
  evaluateOpenFlapShadow,
  evaluateSealBreak,
  FRONT_REST_POSE,
  getNextPhase,
  getPhaseDuration,
  isAnimatingPhase,
} from './timeline';

export interface BackdropSurfaceStyle {
  baseColorHex: string;
  cssTileUrl: string;
  isCoverImage: boolean;
}

export interface EnvelopeSceneCallbacks {
  onPhaseChange: (phase: EnvelopePhase) => void;
  onCssPaperGrainReady?: (dataUrl: string) => void;
  onBackdropReady?: (backdrop: BackdropSurfaceStyle) => void;
  onWebGLFallback?: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _mouseNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();
const _baseColor = new THREE.Color();

const SHARD_HOMES: Array<[number, number]> = [
  [-0.08, 0.11],
  [0.10, 0.08],
  [-0.06, -0.10],
  [0.09, -0.09],
  [0.0, 0.02],
];

export class Envelope3DScene {
  private container: HTMLElement;
  private config: EnvelopeConfig;
  private callbacks: EnvelopeSceneCallbacks;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private maxAnisotropy = 4;

  // Scene hierarchy
  private tableMesh!: THREE.Mesh;
  private tableMat!: THREE.MeshBasicMaterial;
  private contactShadowMesh!: THREE.Mesh;
  private contactShadowMat!: THREE.MeshBasicMaterial;
  private contactShadowTex!: THREE.CanvasTexture;
  private openFlapShadowMesh!: THREE.Mesh;
  private openFlapShadowMat!: THREE.MeshBasicMaterial;
  private openFlapShadowTex!: THREE.CanvasTexture;

  private envelopePivot!: THREE.Group;
  private envelopeGroup!: THREE.Group;
  private frontHitProxy!: THREE.Mesh;
  private backHitProxy!: THREE.Mesh;

  // Envelope parts & materials
  private frontFaceMat!: THREE.MeshStandardMaterial;
  private stampFaceMat!: THREE.MeshStandardMaterial;
  private stampEdgeMat!: THREE.MeshStandardMaterial;
  private stampShadowMat!: THREE.MeshBasicMaterial;
  private stampShadowTex!: THREE.CanvasTexture;
  private stampMesh!: THREE.Mesh;
  private stampShadowMesh!: THREE.Mesh;
  private paperMat!: THREE.MeshStandardMaterial;
  private wingPaperMat!: THREE.MeshStandardMaterial;
  private bottomFlapMat!: THREE.MeshStandardMaterial;
  private paperEdgeMat!: THREE.MeshStandardMaterial;
  private innerCavityMat!: THREE.MeshStandardMaterial;
  private pocketShadowMat!: THREE.MeshStandardMaterial;
  private linerMat!: THREE.MeshStandardMaterial;
  private cardBodyMat!: THREE.MeshStandardMaterial;
  private cardFaceMat!: THREE.MeshStandardMaterial;
  private backFoldShadowMat!: THREE.MeshBasicMaterial;
  private topFlapShadowMat!: THREE.MeshBasicMaterial;
  private cardDropShadowMat!: THREE.MeshBasicMaterial;
  private backFoldShadowTex!: THREE.CanvasTexture;
  private topFlapShadowTex!: THREE.CanvasTexture;
  private cardDropShadowTex!: THREE.CanvasTexture;
  private topFlapShadowMesh!: THREE.Mesh;
  private cardDropShadowMesh!: THREE.Mesh;

  private waxOuterMat!: THREE.MeshPhysicalMaterial;
  private waxInnerMat!: THREE.MeshStandardMaterial;
  private waxShardMat!: THREE.MeshStandardMaterial;
  private waxCrackMat!: THREE.MeshBasicMaterial;
  private waxResidueMat!: THREE.MeshBasicMaterial;
  private sealShadowTex!: THREE.CanvasTexture;

  private topFlapPivot!: THREE.Group;
  private flexibleFlap!: FlexibleFlapMeshData;
  private cardGroup!: THREE.Group;
  private waxSeal!: WaxSealAssembly;
  private disposableGeometries: THREE.BufferGeometry[] = [];

  // Active texture bundles (tracked for strict disposal)
  private paperPbr: PaperPbrBundle | null = null;
  private frontTextures: FrontAddressingTextures | null = null;
  private stampTextures: PostageStampTextures | null = null;
  private stampVersion = 0;
  private linerTex: THREE.CanvasTexture | null = null;
  private cardTex: THREE.CanvasTexture | null = null;
  private waxMaps: WaxSealMaps | null = null;
  private backdropTextures: BackdropTextures | null = null;

  // State machine & animation loop
  private phase: EnvelopePhase = 'front-idle';
  private phaseElapsed = 0;
  private entranceElapsed = 0;
  private idleClock = 0;
  private reducedMotion = false;
  private autoTimer: number | null = null;

  // Tactile pointer & hover damping
  private targetPointerX = 0;
  private targetPointerY = 0;
  private dampedPointerX = 0;
  private dampedPointerY = 0;
  private isHoveringFront = false;
  private isHoveringSeal = false;
  private dampedHoverLift = 0;
  private dampedSealHover = 0;
  private lastRaycastTime = 0;

  // Loop & software WebGL pacing
  private disposed = false;
  private frameId = 0;
  private renderBusy = false;
  private renderDirty = false;
  private lastFrameTime = 0;
  private resizeObserver: ResizeObserver | null = null;
  private configVersion = 0;

  // Bound event listeners
  private onPointerMoveBound: (e: PointerEvent) => void;
  private onPointerLeaveBound: () => void;
  private onClickBound: (e: MouseEvent) => void;
  private onContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    initialConfig: EnvelopeConfig,
    callbacks: EnvelopeSceneCallbacks
  ) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    this.onPointerMoveBound = this.handlePointerMove.bind(this);
    this.onPointerLeaveBound = this.handlePointerLeave.bind(this);
    this.onClickBound = this.handleClick.bind(this);
    this.onContextLostBound = (e: Event) => {
      e.preventDefault();
      this.callbacks.onWebGLFallback?.();
    };

    try {
      this.initRendererAndScene();
      this.initLighting();
      this.initTableAndShadow();
      this.initEnvelopeAssembly();
      this.bindEvents();
      this.updateCameraFraming();
      void this.rebuildAllTextures(true);

      // Start the aerodynamic paper drop-in immediately
      this.entranceElapsed = this.reducedMotion ? ENTRANCE_DROP_DURATION : 0;
      this.lastFrameTime = performance.now();
      this.requestRender();

      if (typeof document !== 'undefined' && document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (!this.disposed) {
            this.rebuildTypographyTextures();
            void this.rebuildStampTextures();
            this.requestRender();
          }
        });
      }

      if (this.config.triggerMode === 'auto') {
        this.scheduleAutoTrigger();
      }
    } catch {
      this.callbacks.onWebGLFallback?.();
    }
  }

  private initRendererAndScene() {
    // Solid opaque WebGL canvas eliminates hardware-GPU compositor black flashes during handoff;
    // paired with a toneMapped:false backdrop plane whose exact sRGB color matches the HTML page!
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    // Use one single unified soft studio shadow plane (no conflicting hardware shadow-map slit)
    this.renderer.shadowMap.enabled = false;
    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    const canvas = this.renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'manipulation';
    canvas.setAttribute('aria-hidden', 'true');
    this.container.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#EDE9E1');
    this.scene.fog = null;

    // Procedural Studio RoomEnvironment via PMREM (subtle fill so key/rim sculpt real 3D volume)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.36;
    roomEnv.dispose();
    pmrem.dispose();

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(34, Math.max(0.4, w / Math.max(1, h)), 0.1, 40);
    this.camera.position.set(0, -0.04, 7.25);
    this.camera.lookAt(0, -0.04, 0);
    this.renderer.setSize(w, h, false);
  }

  private initLighting() {
    // 1. Sculptural Grazing Studio Key Light (~55deg off-axis) rolls smoothly across curved cotton
    //    pillowing, arched back flaps, 1-2mm beveled paper edges, and the lens-profile folded spine!
    const keyLight = new THREE.DirectionalLight(0xfff5e6, 2.65);
    keyLight.position.set(-5.2, 3.8, 3.4);
    keyLight.castShadow = false;
    this.scene.add(keyLight);

    // 2. Controlled studio Hemisphere fill so directional shading reveals organic paper fold volume
    const hemiLight = new THREE.HemisphereLight(0xfaf8f4, 0xd0c2ae, 0.5);
    hemiLight.position.set(0, 6, 4);
    this.scene.add(hemiLight);

    // 3. Subtle warm studio bounce from lower-right
    const fillLight = new THREE.DirectionalLight(0xffefe0, 0.3);
    fillLight.position.set(4.2, -2.0, 2.2);
    this.scene.add(fillLight);

    // 4. Dedicated warm-white Rim / Edge Light catching the puffed folded cotton spine,
    //    curved beveled flap lips, and protruding 3D crimson wax seal silhouette during the 180deg flip!
    const rimLight = new THREE.DirectionalLight(0xfffaf0, 1.52);
    rimLight.position.set(3.8, 2.5, -2.9);
    this.scene.add(rimLight);
  }

  private initTableAndShadow() {
    // Unlit toneMapped:false backdrop plane guarantees exact pixel-for-pixel sRGB match with HTML
    // during handoff (ZERO color shift/darkening and ZERO WebGL alpha-compositor black flash!)
    const tableGeo = new THREE.PlaneGeometry(24, 18, 1, 1);
    this.disposableGeometries.push(tableGeo);
    this.tableMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    });
    this.tableMesh = new THREE.Mesh(tableGeo, this.tableMat);
    this.tableMesh.position.set(0, 0, -0.14);
    this.tableMesh.receiveShadow = false;
    this.tableMesh.visible = true;
    this.scene.add(this.tableMesh);

    // Core shadow in texture is 56.25% W x 52.08% H -> 1.78W x 1.92H matches envelope 1:1!
    this.contactShadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(ENVELOPE_W * 1.78, ENVELOPE_H * 1.92);
    this.disposableGeometries.push(shadowGeo);
    this.contactShadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
      toneMapped: false,
    });
    this.contactShadowMesh = new THREE.Mesh(shadowGeo, this.contactShadowMat);
    this.contactShadowMesh.position.set(0.17, -0.2, -0.128);
    this.scene.add(this.contactShadowMesh);

    // Matching soft triangular studio shadow for the opened top flap (child of contactShadowMesh
    // so it inherits exact directional offset, tilt, spread, and downward glide with zero drift!)
    this.openFlapShadowTex = createOpenFlapTableShadowTexture();
    const flapShadowW = ENVELOPE_W * 1.78;
    const flapShadowH = 300 / (200 / ENVELOPE_H); // Exact 1:1 vertical pixel parity with contactShadow
    const openFlapShadowGeo = new THREE.PlaneGeometry(flapShadowW, flapShadowH);
    // Align canvas hinge baseline (y = 240 of 300px) onto local y = 0 so scale.y unfolds cleanly upward
    openFlapShadowGeo.translate(0, (240 - 150) / (200 / ENVELOPE_H), 0);
    this.disposableGeometries.push(openFlapShadowGeo);
    this.openFlapShadowMat = new THREE.MeshBasicMaterial({
      map: this.openFlapShadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    this.openFlapShadowMesh = new THREE.Mesh(openFlapShadowGeo, this.openFlapShadowMat);
    this.openFlapShadowMesh.position.set(-0.012, ENVELOPE_H * 0.5 - 0.01, -0.0005);
    this.openFlapShadowMesh.visible = false;
    this.contactShadowMesh.add(this.openFlapShadowMesh);
  }

  private initEnvelopeAssembly() {
    this.envelopePivot = new THREE.Group();
    this.envelopeGroup = new THREE.Group();
    this.envelopePivot.add(this.envelopeGroup);
    this.scene.add(this.envelopePivot);

    const paper = getPaperTonePreset(this.config.paperTone);
    const nScale = this.computeNormalStrength();

    // Shared PBR Materials
    this.frontFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 1.0,
      normalScale: new THREE.Vector2(nScale, nScale),
      envMapIntensity: 0.95,
    });

    this.paperMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.0,
      normalScale: new THREE.Vector2(nScale, nScale),
      aoMapIntensity: 0.72,
      envMapIntensity: 0.42,
    });

    // Subtle micro-tonal layering between recessed side wings, curved bottom flap, and arched top flap
    this.wingPaperMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#F1EDE5'),
      roughness: 1.0,
      metalness: 0.0,
      normalScale: new THREE.Vector2(nScale, nScale),
      aoMapIntensity: 0.82,
      envMapIntensity: 0.36,
    });

    this.bottomFlapMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#F7F4EE'),
      roughness: 1.0,
      metalness: 0.0,
      normalScale: new THREE.Vector2(nScale, nScale),
      aoMapIntensity: 0.78,
      envMapIntensity: 0.4,
    });

    // Richer folded cotton paper edge tone so 3D perimeter thickness separates cleanly during 3D turns
    this.paperEdgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paper.edgeHex).multiplyScalar(paper.isDark ? 0.9 : 0.84),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.3,
    });

    this.innerCavityMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paper.edgeHex).multiplyScalar(paper.isDark ? 0.82 : 0.94),
      roughness: 0.96,
      metalness: 0.0,
    });

    this.pocketShadowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(paper.edgeHex).multiplyScalar(paper.isDark ? 0.58 : 0.84),
      roughness: 0.98,
      metalness: 0.0,
    });

    this.linerMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.52,
    });

    this.cardBodyMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#E5DFD2'),
      roughness: 0.88,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });

    this.cardFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.86,
      metalness: 0.0,
      normalScale: new THREE.Vector2(nScale * 0.45, nScale * 0.45),
      transparent: true,
      opacity: 1,
    });

    // 1. Sculpted Pillowed Front Face (+Z facing viewer at rotY = 0, arching from +0.043 to +0.085!)
    const frontGeo = createFrontPillowedGeometry();
    this.disposableGeometries.push(frontGeo);
    const frontMesh = new THREE.Mesh(frontGeo, this.frontFaceMat);
    frontMesh.position.z = 0.043;
    this.envelopeGroup.add(frontMesh);

    // 1b. Physical 3D Perforated Metallic Postage Stamp adhered directly onto the curved front pillow
    this.stampFaceMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 1.0,
      metalness: 1.0,
      normalScale: new THREE.Vector2(1.05, 1.05),
      envMapIntensity: 1.28,
    });
    this.stampEdgeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#DDD0B7'),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.35,
    });
    this.stampShadowTex = createStampShadowTexture();
    this.stampShadowMat = new THREE.MeshBasicMaterial({
      map: this.stampShadowTex,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
    });

    const { stampGeo, shadowGeo: stampShadowGeo } = createPostageStampGeometries();
    this.disposableGeometries.push(stampGeo, stampShadowGeo);

    this.stampShadowMesh = new THREE.Mesh(stampShadowGeo, this.stampShadowMat);
    this.stampShadowMesh.position.z = 0.043;
    this.stampShadowMesh.visible = this.config.showStamp;

    this.stampMesh = new THREE.Mesh(stampGeo, [this.stampFaceMat, this.stampEdgeMat]);
    this.stampMesh.position.z = 0.043;
    this.stampMesh.visible = this.config.showStamp;

    this.envelopeGroup.add(this.stampShadowMesh, this.stampMesh);

    // 2. Thick Beveled Cotton Perimeter Spine (spans [-0.0485..+0.0485], unmistakable in 3D profile!)
    const frameGeo = createEnvelopeEdgeFrameGeometry();
    const { frontLipGeo, pocketShadowGeo } = createTopPocketLipGeometries();
    this.disposableGeometries.push(frameGeo, frontLipGeo, pocketShadowGeo);
    const frameMesh = new THREE.Mesh(frameGeo, [this.paperMat, this.paperEdgeMat]);
    const frontLipMesh = new THREE.Mesh(frontLipGeo, this.paperEdgeMat);
    const pocketShadowMesh = new THREE.Mesh(pocketShadowGeo, this.pocketShadowMat);
    this.envelopeGroup.add(frameMesh, frontLipMesh, pocketShadowMesh);

    // 3. Inner Pocket Back Wall & Bonded Interior Liner (facing -Z, strictly behind card!)
    const cavityGeo = new THREE.PlaneGeometry(ENVELOPE_W - 0.04, ENVELOPE_H - 0.04);
    this.disposableGeometries.push(cavityGeo);
    const cavityMesh = new THREE.Mesh(cavityGeo, this.innerCavityMat);
    cavityMesh.position.z = 0.036;
    cavityMesh.rotation.y = Math.PI;
    this.envelopeGroup.add(cavityMesh);

    const innerLinerGeo = new THREE.PlaneGeometry(ENVELOPE_W - 0.14, ENVELOPE_H - 0.14);
    this.disposableGeometries.push(innerLinerGeo);
    const innerLinerMesh = new THREE.Mesh(innerLinerGeo, this.linerMat);
    innerLinerMesh.position.z = 0.033;
    innerLinerMesh.rotation.y = Math.PI;
    this.envelopeGroup.add(innerLinerMesh);

    // 4. Thick 400gsm Invitation Card nested strictly INSIDE the pocket channel (z = +0.002):
    //    Card body spans [-0.010, +0.014], face at -0.0105 (strictly BEHIND wings [-0.025..-0.037]
    //    and bottomFlap [-0.054]) and strictly IN FRONT OF opened top flap (+0.032)!
    this.cardGroup = new THREE.Group();
    this.cardGroup.position.set(0, -0.03, 0.002);
    const { bodyGeo: cardBodyGeo, faceGeo: cardFaceGeo } = createInvitationCardGeometry();
    this.disposableGeometries.push(cardBodyGeo, cardFaceGeo);

    const cardBodyMesh = new THREE.Mesh(cardBodyGeo, this.cardBodyMat);
    const cardFaceMesh = new THREE.Mesh(cardFaceGeo, this.cardFaceMat);
    cardFaceMesh.position.z = -0.0125;
    cardFaceMesh.rotation.y = Math.PI;

    // Soft directional drop shadow strictly BEHIND the card (+0.0135 local -> +0.0155 envelope)
    // casting a studio shadow onto the opened botanical liner behind the emerging card!
    const cardShadowGeo = new THREE.PlaneGeometry(3.04, 2.08);
    this.disposableGeometries.push(cardShadowGeo);
    this.cardDropShadowTex = createCardDropShadowTexture();
    this.cardDropShadowMat = new THREE.MeshBasicMaterial({
      map: this.cardDropShadowTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.cardDropShadowMesh = new THREE.Mesh(cardShadowGeo, this.cardDropShadowMat);
    this.cardDropShadowMesh.position.set(-0.025, -0.035, 0.0135);
    this.cardDropShadowMesh.rotation.y = Math.PI;
    this.cardDropShadowMesh.visible = false;

    this.cardGroup.add(cardBodyMesh, cardFaceMesh, this.cardDropShadowMesh);
    this.envelopeGroup.add(this.cardGroup);

    // 5. Organically Curved Left & Right Side Wings on Back Side (-Z, opaque, strictly in front of card!)
    const leftWingGeo = createSideWingGeometry('left');
    const rightWingGeo = createSideWingGeometry('right');
    this.disposableGeometries.push(leftWingGeo, rightWingGeo);

    const leftWingMesh = new THREE.Mesh(leftWingGeo, [this.wingPaperMat, this.paperEdgeMat]);
    leftWingMesh.position.z = -0.024;

    const rightWingMesh = new THREE.Mesh(rightWingGeo, [this.wingPaperMat, this.paperEdgeMat]);
    rightWingMesh.position.z = -0.029;

    this.envelopeGroup.add(leftWingMesh, rightWingMesh);

    // 5b. Conformed 1-2mm paper shadow cast ONLY by the curved bottom flap onto the curved side wings
    //     Strictly spans [-0.0425..-0.0465]: in front of both wings (<= -0.041) and behind bottom flap (-0.048)!
    const wingsFoldShadowGeo = createConformedBackShadowGeometry(0.004);
    this.disposableGeometries.push(wingsFoldShadowGeo);

    this.backFoldShadowTex = createBottomFlapOnWingsShadowTexture();
    this.backFoldShadowMat = new THREE.MeshBasicMaterial({
      map: this.backFoldShadowTex,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const backFoldShadowMesh = new THREE.Mesh(wingsFoldShadowGeo, this.backFoldShadowMat);
    backFoldShadowMesh.position.z = -0.0425;
    backFoldShadowMesh.rotation.y = Math.PI;
    this.envelopeGroup.add(backFoldShadowMesh);

    // 6. Organically Curved Trapezoidal Bottom Flap billowing cleanly over the side wings (-0.048..-0.066)
    const bottomFlapGeo = createBottomFlapGeometry();
    this.disposableGeometries.push(bottomFlapGeo);
    const bottomFlapMesh = new THREE.Mesh(bottomFlapGeo, [this.bottomFlapMat, this.paperEdgeMat]);
    bottomFlapMesh.position.z = -0.048;
    this.envelopeGroup.add(bottomFlapMesh);

    // 6b. Conformed directional studio shadow cast by CLOSED organically arched top flap onto lower flaps
    //     Strictly spans [-0.0675..-0.072]: in front of bottom flap (<= -0.066) and behind top flap (<= -0.0753)!
    const topFlapShadowGeo = createConformedBackShadowGeometry(0.0045);
    this.disposableGeometries.push(topFlapShadowGeo);
    this.topFlapShadowTex = createTopFlapClosedShadowTexture();
    this.topFlapShadowMat = new THREE.MeshBasicMaterial({
      map: this.topFlapShadowTex,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
    });
    this.topFlapShadowMesh = new THREE.Mesh(topFlapShadowGeo, this.topFlapShadowMat);
    this.topFlapShadowMesh.position.z = -0.0675;
    this.topFlapShadowMesh.rotation.y = Math.PI;
    this.envelopeGroup.add(this.topFlapShadowMesh);

    // 7. Hinged Organically Arched Triangular Top Flap pivoted at top crease (y = +ENVELOPE_H / 2)
    //    Starts at z = -0.082 when closed, then unrolls smoothly to z = +0.036 (BEHIND the card!) when opened!
    this.topFlapPivot = new THREE.Group();
    this.topFlapPivot.position.set(0, ENVELOPE_H * 0.5, -0.082);
    this.flexibleFlap = createFlexibleTopFlap(this.paperMat, this.linerMat, this.paperMat);
    this.topFlapPivot.add(this.flexibleFlap.group);
    this.envelopeGroup.add(this.topFlapPivot);

    // 8. Plump Sculpted 3D Fracturable Wax Seal seated cleanly proud of the closed top flap tip
    const waxColor = new THREE.Color(this.config.waxColor);
    this.waxOuterMat = new THREE.MeshPhysicalMaterial({
      color: waxColor,
      roughness: 0.32,
      metalness: 0.04,
      clearcoat: 0.48,
      clearcoatRoughness: 0.2,
      sheen: 0.34,
      sheenRoughness: 0.5,
      sheenColor: waxColor.clone().offsetHSL(0, 0.06, 0.16),
      normalScale: new THREE.Vector2(1.35, 1.35),
      aoMapIntensity: 0.72,
      transparent: true,
      opacity: 1,
      envMapIntensity: 1.15,
    });

    this.waxInnerMat = new THREE.MeshStandardMaterial({
      color: waxColor.clone().multiplyScalar(0.84),
      roughness: 0.72,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });

    this.waxShardMat = new THREE.MeshStandardMaterial({
      color: waxColor.clone().multiplyScalar(0.92),
      roughness: 0.52,
      metalness: 0.02,
      transparent: true,
      opacity: 1,
    });

    this.waxCrackMat = new THREE.MeshBasicMaterial({
      color: 0x1a080a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });

    this.sealShadowTex = createSealShadowTexture();
    this.waxResidueMat = new THREE.MeshBasicMaterial({
      map: this.sealShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });

    this.waxSeal = buildWaxSealAssembly(
      this.waxOuterMat,
      this.waxInnerMat,
      this.waxShardMat,
      this.waxCrackMat,
      this.waxResidueMat
    );
    // Seated snugly onto the gently dimpled tip of the organically arched closed top flap!
    this.waxSeal.root.position.set(0, ENVELOPE_H * 0.5 - 1.16, -0.090);
    this.waxSeal.root.rotation.y = Math.PI;
    this.waxSeal.root.visible = this.config.showWaxSeal;
    this.envelopeGroup.add(this.waxSeal.root);

    // 9. Dedicated invisible raycast hit proxies for crisp front/back interaction
    const hitGeo = new THREE.PlaneGeometry(ENVELOPE_W * 1.04, ENVELOPE_H * 1.04);
    this.disposableGeometries.push(hitGeo);
    const invisibleMat = new THREE.MeshBasicMaterial({ visible: false });

    this.frontHitProxy = new THREE.Mesh(hitGeo, invisibleMat);
    this.frontHitProxy.position.z = 0.095;
    this.frontHitProxy.name = 'envelope-front-hit';

    this.backHitProxy = new THREE.Mesh(hitGeo, invisibleMat);
    this.backHitProxy.position.z = -0.095;
    this.backHitProxy.rotation.y = Math.PI;
    this.backHitProxy.name = 'envelope-back-hit';

    this.envelopeGroup.add(this.frontHitProxy, this.backHitProxy);
  }

  private computeNormalStrength(): number {
    // Slider 0..100 mapped cleanly to tactile normal scale 0..1.45
    return (this.config.normalScale / 100) * 1.45;
  }

  private async rebuildAllTextures(includeBackdrop: boolean) {
    const version = ++this.configVersion;

    const [pbrBundle, backdropBundle] = await Promise.all([
      generatePaperPbrBundle(this.config, this.maxAnisotropy, this.isSoftwareGl),
      includeBackdrop
        ? createBackdropTextures(this.config, this.maxAnisotropy, this.isSoftwareGl)
        : Promise.resolve(null),
    ]);

    if (this.disposed || version !== this.configVersion) {
      pbrBundle.dispose();
      backdropBundle?.dispose();
      return;
    }

    // Swap paper PBR bundle cleanly across all cotton layers
    this.paperPbr?.dispose();
    this.paperPbr = pbrBundle;
    for (const mat of [this.paperMat, this.wingPaperMat, this.bottomFlapMat]) {
      mat.map = pbrBundle.map;
      mat.normalMap = pbrBundle.normalMap;
      mat.roughnessMap = pbrBundle.roughnessMap;
      mat.aoMap = pbrBundle.aoMap;
      mat.needsUpdate = true;
    }

    this.cardFaceMat.normalMap = pbrBundle.normalMap;
    this.cardFaceMat.needsUpdate = true;

    this.callbacks.onCssPaperGrainReady?.(pbrBundle.cssGrainDataUrl);

    const paper = getPaperTonePreset(this.config.paperTone);
    this.paperEdgeMat.color
      .set(paper.edgeHex)
      .multiplyScalar(paper.isDark ? 0.9 : 0.84);
    this.innerCavityMat.color
      .set(paper.edgeHex)
      .multiplyScalar(paper.isDark ? 0.82 : 0.94);
    this.pocketShadowMat.color
      .set(paper.edgeHex)
      .multiplyScalar(paper.isDark ? 0.58 : 0.84);

    if (backdropBundle) {
      this.backdropTextures?.dispose();
      this.backdropTextures = backdropBundle;
      this.tableMat.map = backdropBundle.map;
      this.tableMat.needsUpdate = true;
      this.scene.background = new THREE.Color(backdropBundle.baseColorHex);
      this.callbacks.onBackdropReady?.({
        baseColorHex: backdropBundle.baseColorHex,
        cssTileUrl: backdropBundle.cssTileUrl,
        isCoverImage: backdropBundle.isCoverImage,
      });
    }

    this.rebuildTypographyTextures();
    void this.rebuildStampTextures();
    this.rebuildLinerTexture();
    this.applyWaxColorAndRelief();

    if (!this.isSoftwareGl && version === 1) {
      this.renderer.compile(this.scene, this.camera);
    }
    this.requestRender();
  }

  private async rebuildStampTextures() {
    const version = ++this.stampVersion;
    const bundle = await createPostageStampTextures(
      this.config,
      this.maxAnisotropy,
      this.isSoftwareGl
    );
    if (this.disposed || version !== this.stampVersion) {
      bundle.dispose();
      return;
    }
    this.stampTextures?.dispose();
    this.stampTextures = bundle;
    this.stampFaceMat.map = bundle.map;
    this.stampFaceMat.normalMap = bundle.normalMap;
    this.stampFaceMat.roughnessMap = bundle.roughnessMap;
    this.stampFaceMat.metalnessMap = bundle.metalnessMap;
    this.stampFaceMat.needsUpdate = true;
    this.requestRender();
  }

  private rebuildTypographyTextures() {
    this.frontTextures?.dispose();
    this.frontTextures = createFrontAddressingTextures(
      this.config,
      this.maxAnisotropy,
      this.isSoftwareGl
    );
    this.frontFaceMat.map = this.frontTextures.map;
    this.frontFaceMat.normalMap = this.frontTextures.normalMap;
    this.frontFaceMat.roughnessMap = this.frontTextures.roughnessMap;
    this.frontFaceMat.metalnessMap = this.frontTextures.metalnessMap;
    this.frontFaceMat.needsUpdate = true;

    this.cardTex?.dispose();
    this.cardTex = createInvitationCardTexture(
      this.config,
      this.maxAnisotropy,
      this.isSoftwareGl
    );
    this.cardFaceMat.map = this.cardTex;
    this.cardFaceMat.needsUpdate = true;

    this.waxMaps?.dispose();
    this.waxMaps = createWaxSealMaps(
      this.config.waxInitials,
      this.maxAnisotropy,
      this.isSoftwareGl
    );
    this.waxOuterMat.normalMap = this.waxMaps.normalMap;
    this.waxOuterMat.roughnessMap = this.waxMaps.roughnessMap;
    this.waxOuterMat.aoMap = this.waxMaps.aoMap;
    this.waxOuterMat.needsUpdate = true;
  }

  private rebuildLinerTexture() {
    this.linerTex?.dispose();
    this.linerTex = createLinerTexture(
      this.config.linerStyle,
      this.config.paperTone,
      this.maxAnisotropy,
      this.isSoftwareGl
    );
    this.linerMat.map = this.linerTex;
    this.linerMat.roughness = this.config.linerStyle === 'champagne' ? 0.56 : 0.84;
    this.linerMat.metalness = this.config.linerStyle === 'champagne' ? 0.14 : 0.0;
    this.linerMat.needsUpdate = true;
  }

  private applyWaxColorAndRelief() {
    const waxColor = new THREE.Color(this.config.waxColor);
    this.waxOuterMat.color.copy(waxColor);
    this.waxOuterMat.sheenColor.copy(waxColor).offsetHSL(0, 0.06, 0.14);
    this.waxInnerMat.color.copy(waxColor).multiplyScalar(0.82);
    this.waxShardMat.color.copy(waxColor).multiplyScalar(0.92);
    this.waxSeal.root.visible =
      this.config.showWaxSeal &&
      (this.phase === 'front-idle' ||
        this.phase === 'flipping' ||
        this.phase === 'back-sealed' ||
        this.phase === 'breaking-seal');
  }

  public updateConfig(next: EnvelopeConfig) {
    const prev = this.config;
    this.config = { ...next };

    const paperSurfaceChanged =
      prev.paperTone !== next.paperTone ||
      prev.paperBitmapPreset !== next.paperBitmapPreset ||
      prev.customPaperBitmapUrl !== next.customPaperBitmapUrl ||
      prev.paperGrainOpacity !== next.paperGrainOpacity ||
      prev.paperTextureScale !== next.paperTextureScale;

    const backdropChanged =
      prev.backdropPreset !== next.backdropPreset ||
      prev.backdropSolidColor !== next.backdropSolidColor ||
      prev.backdropImageUrl !== next.backdropImageUrl;

    const normalScaleChanged = prev.normalScale !== next.normalScale;
    const frontTypographyChanged =
      prev.showRecipient !== next.showRecipient ||
      prev.showStamp !== next.showStamp ||
      prev.senderEyebrow !== next.senderEyebrow ||
      prev.recipientSalutation !== next.recipientSalutation ||
      prev.recipientName !== next.recipientName ||
      prev.recipientCourtesy !== next.recipientCourtesy ||
      prev.invitationTitle !== next.invitationTitle ||
      prev.invitationSubtitle !== next.invitationSubtitle ||
      prev.printStyle !== next.printStyle;

    const stampChanged =
      prev.showStamp !== next.showStamp ||
      prev.stampTopLabel !== next.stampTopLabel ||
      prev.stampBottomLabel !== next.stampBottomLabel ||
      prev.stampLogoUrl !== next.stampLogoUrl;

    const cardChanged =
      prev.invitationEyebrow !== next.invitationEyebrow ||
      prev.invitationTitle !== next.invitationTitle ||
      prev.invitationSubtitle !== next.invitationSubtitle;

    const linerChanged =
      prev.linerStyle !== next.linerStyle || prev.paperTone !== next.paperTone;

    const waxChanged =
      prev.showWaxSeal !== next.showWaxSeal ||
      prev.waxColor !== next.waxColor ||
      prev.waxInitials !== next.waxInitials;

    if (this.stampMesh && this.stampShadowMesh) {
      this.stampMesh.visible = next.showStamp;
      this.stampShadowMesh.visible = next.showStamp;
    }

    if (normalScaleChanged) {
      const nScale = this.computeNormalStrength();
      this.paperMat.normalScale.set(nScale, nScale);
      this.wingPaperMat.normalScale.set(nScale, nScale);
      this.bottomFlapMat.normalScale.set(nScale, nScale);
      this.frontFaceMat.normalScale.set(nScale, nScale);
      this.cardFaceMat.normalScale.set(nScale * 0.45, nScale * 0.45);
    }

    if (paperSurfaceChanged || backdropChanged) {
      void this.rebuildAllTextures(backdropChanged);
    } else {
      if (frontTypographyChanged || cardChanged || prev.waxInitials !== next.waxInitials) {
        this.rebuildTypographyTextures();
      }
      if (stampChanged) {
        void this.rebuildStampTextures();
      }
      if (linerChanged) {
        this.rebuildLinerTexture();
      }
      if (waxChanged) {
        this.applyWaxColorAndRelief();
      }
      this.requestRender();
    }

    if (prev.triggerMode !== next.triggerMode) {
      this.clearAutoTimer();
      if (next.triggerMode === 'auto' && this.phase === 'front-idle') {
        this.scheduleAutoTrigger();
      }
    }
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointermove', this.onPointerMoveBound, { passive: true });
    canvas.addEventListener('pointerleave', this.onPointerLeaveBound, { passive: true });
    canvas.addEventListener('click', this.onClickBound);
    canvas.addEventListener('webglcontextlost', this.onContextLostBound);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        if (!this.disposed && this.phase !== 'handoff' && this.phase !== 'revealed') {
          this.updateCameraFraming();
          this.requestRender();
        }
      });
      this.resizeObserver.observe(this.container);
    }
  }

  private updateCameraFraming() {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    const aspect = w / h;

    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);

    // Compute camera distance so the 3.0 x 2.05 envelope stays 100% INSIDE the visible viewport
    // even at the widest 90-degree 3D flip profile (front corner swinging +1.50 toward camera)
    // AND when opened with the botanical top flap + emerging card on both desktop & mobile!
    const vFovRad = (this.camera.fov * Math.PI) / 180;
    const desiredHeight = 4.45;
    const desiredWidth = aspect < 0.72 ? 4.15 : 5.25;

    const distForHeight = desiredHeight / (2 * Math.tan(vFovRad / 2));
    const hFovHalfTan = Math.tan(vFovRad / 2) * aspect;
    const distForWidth = desiredWidth / (2 * hFovHalfTan);

    const zDist = Math.max(distForHeight, distForWidth, 7.25);
    this.camera.position.set(0, -0.04, zDist);
    this.camera.lookAt(0, -0.04, 0);
  }

  private updateMouseNdc(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    _mouseNdc.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    _mouseNdc.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private handlePointerMove(e: PointerEvent) {
    if (this.disposed) return;
    const now = performance.now();
    this.updateMouseNdc(e.clientX, e.clientY);

    // Smooth micro-parallax target clamped to [-1..1]
    this.targetPointerX = Math.max(-1, Math.min(1, _mouseNdc.x));
    this.targetPointerY = Math.max(-1, Math.min(1, _mouseNdc.y));

    if (now - this.lastRaycastTime >= 24) {
      this.lastRaycastTime = now;
      this.evaluateHoverRaycast();
    }

    if (this.phase === 'front-idle' || this.phase === 'back-sealed') {
      this.requestRender();
    }
  }

  private handlePointerLeave() {
    this.targetPointerX = 0;
    this.targetPointerY = 0;
    this.isHoveringFront = false;
    this.isHoveringSeal = false;
    this.renderer.domElement.style.cursor = 'default';
    if (this.phase === 'front-idle' || this.phase === 'back-sealed') {
      this.requestRender();
    }
  }

  private evaluateHoverRaycast() {
    _raycaster.setFromCamera(_mouseNdc, this.camera);

    if (this.phase === 'front-idle') {
      const hits = _raycaster.intersectObject(this.frontHitProxy, false);
      this.isHoveringFront = hits.length > 0;
      this.isHoveringSeal = false;
      this.renderer.domElement.style.cursor = this.isHoveringFront ? 'pointer' : 'default';
    } else if (this.phase === 'back-sealed') {
      this.isHoveringFront = false;
      if (this.config.showWaxSeal) {
        const hits = _raycaster.intersectObject(this.waxSeal.hitProxy, false);
        this.isHoveringSeal = hits.length > 0;
      } else {
        const hits = _raycaster.intersectObject(this.backHitProxy, false);
        this.isHoveringSeal = hits.length > 0;
      }
      this.renderer.domElement.style.cursor = this.isHoveringSeal ? 'pointer' : 'default';
    } else {
      this.isHoveringFront = false;
      this.isHoveringSeal = false;
      this.renderer.domElement.style.cursor = 'default';
    }
  }

  private handleClick(e: MouseEvent) {
    if (this.disposed) return;
    this.updateMouseNdc(e.clientX, e.clientY);
    _raycaster.setFromCamera(_mouseNdc, this.camera);

    if (this.phase === 'front-idle') {
      const hits = _raycaster.intersectObject(this.frontHitProxy, false);
      if (hits.length > 0) {
        this.triggerFlip();
      }
    } else if (this.phase === 'back-sealed') {
      if (this.config.showWaxSeal) {
        const sealHits = _raycaster.intersectObject(this.waxSeal.hitProxy, false);
        if (sealHits.length > 0) {
          this.triggerBreakAndOpen();
        }
      } else {
        const backHits = _raycaster.intersectObject(this.backHitProxy, false);
        if (backHits.length > 0) {
          this.triggerBreakAndOpen();
        }
      }
    }
  }

  private clearAutoTimer() {
    if (this.autoTimer !== null) {
      window.clearTimeout(this.autoTimer);
      this.autoTimer = null;
    }
  }

  private scheduleAutoTrigger() {
    this.clearAutoTimer();
    const delayMs =
      this.phase === 'front-idle' && !this.reducedMotion
        ? Math.round(ENTRANCE_DROP_DURATION * 1000) + 650
        : 920;
    this.autoTimer = window.setTimeout(() => {
      if (this.disposed) return;
      if (this.phase === 'front-idle') {
        this.triggerFlip();
      } else if (this.phase === 'back-sealed') {
        this.triggerBreakAndOpen();
      }
    }, delayMs);
  }

  public getPhase(): EnvelopePhase {
    return this.phase;
  }

  public triggerFlip() {
    if (this.phase !== 'front-idle') return;
    this.clearAutoTimer();
    this.entranceElapsed = ENTRANCE_DROP_DURATION;
    this.setPhase('flipping');
  }

  public triggerBreakAndOpen() {
    if (this.phase !== 'back-sealed') return;
    this.clearAutoTimer();
    this.setPhase(this.config.showWaxSeal ? 'breaking-seal' : 'opening');
  }

  public resetToFront() {
    this.clearAutoTimer();
    this.phaseElapsed = 0;
    this.entranceElapsed = this.reducedMotion ? ENTRANCE_DROP_DURATION : 0;
    this.idleClock = 0;
    this.isHoveringFront = false;
    this.isHoveringSeal = false;
    this.dampedHoverLift = 0;
    this.dampedSealHover = 0;

    // Reset all physical transforms cleanly
    this.envelopePivot.position.set(0, 0, 0);
    this.envelopePivot.rotation.set(0, 0, 0);
    this.envelopeGroup.position.set(0, FRONT_REST_POSE.posY, FRONT_REST_POSE.posZ);
    this.envelopeGroup.rotation.set(
      FRONT_REST_POSE.rotX,
      FRONT_REST_POSE.rotY,
      FRONT_REST_POSE.rotZ
    );

    this.topFlapPivot.position.set(0, ENVELOPE_H * 0.5, -0.082);
    this.topFlapPivot.rotation.set(0, 0, 0);
    this.flexibleFlap.applyBend(0, 0);

    this.cardGroup.position.set(0, -0.03, 0.002);
    this.cardGroup.visible = true;
    this.cardBodyMat.opacity = 1;
    this.cardFaceMat.opacity = 1;
    this.cardDropShadowMat.opacity = 0;
    this.cardDropShadowMesh.visible = false;

    // Restore intact 3-piece wax seal & closed top flap shadow
    this.topFlapShadowMat.opacity = 0.98;
    this.topFlapShadowMesh.visible = true;
    this.waxSeal.root.visible = this.config.showWaxSeal;
    this.waxSeal.root.position.set(0, ENVELOPE_H * 0.5 - 1.16, -0.090);
    this.waxOuterMat.opacity = 1;
    this.waxInnerMat.opacity = 1;
    this.waxShardMat.opacity = 1;
    this.waxCrackMat.opacity = 0;
    this.waxSeal.crackLine.visible = false;
    this.waxResidueMat.opacity = 0.48;
    this.waxSeal.residueShadow.visible = true;

    for (const frag of this.waxSeal.fragments) {
      frag.position.set(0, 0, 0);
      frag.rotation.set(0, 0, 0);
      frag.scale.setScalar(1);
      frag.visible = true;
    }
    this.waxSeal.shards.forEach((s, i) => {
      s.position.set(SHARD_HOMES[i][0], SHARD_HOMES[i][1], 0.038);
      s.rotation.set(0, 0, 0);
      s.scale.setScalar(1);
      s.visible = false;
    });

    this.updateFloatingShadow(
      FRONT_REST_POSE.posY,
      FRONT_REST_POSE.posZ,
      FRONT_REST_POSE.rotY,
      FRONT_REST_POSE.rotZ
    );

    this.setPhase('front-idle');
    if (this.config.triggerMode === 'auto') {
      this.scheduleAutoTrigger();
    }
  }

  /**
   * Single unified physical shadow updater locked to the envelope's exact height, vertical position,
   * tilt angle, and 3D Y-rotation foreshortening across EVERY phase (zero double-shadow or desync!).
   */
  private updateFloatingShadow(
    posY: number,
    posZ: number,
    rotY: number,
    rotZ: number,
    extraScale = 1,
    extraOpacity = 1,
    openFlapAngleRad = 0
  ) {
    const height = Math.max(0.06, posZ + 0.14);
    // Foreshorten horizontal shadow footprint as the envelope turns edge-on toward 90deg!
    const cosWidth = 0.18 + 0.82 * Math.abs(Math.cos(rotY));
    const spread = (1.0 + height * 0.11) * extraScale;

    // Project cleanly down-right opposite the upper-left studio key light for deep floating presence
    this.contactShadowMesh.position.set(
      height * 0.48,
      posY - height * 0.56,
      -0.128
    );
    this.contactShadowMesh.rotation.set(0, 0, Math.cos(rotY) * rotZ);
    this.contactShadowMesh.scale.set(cosWidth * spread, spread, 1);
    const baseOpacity = Math.max(0.14, 0.72 - height * 0.28) * extraOpacity;
    this.contactShadowMat.opacity = baseOpacity;

    // Synchronize the soft triangular studio shadow of the opened top flap
    const flapShadow = evaluateOpenFlapShadow(openFlapAngleRad);
    if (flapShadow.projection > 0 && baseOpacity > 0.01) {
      this.openFlapShadowMesh.visible = true;
      this.openFlapShadowMesh.scale.set(1, flapShadow.scaleY, 1);
      this.openFlapShadowMat.opacity = baseOpacity * flapShadow.opacityFactor;
    } else {
      this.openFlapShadowMesh.visible = false;
      this.openFlapShadowMat.opacity = 0;
    }
  }

  private setPhase(next: EnvelopePhase) {
    this.phase = next;
    this.phaseElapsed = 0;
    this.lastFrameTime = performance.now();
    this.callbacks.onPhaseChange(next);

    if (next === 'back-sealed' && this.config.triggerMode === 'auto') {
      this.scheduleAutoTrigger();
    }
    this.requestRender();
  }

  /**
   * Coalesced on-demand & software-WebGL paced render scheduler (from threejs skill).
   */
  public requestRender() {
    if (this.disposed) return;
    if (this.renderBusy) {
      this.renderDirty = true;
      return;
    }
    this.renderBusy = true;
    this.frameId = window.requestAnimationFrame((now) => this.renderFrame(now));
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 65);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 55);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private renderFrame(now: number) {
    if (this.disposed) return;
    this.renderDirty = false;

    const maxDt = this.isSoftwareGl ? 0.14 : 0.06;
    const dt = this.lastFrameTime > 0 ? Math.min(maxDt, Math.max(0.001, (now - this.lastFrameTime) / 1000)) : 0.016;
    this.lastFrameTime = now;

    const needsMoreFrames = this.stepSimulation(dt);
    this.renderer.render(this.scene, this.camera);

    const finish = () => {
      if (this.disposed) return;
      this.renderBusy = false;
      if (needsMoreFrames || this.renderDirty) {
        this.requestRender();
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(finish);
    } else {
      finish();
    }
  }

  private stepSimulation(dt: number): boolean {
    const dampRate = this.isSoftwareGl ? 10 : 6.2;
    this.idleClock += dt;

    // 1. Update damped tactile parallax & hover levitation during interactive idle states
    const allowParallax =
      !this.reducedMotion && (this.phase === 'front-idle' || this.phase === 'back-sealed');
    const goalPx = allowParallax ? this.targetPointerX : 0;
    const goalPy = allowParallax ? this.targetPointerY : 0;
    const goalHoverLift = this.phase === 'front-idle' && this.isHoveringFront ? 1 : 0;
    const goalSealHover = this.phase === 'back-sealed' && this.isHoveringSeal ? 1 : 0;

    this.dampedPointerX = THREE.MathUtils.damp(this.dampedPointerX, goalPx, dampRate, dt);
    this.dampedPointerY = THREE.MathUtils.damp(this.dampedPointerY, goalPy, dampRate, dt);
    this.dampedHoverLift = THREE.MathUtils.damp(this.dampedHoverLift, goalHoverLift, 8.5, dt);
    this.dampedSealHover = THREE.MathUtils.damp(this.dampedSealHover, goalSealHover, 10.0, dt);

    // Subtle micro-parallax rotation (max ~3.2deg) to feel paper fibers and grazing light
    this.envelopePivot.rotation.y = this.dampedPointerX * 0.055;
    this.envelopePivot.rotation.x = -this.dampedPointerY * 0.042;

    // Hover feedback on wax seal: subtle elevation & warm specular glint
    if (this.phase === 'back-sealed' && this.config.showWaxSeal) {
      this.waxSeal.root.position.z = -0.09 - this.dampedSealHover * 0.016;
      this.waxOuterMat.clearcoat = 0.48 + this.dampedSealHover * 0.34;
      this.waxOuterMat.clearcoatRoughness = 0.2 - this.dampedSealHover * 0.08;
    }

    // 2. Idle states with aerodynamic drop-in & poised ~5deg organic floating suspension
    if (this.phase === 'front-idle') {
      const dropSpeed = this.config.speed === 'brisk' ? 1.25 : this.config.speed === 'slow' ? 0.82 : 1.0;
      if (this.entranceElapsed < ENTRANCE_DROP_DURATION) {
        this.entranceElapsed = Math.min(ENTRANCE_DROP_DURATION, this.entranceElapsed + dt * dropSpeed);
      }
      const drop = evaluateEntranceDrop(this.entranceElapsed, this.reducedMotion);
      const breathActive = !this.reducedMotion && (!this.isSoftwareGl || !drop.settled);
      const floatPose = evaluateFloatingIdle(this.idleClock, 'front', !breathActive);

      const posY = floatPose.posY + drop.offsetY + this.dampedHoverLift * 0.022;
      const posZ = floatPose.posZ + drop.offsetZ + this.dampedHoverLift * 0.055;
      const rotX = floatPose.rotX + drop.rotX - this.dampedHoverLift * 0.012;
      const rotY = floatPose.rotY + drop.rotY;
      const rotZ = floatPose.rotZ + drop.rotZ + this.dampedHoverLift * 0.014;

      this.envelopeGroup.position.set(0, posY, posZ);
      this.envelopeGroup.rotation.set(rotX, rotY, rotZ);

      this.updateFloatingShadow(
        posY,
        posZ,
        rotY,
        rotZ,
        drop.shadowScaleMult,
        drop.shadowOpacityMult
      );

      if (!drop.settled || (!this.isSoftwareGl && !this.reducedMotion)) {
        return true;
      }
    } else if (this.phase === 'back-sealed') {
      const breathActive = !this.reducedMotion && !this.isSoftwareGl;
      const floatPose = evaluateFloatingIdle(this.idleClock, 'back', !breathActive);

      this.envelopeGroup.position.set(0, floatPose.posY, floatPose.posZ);
      this.envelopeGroup.rotation.set(floatPose.rotX, floatPose.rotY, floatPose.rotZ);

      this.updateFloatingShadow(
        floatPose.posY,
        floatPose.posZ,
        floatPose.rotY,
        floatPose.rotZ
      );

      if (!this.isSoftwareGl && !this.reducedMotion) {
        return true;
      }
    } else if (isAnimatingPhase(this.phase)) {
      // 3. Advance active choreography phase
      const duration = getPhaseDuration(this.phase, this.config.speed, this.reducedMotion);
      this.phaseElapsed += dt;
      const progress = Math.min(1, this.phaseElapsed / Math.max(0.05, duration));

      if (this.phase === 'flipping') {
        const pose = evaluateFlipPose(progress, this.reducedMotion);
        this.envelopeGroup.position.set(0, pose.liftY, pose.liftZ);
        this.envelopeGroup.rotation.set(pose.rotX, pose.rotY, pose.rotZ);
        this.updateFloatingShadow(pose.liftY, pose.liftZ, pose.rotY, pose.rotZ);
      } else if (this.phase === 'breaking-seal') {
        const sb = evaluateSealBreak(progress, this.reducedMotion);
        this.waxSeal.crackLine.visible = sb.crackIntensity > 0.02;
        this.waxCrackMat.opacity = sb.crackIntensity * 0.88;
        this.waxResidueMat.opacity = sb.residueOpacity;

        sb.fragments.forEach((fPose, idx) => {
          const mesh = this.waxSeal.fragments[idx];
          mesh.position.set(fPose.offsetX, fPose.offsetY, fPose.offsetZ);
          mesh.rotation.set(fPose.rotX, fPose.rotY, fPose.rotZ);
          mesh.scale.setScalar(fPose.scale);
          mesh.visible = fPose.opacity > 0.01;
        });
        const fragAlpha = sb.fragments[0].opacity;
        this.waxOuterMat.opacity = fragAlpha;
        this.waxInnerMat.opacity = fragAlpha;

        let maxShardOpacity = 0;
        sb.shards.forEach((sPose, idx) => {
          const sMesh = this.waxSeal.shards[idx];
          sMesh.position.set(
            SHARD_HOMES[idx][0] + sPose.offsetX,
            SHARD_HOMES[idx][1] + sPose.offsetY,
            0.038 + sPose.offsetZ
          );
          sMesh.rotation.set(sPose.rotX, sPose.rotY, sPose.rotZ);
          sMesh.scale.setScalar(sPose.scale);
          sMesh.visible = sPose.opacity > 0.01;
          if (sPose.opacity > maxShardOpacity) maxShardOpacity = sPose.opacity;
        });
        this.waxShardMat.opacity = maxShardOpacity;
      } else if (this.phase === 'opening') {
        this.waxSeal.root.visible = false;
        const flap = evaluateFlapOpening(progress, this.reducedMotion);
        // Unroll top flap hinge from -0.082 (closed over curved flaps) to +0.036 (open flat BEHIND card!)
        this.topFlapPivot.position.z = flap.hingeZ;
        this.topFlapPivot.rotation.x = flap.angleRad;
        this.flexibleFlap.applyBend(flap.bendAmount, progress);

        // Begin smooth anticipation rise of the invitation card as soon as flap clears behind pocket
        this.cardGroup.position.set(0, -0.03 + flap.cardAnticipationOffsetY, 0.002);
        const antRatio = Math.min(1, flap.cardAnticipationOffsetY / 0.14);
        this.cardDropShadowMesh.visible = antRatio > 0.08;
        this.cardDropShadowMat.opacity = antRatio * 0.16;

        const shadowFade = Math.max(0, 1 - progress * 2.8);
        this.topFlapShadowMat.opacity = shadowFade * 0.98;
        this.topFlapShadowMesh.visible = shadowFade > 0.01;

        const lp = flap.levelProgress;
        const rotX = BACK_REST_POSE.rotX * (1 - lp);
        const rotY = Math.PI + (BACK_REST_POSE.rotY - Math.PI) * (1 - lp);
        const rotZ = BACK_REST_POSE.rotZ * (1 - lp);
        const posZ = BACK_REST_POSE.posZ * (1 - lp) + 0.06 * lp;

        this.envelopeGroup.position.set(0, flap.envelopeShiftY, posZ);
        this.envelopeGroup.rotation.set(rotX, rotY, rotZ);

        this.updateFloatingShadow(flap.envelopeShiftY, posZ, rotY, rotZ, 1, 1, flap.angleRad);
      } else if (this.phase === 'emerging') {
        this.topFlapShadowMesh.visible = false;
        const em = evaluateCardEmergence(progress);
        // Keep card strictly at z = +0.002 inside the pocket slot so it glides behind opaque wings
        // and cleanly IN FRONT OF the opened botanical top flap (+0.036)!
        this.cardGroup.position.set(0, -0.03 + em.cardOffsetY, 0.002);
        this.cardDropShadowMesh.visible = true;
        this.cardDropShadowMat.opacity = Math.min(0.62, 0.16 + em.slideProgress * 0.48);

        const shiftY = -0.42 + em.envelopeExtraShiftY;
        this.envelopeGroup.position.set(0, shiftY, 0.06);
        this.envelopeGroup.rotation.set(0, Math.PI, 0);
        this.updateFloatingShadow(shiftY, 0.06, Math.PI, 0, 1, 1, Math.PI);
      } else if (this.phase === 'handoff') {
        const ho = evaluateHandoff(progress, this.reducedMotion);
        // Card rises continuously UPWARD in world space (compensating envelopeY descent) and
        // gently glides closer in Z (once clear of pocket lip) to morph seamlessly into the rising RSVP sheet!
        this.cardGroup.position.set(0, -0.03 + ho.cardOffsetY, 0.002 - ho.cardOffsetZ);
        this.cardGroup.visible = ho.cardOpacity > 0.01;
        this.cardBodyMat.opacity = ho.cardOpacity;
        this.cardFaceMat.opacity = ho.cardOpacity;
        this.cardDropShadowMat.opacity = ho.cardShadowOpacity;
        this.cardDropShadowMesh.visible = ho.cardShadowOpacity > 0.01;
        this.envelopeGroup.position.set(0, ho.envelopeY, 0.06);
        this.envelopeGroup.rotation.set(0, Math.PI, 0);
        this.updateFloatingShadow(ho.envelopeY, 0.06, Math.PI, 0, 1, ho.shadowOpacityMult, Math.PI);
      }

      if (progress >= 1) {
        const overflow = Math.max(0, this.phaseElapsed - duration);
        const next = getNextPhase(this.phase, this.config.showWaxSeal);
        if (next !== this.phase) {
          this.setPhase(next);
          if (isAnimatingPhase(next)) {
            this.phaseElapsed = Math.min(overflow, 0.05);
          }
        }
      }
      return true;
    }

    // Check if damping has settled in idle phases
    const settling =
      Math.abs(this.dampedPointerX - goalPx) > 0.002 ||
      Math.abs(this.dampedPointerY - goalPy) > 0.002 ||
      Math.abs(this.dampedHoverLift - goalHoverLift) > 0.003 ||
      Math.abs(this.dampedSealHover - goalSealHover) > 0.003;

    return settling;
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearAutoTimer();

    if (this.frameId) {
      window.cancelAnimationFrame(this.frameId);
      window.clearTimeout(this.frameId);
      this.frameId = 0;
    }

    this.resizeObserver?.disconnect();
    this.resizeObserver = null;

    if (this.renderer?.domElement) {
      const canvas = this.renderer.domElement;
      canvas.removeEventListener('pointermove', this.onPointerMoveBound);
      canvas.removeEventListener('pointerleave', this.onPointerLeaveBound);
      canvas.removeEventListener('click', this.onClickBound);
      canvas.removeEventListener('webglcontextlost', this.onContextLostBound);
      canvas.remove();
    }

    // Dispose all geometries
    for (const g of this.disposableGeometries) {
      g.dispose();
    }
    this.flexibleFlap?.dispose();
    this.waxSeal?.dispose();

    // Dispose all textures
    this.paperPbr?.dispose();
    this.frontTextures?.dispose();
    this.stampTextures?.dispose();
    this.stampShadowTex?.dispose();
    this.linerTex?.dispose();
    this.cardTex?.dispose();
    this.waxMaps?.dispose();
    this.backdropTextures?.dispose();
    this.contactShadowTex?.dispose();
    this.openFlapShadowTex?.dispose();
    this.sealShadowTex?.dispose();
    this.backFoldShadowTex?.dispose();
    this.topFlapShadowTex?.dispose();
    this.cardDropShadowTex?.dispose();
    this.envRT?.dispose();

    // Dispose all materials
    this.tableMat?.dispose();
    this.contactShadowMat?.dispose();
    this.openFlapShadowMat?.dispose();
    this.frontFaceMat?.dispose();
    this.stampFaceMat?.dispose();
    this.stampEdgeMat?.dispose();
    this.stampShadowMat?.dispose();
    this.paperMat?.dispose();
    this.wingPaperMat?.dispose();
    this.bottomFlapMat?.dispose();
    this.paperEdgeMat?.dispose();
    this.innerCavityMat?.dispose();
    this.pocketShadowMat?.dispose();
    this.linerMat?.dispose();
    this.cardBodyMat?.dispose();
    this.cardFaceMat?.dispose();
    this.backFoldShadowMat?.dispose();
    this.topFlapShadowMat?.dispose();
    this.cardDropShadowMat?.dispose();
    this.waxOuterMat?.dispose();
    this.waxInnerMat?.dispose();
    this.waxShardMat?.dispose();
    this.waxCrackMat?.dispose();
    this.waxResidueMat?.dispose();

    this.renderer?.dispose();
  }
}
