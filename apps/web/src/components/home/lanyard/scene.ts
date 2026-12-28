import {
  CanvasTexture,
  ClampToEdgeWrapping,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  PerspectiveCamera,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TorusGeometry,
  Vector2,
  WebGLRenderer,
} from "three";
import {
  BEVEL,
  CAMERA_DISTANCE,
  CAMERA_FOV,
  CLAMP_BODY,
  cardLayout,
  strapWidth,
  EYELET_RADIUS,
  RING_ANGLE,
  RING_RADIUS,
  RING_TUBE,
  THICKNESS,
} from "./layout";
import { buildCardGeometry, buildClampGeometry } from "./geometry";
import type { Simulation } from "./simulation";
import { buildBandGeometry, createStrapUpdater } from "./strap";
import {
  buildEnvironment,
  buildGrainTexture,
  buildWeaveTexture,
  paintStrap,
} from "./textures";

const glossyFinish = {
  roughness: 0.42,
  clearcoat: 1,
  clearcoatRoughness: 0.06,
};

// The canvas already contains display-ready sRGB ink. Keep it premultiplied
// through filtering and blending so transparent texels cannot darken the type.
function createInk(canvas: OffscreenCanvas) {
  const texture = new CanvasTexture(canvas);
  texture.premultiplyAlpha = true;
  const material = new ShaderMaterial({
    transparent: true,
    premultipliedAlpha: true,
    toneMapped: false,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
    uniforms: { ink: { value: texture } },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D ink;
      void main() {
        // Favor the finer mip at rest, retaining filtering as the card turns.
        vec4 pixel = texture2D(ink, vUv, -0.68);
        // Blend 60% toward smoothstep coverage without unpremultiplying.
        float a = pixel.a;
        gl_FragColor = pixel * (1.0 + 0.6 * (1.0 - a) * (2.0 * a - 1.0));
      }
    `,
  });
  return { texture, material };
}

/** One WebGL context owns every mesh, material and texture for a mounted badge. */
export function createBadgeScene(canvas: OffscreenCanvas, sim: Simulation) {
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x00_00_00, 0);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const scene = new Scene();
  scene.environment = buildEnvironment(renderer).texture;
  const camera = new PerspectiveCamera(CAMERA_FOV, 1, 1, 100);
  camera.position.z = CAMERA_DISTANCE;
  const keyLight = new DirectionalLight(0xff_ff_ff, 1.6);
  keyLight.position.set(-2.5, 4, 6);
  const fillLight = new DirectionalLight(0xff_ff_ff, 0.35);
  fillLight.position.set(3, -1, 4);
  scene.add(keyLight, fillLight);

  const frontCanvas = new OffscreenCanvas(1, 1);
  const backCanvas = new OffscreenCanvas(1, 1);
  const strapCanvas = new OffscreenCanvas(1, 1);
  const { texture: frontTexture, material: frontInkMaterial } =
    createInk(frontCanvas);
  const { texture: backTexture, material: backInkMaterial } =
    createInk(backCanvas);
  const strapTexture = new CanvasTexture(strapCanvas);
  strapTexture.colorSpace = SRGBColorSpace;
  strapTexture.anisotropy = anisotropy;
  strapTexture.wrapS = ClampToEdgeWrapping;
  strapTexture.wrapT = RepeatWrapping;
  const grain = buildGrainTexture();
  const weave = buildWeaveTexture();
  const frontMaterial = new MeshPhysicalMaterial({
    ...glossyFinish,
    normalMap: grain,
    normalScale: new Vector2(0.06, 0.06),
  });
  const backMaterial = new MeshPhysicalMaterial({
    ...glossyFinish,
    normalMap: grain,
    normalScale: new Vector2(0.06, 0.06),
  });
  const edgeMaterial = new MeshPhysicalMaterial({
    roughness: 0.35,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
  });
  const metalMaterial = new MeshStandardMaterial({
    metalness: 1,
    color: "#d9dce2",
    roughness: 0.16,
  });
  const bandMaterial = new MeshPhysicalMaterial({
    // Compensate for the key light on the otherwise flat preview colors.
    color: 0xe4_e4_e4,
    map: strapTexture,
    normalMap: weave,
    normalScale: new Vector2(0.7, 0.7),
    roughness: 0.68,
    sheen: 1,
    sheenRoughness: 0.42,
    sheenColor: new Color(0.32, 0.32, 0.34),
    side: DoubleSide,
  });

  const geometry = buildCardGeometry();
  const cardGroup = new Group();
  const bodyMesh = new Mesh(geometry.body, edgeMaterial);
  const frontMesh = new Mesh(geometry.face, frontMaterial);
  const backMesh = new Mesh(geometry.face, backMaterial);
  const frontInk = new Mesh(geometry.face, frontInkMaterial);
  const backInk = new Mesh(geometry.face, backInkMaterial);
  frontInk.renderOrder = 1;
  backInk.renderOrder = 1;
  const ring = new Mesh(
    new TorusGeometry(RING_RADIUS, RING_TUBE, 18, 72),
    metalMaterial
  );
  ring.rotation.y = RING_ANGLE;
  cardGroup.add(bodyMesh, frontMesh, backMesh, frontInk, backInk, ring);
  scene.add(cardGroup);

  const bandGeometry = buildBandGeometry();
  const band = new Mesh(bandGeometry, bandMaterial);
  band.frustumCulled = false;
  scene.add(band);

  const clampGroup = new Group();
  const clampMesh = new Mesh(buildClampGeometry(strapWidth), metalMaterial);
  clampMesh.position.y = EYELET_RADIUS + CLAMP_BODY / 2 - 0.004;
  const eyelet = new Mesh(
    new TorusGeometry(EYELET_RADIUS, 0.0105, 14, 40),
    metalMaterial
  );
  clampGroup.add(clampMesh, eyelet);
  scene.add(clampGroup);

  // Leave enough depth separation for the original, distant hero camera.
  frontMesh.position.z = THICKNESS / 2 + BEVEL + 0.003;
  backMesh.rotation.y = Math.PI;
  backMesh.position.z = -frontMesh.position.z;
  frontInk.position.z = frontMesh.position.z + 0.001;
  backInk.rotation.y = Math.PI;
  backInk.position.z = backMesh.position.z - 0.001;
  ring.position.set(0, cardLayout.ringY, 0);

  const tileRatio = paintStrap(strapCanvas);
  weave.repeat.set(2, 2 * tileRatio);
  strapTexture.needsUpdate = true;
  const updateStrap = createStrapUpdater(
    sim,
    camera,
    bandGeometry,
    clampGroup,
    tileRatio
  );
  const hitTargets: Mesh[] = [bodyMesh, frontMesh, backMesh];
  function setTheme(isDark: boolean) {
    // Shade the rim in sRGB, before Three converts colors to linear space.
    const [red, green, blue] = isDark
      ? [17 / 255, 19 / 255, 18 / 255]
      : [1, 1, 1];
    frontMaterial.color.setRGB(red, green, blue, SRGBColorSpace);
    backMaterial.color.set(isDark ? "#1a1c1b" : "#f9f9f9");
    edgeMaterial.color.setRGB(
      red * 0.92,
      green * 0.92,
      blue * 0.92,
      SRGBColorSpace
    );
  }
  const render = () => {
    cardGroup.position.copy(sim.body.position);
    cardGroup.quaternion.copy(sim.body.quaternion);
    updateStrap();
    renderer.render(scene, camera);
  };

  return {
    renderer,
    scene,
    camera,
    cardGroup,
    hitTargets,
    frontCanvas,
    backCanvas,
    frontTexture,
    backTexture,
    setTheme,
    render,
  };
}
