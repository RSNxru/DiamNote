import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DynamicDrawUsage,
  DoubleSide,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineLoop,
  LineSegments,
  MOUSE,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
  type InterleavedBufferAttribute,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import {
  cerebellumDistance,
  cerebrumDistance,
  corticalFold,
  layoutBrain,
  surfacePoint,
  type Vec3,
} from "@/application/brain-layout";
import { settleLayout } from "@/application/graph-layout";
import type {
  GraphPosition,
  KnowledgeGraph,
  KnowledgeNode,
  KnowledgeNodeType,
} from "@/domain/entities/knowledge-graph";

export type BrainSceneState = {
  selectedId: string | null;
  matches: ReadonlySet<string> | null;
};
export type BrainScene = {
  setGraph: (graph: KnowledgeGraph) => void;
  setState: (state: BrainSceneState) => void;
  zoomBy: (factor: number) => void;
  fit: () => void;
  dispose: () => void;
};
type BrainSceneEvents = {
  onSelect: (id: string | null) => void;
  onOpen: (id: string) => void;
  /** El mapa plano terminó de ordenarse o alguien movió algo. */
  onSettled: (positions: GraphPosition[]) => void;
  /** El equipo no puede (o dejó de poder) dibujar en 3D. */
  onFailure: () => void;
};

const nodeTypes: KnowledgeNodeType[] = [
  "note",
  "course",
  "folder",
  "tag",
  "missing",
];
const nodeColors: Record<KnowledgeNodeType, string> = {
  note: "#fbbf24",
  course: "#c4a1ff",
  folder: "#8fb4ff",
  tag: "#4fd1c0",
  missing: "#8f9ab8",
};
/** Trazos de Lucide, la misma familia de íconos del resto de la aplicación. */
const iconPaths: Record<KnowledgeNodeType, string> = {
  note: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2zM14 2v5a1 1 0 0 0 1 1h5M10 9H8M16 13H8M16 17H8",
  course:
    "M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0zM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5",
  folder:
    "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z",
  tag: "M4 9h16M4 15h16M10 3 8 21M16 3l-2 18",
  missing: "M5 12h14M12 5v14",
};

const curveSteps = 14;
const boltCount = 7;
const boltSteps = 16;
const boltSegments = boltCount * boltSteps * 2;
const maximumLabels = 24;
/** Unidades del mapa plano que caben en una unidad de la escena. */
const flatScale = 190;

const iconAtlas = (): CanvasTexture => {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size * nodeTypes.length;
  canvas.height = size;
  const context = canvas.getContext("2d");
  if (context)
    nodeTypes.forEach((type, column) => {
      context.save();
      context.translate((column + 0.5) * size, size / 2);
      context.beginPath();
      for (let corner = 0; corner < 6; corner += 1) {
        const angle = (corner / 6) * Math.PI * 2 + Math.PI / 6;
        context.lineTo(Math.cos(angle) * 56, Math.sin(angle) * 56);
      }
      context.closePath();
      context.fillStyle = "#0b1220";
      context.fill();
      context.strokeStyle = nodeColors[type];
      context.lineWidth = 6;
      if (type === "missing") context.setLineDash([12, 9]);
      context.stroke();
      context.setLineDash([]);
      context.scale(2.45, 2.45);
      context.translate(-12, -12);
      context.lineWidth = 2.1;
      context.lineCap = "round";
      context.lineJoin = "round";
      context.stroke(new Path2D(iconPaths[type]));
      context.restore();
    });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

const hologramVertex = /* glsl */ `
  attribute float fold;
  varying float vFold;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPlace;
  void main() {
    vFold = fold;
    vPlace = position;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-view.xyz);
    gl_Position = projectionMatrix * view;
  }
`;
const hologramFragment = /* glsl */ `
  uniform float time;
  uniform vec3 deep;
  uniform vec3 bright;
  varying float vFold;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPlace;
  void main() {
    float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.8);
    float groove = 1.0 - smoothstep(0.0, 0.42, vFold);
    float pulse = pow(0.5 + 0.5 * sin(vPlace.z * 7.0 + vPlace.y * 5.0 - time * 1.6), 6.0);
    float scan = exp(-pow((vPlace.y - (mod(time * 0.22, 2.4) - 1.2)) * 13.0, 2.0));
    // La cara interna de cada hemisferio casi no se dibuja: ensuciaría el centro.
    float outer = 0.2 + 0.8 * smoothstep(0.05, 0.16, abs(vPlace.x));
    float light = (rim * 0.3 + groove * (0.1 + 0.26 * pulse) + scan * (0.03 + groove * 0.22)) * outer + 0.006;
    vec3 color = mix(deep, bright, clamp(rim + groove * 0.55 + scan * 0.4, 0.0, 1.0));
    gl_FragColor = vec4(color * light, 1.0);
  }
`;

const sparkVertex = /* glsl */ `
  attribute float seed;
  uniform float time;
  uniform float scale;
  varying float vLight;
  void main() {
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    float blink = pow(0.5 + 0.5 * sin(time * (0.6 + seed * 1.8) + seed * 80.0), 10.0);
    vLight = 0.1 + blink * 0.6;
    gl_PointSize = scale * (0.008 + 0.009 * blink) / -view.z;
    gl_Position = projectionMatrix * view;
  }
`;
const sparkFragment = /* glsl */ `
  uniform vec3 bright;
  varying float vLight;
  void main() {
    float edge = 1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5));
    gl_FragColor = vec4(bright * vLight * edge, 1.0);
  }
`;

const badgeVertex = /* glsl */ `
  attribute float size;
  attribute float kind;
  attribute float light;
  attribute float mark;
  uniform float scale;
  uniform float spread;
  varying float vKind;
  varying float vLight;
  varying float vMark;
  void main() {
    vKind = kind;
    vLight = light;
    vMark = mark;
    vec4 view = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = scale * size * spread * (1.0 + mark * 0.28) / -view.z;
    gl_Position = projectionMatrix * view;
  }
`;
const badgeFragment = /* glsl */ `
  uniform sampler2D atlas;
  varying float vKind;
  varying float vLight;
  void main() {
    vec4 texel = texture2D(atlas, vec2((vKind + gl_PointCoord.x) / 5.0, 1.0 - gl_PointCoord.y));
    if (texel.a < 0.5) discard;
    gl_FragColor = vec4(texel.rgb * mix(0.2, 1.0, vLight), 1.0);
    #include <colorspace_fragment>
  }
`;
const haloFragment = /* glsl */ `
  uniform vec3 colors[5];
  uniform float shine;
  uniform float time;
  varying float vKind;
  varying float vLight;
  varying float vMark;
  void main() {
    float away = length(gl_PointCoord - 0.5) * 2.0;
    float glow = pow(max(0.0, 1.0 - away), 2.2) * 0.5;
    float ring = exp(-pow((away - fract(time * 0.7)) * 14.0, 2.0)) * (1.0 - fract(time * 0.7)) * vMark;
    gl_FragColor = vec4(colors[int(vKind + 0.5)] * (glow * max(shine, vMark) + ring) * vLight, 1.0);
  }
`;

const synapseVertex = /* glsl */ `
  attribute vec3 other;
  attribute float side;
  uniform vec2 screen;
  varying float vSide;
  attribute float along;
  attribute float seed;
  attribute float light;
  attribute vec3 tint;
  varying float vAlong;
  varying float vSeed;
  varying float vLight;
  varying vec3 vTint;
  void main() {
    vAlong = along;
    vSeed = seed;
    vLight = light;
    vTint = tint;
    vSide = sign(side);
    // Cada tramo se ensancha en la pantalla: WebGL dibuja las líneas de 1 píxel.
    vec4 here = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vec4 there = projectionMatrix * modelViewMatrix * vec4(other, 1.0);
    // El final del tramo mira hacia atrás (|side| = 2): se da vuelta su sentido.
    vec2 way = (there.xy / there.w - here.xy / here.w) * screen * (abs(side) > 1.5 ? -1.0 : 1.0);
    vec2 across = normalize(vec2(-way.y, way.x) + 1e-5) * sign(side);
    here.xy += across * (2.0 + min(light, 1.5)) / screen * here.w;
    gl_Position = here;
  }
`;
const synapseFragment = /* glsl */ `
  uniform float time;
  uniform float gain;
  varying float vAlong;
  varying float vSeed;
  varying float vLight;
  varying float vSide;
  varying vec3 vTint;
  void main() {
    float head = fract(time * (0.16 + vSeed * 0.2) + vSeed * 7.0) * 1.5 - 0.2;
    float tail = head - vAlong;
    float pulse = tail > 0.0 ? exp(-tail * 13.0) : exp(tail * 60.0);
    float core = pow(1.0 - abs(vSide), 1.6);
    gl_FragColor = vec4(vTint * (0.42 + pulse * 2.2) * core * vLight * gain, 1.0);
  }
`;

/** Una malla que se dibuja solo como luz: no tapa lo que hay dentro. */
const lightMaterial = (
  vertexShader: string,
  fragmentShader: string,
  uniforms: ShaderMaterial["uniforms"],
) =>
  new ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });

const sculpt = (
  detail: number,
  distance: (point: Vec3) => number,
  center: Vec3,
  relief: (point: Vec3) => { fold: number; height: number },
): BufferGeometry => {
  const sphere = new IcosahedronGeometry(1, detail);
  sphere.deleteAttribute("uv");
  sphere.deleteAttribute("normal");
  const geometry = mergeVertices(sphere, 1e-5);
  sphere.dispose();
  const position = geometry.getAttribute("position") as BufferAttribute;
  const folds = new Float32Array(position.count);
  for (let at = 0; at < position.count; at += 1) {
    const direction: Vec3 = [
      position.getX(at),
      position.getY(at),
      position.getZ(at),
    ];
    const point = surfacePoint(distance, center, direction);
    const { fold, height } = relief(point);
    folds[at] = fold;
    position.setXYZ(
      at,
      point[0] + direction[0] * height,
      point[1] + direction[1] * height,
      point[2] + direction[2] * height,
    );
  }
  geometry.setAttribute("fold", new BufferAttribute(folds, 1));
  geometry.computeVertexNormals();
  return geometry;
};

const brainParts = (): BufferGeometry[] => {
  const cortex = (point: Vec3) => {
    // En la cara interna, junto a la fisura, no hay pliegues que dibujar.
    const inner = Math.min(1, Math.max(0, (Math.abs(point[0]) - 0.04) * 12));
    const fold = corticalFold(point);
    return {
      fold: 1 - (1 - fold) * inner,
      height: (Math.pow(fold, 0.55) - 1) * 0.055 * inner,
    };
  };
  const leaves = (point: Vec3) => {
    const fold = Math.abs(Math.sin(point[1] * 44 + point[2] * 9));
    return { fold, height: (fold - 1) * 0.018 };
  };
  const stem = new CylinderGeometry(0.115, 0.065, 0.66, 28, 24);
  stem.deleteAttribute("uv");
  const position = stem.getAttribute("position");
  for (let at = 0; at < position.count; at += 1) {
    const y = position.getY(at);
    position.setXYZ(
      at,
      position.getX(at),
      y - 0.62,
      position.getZ(at) - 0.24 + y * 0.22,
    );
  }
  stem.setAttribute(
    "fold",
    new BufferAttribute(new Float32Array(position.count).fill(1), 1),
  );
  stem.computeVertexNormals();
  return [
    sculpt(58, cerebrumDistance, [0.33, 0.04, 0], cortex),
    sculpt(58, cerebrumDistance, [-0.33, 0.04, 0], cortex),
    sculpt(26, cerebellumDistance, [0, -0.46, -0.6], leaves),
    stem,
  ];
};

const nodeSize = (node: KnowledgeNode) =>
  (node.type === "course" || node.type === "folder" ? 0.115 : 0.092) +
  Math.min(0.06, Math.sqrt(node.degree) * 0.013);
/** Con muchas cosas a la vista cada una brilla menos: juntas encandilarían. */
const share = (count: number, power: number) =>
  Math.min(1, (60 / Math.max(count, 1)) ** power);

export const createBrainScene = (
  container: HTMLElement,
  events: BrainSceneEvents,
  /** Lugares guardados del mapa plano; `null` para el cerebro en 3D. */
  flat: ReadonlyMap<string, GraphPosition> | null,
): BrainScene => {
  const homeDirection = new Vector3(0.86, 0.24, 0.45).normalize();
  const calm =
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const canvas = document.createElement("canvas");
  const renderer = new WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  const labelLayer = document.createElement("div");
  labelLayer.className = "brain-labels";
  container.append(canvas, labelLayer);

  const scene = new Scene();
  scene.background = new Color("#060a13");
  const camera = new PerspectiveCamera(38, 1, 0.05, 120);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.minDistance = 0.9;
  controls.maxDistance = flat ? 60 : 7;
  controls.autoRotate = !calm && !flat;
  controls.autoRotateSpeed = 0.75;

  const composer = new EffectComposer(renderer);
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.36, 0.45, 0.12);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  const time = { value: calm ? 2 : 0 };
  const scale = { value: 1 };
  const bright = { value: new Color("#7fd0ff") };

  // --- El cerebro ---
  const hologram = lightMaterial(hologramVertex, hologramFragment, {
    time,
    deep: { value: new Color("#1d5fd0") },
    bright,
  });
  const brain = new Group();
  const parts = flat ? [] : brainParts();
  for (const part of parts) brain.add(new Mesh(part, hologram));
  const sparkPlaces: number[] = [];
  const sparkSeeds: number[] = [];
  for (const part of parts.slice(0, 3)) {
    const position = part.getAttribute("position");
    for (let at = 0; at < position.count; at += 13) {
      sparkPlaces.push(position.getX(at), position.getY(at), position.getZ(at));
      sparkSeeds.push((at * 0.61803) % 1);
    }
  }
  if (flat)
    for (let row = -30; row <= 30; row += 1)
      for (let column = -45; column <= 45; column += 1) {
        sparkPlaces.push(column * 0.32, row * 0.32, -0.4);
        sparkSeeds.push(Math.abs(row * 0.61803 + column * 0.41421) % 1);
      }
  const sparkGeometry = new BufferGeometry();
  sparkGeometry.setAttribute(
    "position",
    new BufferAttribute(new Float32Array(sparkPlaces), 3),
  );
  sparkGeometry.setAttribute(
    "seed",
    new BufferAttribute(new Float32Array(sparkSeeds), 1),
  );
  brain.add(
    new Points(
      sparkGeometry,
      lightMaterial(sparkVertex, sparkFragment, { time, scale, bright }),
    ),
  );
  scene.add(brain);

  // --- La base: dos anillos con marcas, como un instrumento ---
  const base = new Group();
  base.position.y = -1.08;
  const ringMaterial = new LineBasicMaterial({
    color: "#2f7fd6",
    transparent: true,
    opacity: 0.5,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const circle = (radius: number) =>
    new BufferGeometry().setFromPoints(
      Array.from(
        { length: 128 },
        (_, at) =>
          new Vector3(
            Math.cos((at / 128) * Math.PI * 2) * radius,
            0,
            Math.sin((at / 128) * Math.PI * 2) * radius,
          ),
      ),
    );
  const ticks = new BufferGeometry().setFromPoints(
    Array.from({ length: 90 }, (_, at) => {
      const angle = (at / 90) * Math.PI * 2;
      const outer = at % 9 ? 1.13 : 1.2;
      return [1.08, outer].map(
        (radius) =>
          new Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius),
      );
    }).flat(),
  );
  base.add(
    new LineLoop(circle(0.62), ringMaterial),
    new LineLoop(circle(1.08), ringMaterial),
    new LineSegments(ticks, ringMaterial),
  );
  if (!flat) scene.add(base);

  // --- El conocimiento ---
  const atlas = iconAtlas();
  const badgeGeometry = new BufferGeometry();
  const badges = new Points(
    badgeGeometry,
    new ShaderMaterial({
      vertexShader: badgeVertex,
      fragmentShader: badgeFragment,
      uniforms: { atlas: { value: atlas }, scale, spread: { value: 1 } },
    }),
  );
  const shine = { value: 1 };
  const halos = new Points(
    badgeGeometry,
    lightMaterial(badgeVertex, haloFragment, {
      time,
      scale,
      spread: { value: 2.6 },
      shine,
      colors: { value: nodeTypes.map((type) => new Color(nodeColors[type])) },
    }),
  );
  const synapseGeometry = new BufferGeometry();
  const screen = { value: new Vector2(1, 1) };
  const synapseMaterial = lightMaterial(synapseVertex, synapseFragment, {
    time,
    screen,
    // Dentro del holograma las conexiones necesitan más luz para verse.
    gain: { value: flat ? 1.15 : 2.1 },
  });
  synapseMaterial.side = DoubleSide;
  const synapses = new Mesh(synapseGeometry, synapseMaterial);
  const boltGeometry = new LineSegmentsGeometry();
  boltGeometry.setPositions(new Float32Array(boltSegments * 6));
  boltGeometry.setColors(new Float32Array(boltSegments * 6));
  const boltMaterial = new LineMaterial({
    linewidth: 2.4,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const bolts = new LineSegments2(boltGeometry, boltMaterial);
  for (const object of [halos, synapses, badges, bolts])
    object.frustumCulled = false;
  synapses.renderOrder = 1;
  halos.renderOrder = 2;
  bolts.renderOrder = 3;
  scene.add(synapses, halos, bolts);
  // Los íconos se dibujan al final, fuera del resplandor, para que se lean.
  const front = new Scene();
  front.add(badges);

  let graph: KnowledgeGraph = { nodes: [], edges: [] };
  let links: { from: number; to: number; isLink: boolean }[] = [];
  let places = new Map<string, Vec3>();
  let current = new Float32Array(0);
  let target = new Float32Array(0);
  let degreeOrder: number[] = [];
  let isMoving = false;
  let state: BrainSceneState = { selectedId: null, matches: null };
  let hovered = -1;
  let visited: Vector3 | null = null;
  let distanceGoal: number | null = null;
  let slide: Vector3 | null = null;

  const indexOf = (id: string | null) =>
    id ? graph.nodes.findIndex((node) => node.id === id) : -1;
  const focused = () => (hovered >= 0 ? hovered : indexOf(state.selectedId));

  const bend = new Vector3();
  /** Punto de la conexión: se curva hacia afuera, como una fibra. */
  const onLink = (link: { from: number; to: number }, t: number, out: Vec3) => {
    const a = link.from * 3;
    const b = link.to * 3;
    for (let axis = 0; axis < 3; axis += 1)
      out[axis] = current[a + axis]! * (1 - t) + current[b + axis]! * t;
    const span = Math.hypot(
      current[a]! - current[b]!,
      current[a + 1]! - current[b + 1]!,
      current[a + 2]! - current[b + 2]!,
    );
    bend.set(
      current[a]! + current[b]!,
      current[a + 1]! + current[b + 1]! + 0.12,
      current[a + 2]! + current[b + 2]!,
    );
    if (flat)
      bend.set(current[a + 1]! - current[b + 1]!, current[b]! - current[a]!, 0);
    if (bend.lengthSq() > 1e-6)
      bend
        .normalize()
        .multiplyScalar(span * (flat ? 0.28 : 0.42) * t * (1 - t));
    out[0] += bend.x;
    out[1] += bend.y;
    out[2] += bend.z;
  };

  const placeEverything = () => {
    const position = badgeGeometry.getAttribute("position") as BufferAttribute;
    position.needsUpdate = true;
    const lines = synapseGeometry.getAttribute("position") as BufferAttribute;
    const others = synapseGeometry.getAttribute("other") as BufferAttribute;
    const values = lines.array as Float32Array;
    const ahead = others.array as Float32Array;
    const start: Vec3 = [0, 0, 0];
    const end: Vec3 = [0, 0, 0];
    let at = 0;
    for (const link of links)
      for (let step = 0; step < curveSteps; step += 1) {
        onLink(link, step / curveSteps, start);
        onLink(link, (step + 1) / curveSteps, end);
        for (let corner = 0; corner < 4; corner += 1) {
          values.set(corner < 2 ? start : end, at);
          ahead.set(corner < 2 ? end : start, at);
          at += 3;
        }
      }
    lines.needsUpdate = true;
    others.needsUpdate = true;
  };

  const boltLight = new Color("#fff1c4");
  const activeTint = new Color("#ffc73d");
  const linkTint = new Color("#e0a63a");
  const quietTint = new Color("#3f86d8");

  const paint = () => {
    const focus = focused();
    const near = new Set<number>();
    if (focus >= 0)
      for (const { from, to } of links) {
        if (from === focus) near.add(to);
        if (to === focus) near.add(from);
      }
    const { matches } = state;
    const isLit = (at: number) =>
      matches
        ? matches.has(graph.nodes[at]!.id)
        : focus < 0 || at === focus || near.has(at);
    const selected = indexOf(state.selectedId);
    const light = badgeGeometry.getAttribute("light") as BufferAttribute;
    const mark = badgeGeometry.getAttribute("mark") as BufferAttribute;
    let lit = 0;
    graph.nodes.forEach((_, at) => {
      if (isLit(at)) lit += 1;
      light.setX(at, isLit(at) ? 1 : 0.12);
      mark.setX(at, at === selected || at === focus ? 1 : 0);
    });
    light.needsUpdate = true;
    mark.needsUpdate = true;
    shine.value = share(lit, 0.45);
    const calmLinks = share(links.length, 0.6);

    const linkLight = synapseGeometry.getAttribute("light") as BufferAttribute;
    const linkColor = synapseGeometry.getAttribute("tint") as BufferAttribute;
    links.forEach(({ from, to, isLink }, line) => {
      const active = focus >= 0 && (from === focus || to === focus);
      const tint = active ? activeTint : isLink ? linkTint : quietTint;
      const strength = active
        ? 1.5
        : calmLinks *
          (isLit(from) && isLit(to) && focus < 0
            ? isLink
              ? 0.95
              : 0.6
            : 0.08);
      for (let step = 0; step < curveSteps * 4; step += 1) {
        const at = line * curveSteps * 4 + step;
        linkLight.setX(at, strength);
        linkColor.setXYZ(at, tint.r, tint.g, tint.b);
      }
    });
    linkLight.needsUpdate = true;
    linkColor.needsUpdate = true;

    const important = matches
      ? degreeOrder.filter((at) => matches.has(graph.nodes[at]!.id))
      : focus >= 0
        ? [focus, ...degreeOrder.filter((at) => near.has(at))]
        : degreeOrder;
    const wanted = important.slice(0, maximumLabels);
    while (labelLayer.children.length < wanted.length)
      labelLayer.append(document.createElement("span"));
    [...labelLayer.children].forEach((element, slot) => {
      const label = element as HTMLElement;
      const at = wanted[slot];
      const node = at === undefined ? undefined : graph.nodes[at];
      label.hidden = !node;
      if (!node) return;
      const title =
        node.title.length > 30 ? `${node.title.slice(0, 29)}…` : node.title;
      label.textContent = node.type === "tag" ? `#${title}` : title;
      label.dataset.at = String(at);
      label.dataset.width = String(label.offsetWidth);
      label.classList.toggle("is-focus", at === focus);
    });
  };

  // --- Rayos ---
  type Bolt = { link: number; until: number; next: number };
  const boltPool: Bolt[] = Array.from({ length: boltCount }, (_, at) => ({
    link: -1,
    until: 0,
    next: 0.6 + at * 0.35,
  }));
  const strike = (now: number) => {
    const start = boltGeometry.getAttribute(
      "instanceStart",
    ) as InterleavedBufferAttribute;
    const tint = boltGeometry.getAttribute(
      "instanceColorStart",
    ) as InterleavedBufferAttribute;
    const values = start.data.array as Float32Array;
    const colors = tint.data.array as Float32Array;
    const focus = focused();
    const candidates =
      focus >= 0
        ? links.flatMap(({ from, to }, at) =>
            from === focus || to === focus ? [at] : [],
          )
        : [];
    boltPool.forEach((bolt, slot) => {
      if (now >= bolt.until && bolt.link >= 0) {
        bolt.link = -1;
        bolt.next = now + (focus >= 0 ? 0.12 : 0.5) + Math.random() * 1.1;
      }
      if (bolt.link < 0 && now >= bolt.next && links.length) {
        const pick = candidates.length
          ? candidates[Math.floor(Math.random() * candidates.length)]!
          : Math.floor(Math.random() * links.length);
        const isBusy = state.matches || (focus >= 0 && !candidates.length);
        if (!isBusy) {
          bolt.link = pick;
          bolt.until = now + 0.22 + Math.random() * 0.26;
        }
      }
      const link = links[bolt.link];
      const power = link ? 0.55 + Math.random() * 0.75 : 0;
      for (let strand = 0; strand < 2; strand += 1) {
        const previous: Vec3 = [0, 0, 0];
        const point: Vec3 = [0, 0, 0];
        if (link) onLink(link, 0, previous);
        for (let step = 0; step < boltSteps; step += 1) {
          const at = ((slot * 2 + strand) * boltSteps + step) * 6;
          if (link) {
            const t = (step + 1) / boltSteps;
            onLink(link, t, point);
            const shake = Math.sin(t * Math.PI) * (strand ? 0.085 : 0.05);
            for (let axis = 0; axis < 3; axis += 1)
              point[axis]! += (Math.random() - 0.5) * shake;
          }
          values.set(previous, at);
          values.set(point, at + 3);
          const glow = power * (strand ? 0.35 : 1);
          for (let channel = 0; channel < 6; channel += 3) {
            colors[at + channel] = boltLight.r * glow;
            colors[at + channel + 1] = boltLight.g * glow;
            colors[at + channel + 2] = boltLight.b * glow;
          }
          previous[0] = point[0];
          previous[1] = point[1];
          previous[2] = point[2];
        }
      }
    });
    start.data.needsUpdate = true;
    tint.data.needsUpdate = true;
  };

  // --- Cámara y selección ---
  const projected = new Vector3();
  const toScreen = (at: number) => {
    projected
      .set(current[at * 3]!, current[at * 3 + 1]!, current[at * 3 + 2]!)
      .project(camera);
    return {
      x: ((projected.x + 1) / 2) * container.clientWidth,
      y: ((1 - projected.y) / 2) * container.clientHeight,
      away: camera.position.distanceTo(
        new Vector3(current[at * 3], current[at * 3 + 1], current[at * 3 + 2]),
      ),
      visible: projected.z < 1,
    };
  };
  /** Cuánto se achican los íconos para caber todos dentro del cerebro. */
  let crowd = 1;
  const badgePixels = (at: number, away: number) =>
    (nodeSize(graph.nodes[at]!) * crowd * scale.value) /
    renderer.getPixelRatio() /
    away;
  const nodeAt = (event: PointerEvent | MouseEvent): number => {
    const box = canvas.getBoundingClientRect();
    const x = event.clientX - box.left;
    const y = event.clientY - box.top;
    let found = -1;
    let closest = Infinity;
    graph.nodes.forEach((_, at) => {
      const place = toScreen(at);
      if (!place.visible || place.away > closest) return;
      const reach = Math.max(11, badgePixels(at, place.away) / 2);
      if (Math.hypot(place.x - x, place.y - y) > reach) return;
      found = at;
      closest = place.away;
    });
    return found;
  };

  /** Punto del mapa plano que queda bajo el cursor. */
  const onPlane = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    projected
      .set(
        ((event.clientX - box.left) / box.width) * 2 - 1,
        1 - ((event.clientY - box.top) / box.height) * 2,
        0.5,
      )
      .unproject(camera)
      .sub(camera.position);
    const reach = -camera.position.z / projected.z;
    return [
      camera.position.x + projected.x * reach,
      camera.position.y + projected.y * reach,
    ] as const;
  };
  const savePositions = () =>
    events.onSettled(
      graph.nodes.map(({ id }, at) => ({
        nodeId: id,
        x: target[at * 3]! * flatScale,
        y: -target[at * 3 + 1]! * flatScale,
      })),
    );

  let press: { x: number; y: number; at: number; moved: boolean } | null = null;
  let resumeAt = 0;
  const onDown = (event: PointerEvent) => {
    press = {
      x: event.clientX,
      y: event.clientY,
      at: nodeAt(event),
      moved: false,
    };
    if (flat && press.at >= 0) controls.enabled = false;
    visited = null;
    distanceGoal = null;
    slide = null;
    controls.autoRotate = false;
  };
  const onMove = (event: PointerEvent) => {
    if (
      press &&
      Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4
    )
      press.moved = true;
    if (event.buttons) {
      if (flat && press?.moved) {
        isFitted = false;
        const node = graph.nodes[press.at];
        if (node) {
          const [x, y] = onPlane(event);
          target.set([x, y, 0], press.at * 3);
          current.set([x, y, 0], press.at * 3);
          places.set(node.id, [x, y, 0]);
          placeEverything();
        }
      }
      return;
    }
    const at = nodeAt(event);
    canvas.style.cursor = at >= 0 ? "pointer" : "grab";
    if (at === hovered) return;
    hovered = at;
    paint();
  };
  const onUp = () => {
    resumeAt = performance.now() + 5000;
    controls.enabled = true;
    if (press && !press.moved)
      events.onSelect(graph.nodes[press.at]?.id ?? null);
    else if (flat && press && press.at >= 0) savePositions();
    press = null;
  };
  const onLeave = () => {
    if (hovered < 0) return;
    hovered = -1;
    paint();
  };
  const onDouble = (event: MouseEvent) => {
    const node = graph.nodes[nodeAt(event)];
    if (node) events.onOpen(node.id);
  };
  const onWheel = () => {
    isFitted = false;
    distanceGoal = null;
  };
  const onLost = (event: Event) => {
    event.preventDefault();
    events.onFailure();
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("dblclick", onDouble);
  canvas.addEventListener("wheel", onWheel, { passive: true });
  canvas.addEventListener("webglcontextlost", onLost);

  let isFitted = true;
  /** Centro de lo que se mira: el cerebro, o el medio del mapa plano. */
  const middle = new Vector3();
  if (flat) {
    controls.enableRotate = false;
    controls.enablePan = true;
    controls.mouseButtons.LEFT = MOUSE.PAN;
    controls.touches.ONE = TOUCH.PAN;
    homeDirection.set(0, 0, 1);
  }
  camera.position.copy(homeDirection);
  const fittingDistance = () => {
    const half = Math.tan((camera.fov * Math.PI) / 360);
    if (flat) {
      const reach: [number, number] = [0.8, 0.6];
      for (let at = 0; at < target.length; at += 3) {
        reach[0] = Math.max(reach[0], Math.abs(target[at]! - middle.x) + 0.35);
        reach[1] = Math.max(
          reach[1],
          Math.abs(target[at + 1]! - middle.y) + 0.32,
        );
      }
      return Math.min(
        controls.maxDistance,
        Math.max(2.2, reach[1] / half, reach[0] / (half * camera.aspect)),
      );
    }
    return Math.min(
      controls.maxDistance,
      0.35 + Math.max(1.08 / half, 1.14 / (half * camera.aspect)),
    );
  };
  const lookFromHome = () => {
    controls.target.copy(middle);
    camera.position
      .copy(flat ? homeDirection : camera.position.normalize())
      .multiplyScalar(fittingDistance())
      .add(middle);
    controls.update();
    camera.updateMatrixWorld();
  };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = container;
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    renderer.setSize(width, height);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    screen.value.set(width, height);
    // Hasta que alguien lo mueva, el cerebro se mantiene entero en la ventana.
    if (isFitted) lookFromHome();
    scale.value =
      (height * renderer.getPixelRatio()) /
      (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  resize();

  let frame = 0;
  let previousTime = performance.now();
  let boltTime = 0;
  const direction = new Vector3();
  const animate = (now: number) => {
    frame = requestAnimationFrame(animate);
    const delta = Math.min(0.05, (now - previousTime) / 1000);
    previousTime = now;
    if (!calm) {
      time.value += delta;
      base.rotation.y -= delta * 0.08;
    }

    if (isMoving) {
      const step = calm ? 1 : 1 - Math.exp(-delta * 4.5);
      let rest = 0;
      for (let at = 0; at < current.length; at += 1) {
        const gap = target[at]! - current[at]!;
        current[at]! += gap * step;
        rest = Math.max(rest, Math.abs(gap));
      }
      if (rest < 0.0008) {
        current.set(target);
        isMoving = false;
      }
      placeEverything();
    }

    if (visited || distanceGoal !== null) {
      const ease = calm ? 1 : 1 - Math.exp(-delta * 4);
      direction.copy(camera.position).sub(controls.target);
      const distance = direction.length();
      direction.normalize();
      if (visited) direction.lerp(visited, ease).normalize();
      const next =
        distanceGoal === null
          ? distance
          : distance + (distanceGoal - distance) * ease;
      camera.position.copy(direction).multiplyScalar(next).add(controls.target);
      if (visited && direction.distanceTo(visited) < 0.004) visited = null;
      if (distanceGoal !== null && Math.abs(next - distanceGoal) < 0.004)
        distanceGoal = null;
    }
    if (
      !calm &&
      !controls.autoRotate &&
      !flat &&
      resumeAt &&
      now > resumeAt &&
      !state.selectedId &&
      hovered < 0
    )
      controls.autoRotate = true;
    controls.update(delta);

    if (!calm && time.value - boltTime > 0.045) {
      boltTime = time.value;
      strike(time.value);
    }

    if (slide) {
      const step = calm ? 1 : 1 - Math.exp(-delta * 5);
      projected.copy(slide).sub(controls.target).multiplyScalar(step);
      controls.target.add(projected);
      camera.position.add(projected);
      if (projected.length() < 0.0005) slide = null;
    }

    const taken: [number, number, number][] = [];
    for (const element of labelLayer.children) {
      const label = element as HTMLElement;
      if (label.hidden) continue;
      const at = Number(label.dataset.at);
      const place = toScreen(at);
      const depth = place.away - camera.position.distanceTo(controls.target);
      const fade = flat
        ? 1
        : Math.min(1, Math.max(0.12, 1 - (depth + 0.1) * 1.3));
      const top = place.y + badgePixels(at, place.away) / 2 + 3;
      const half = Number(label.dataset.width) / 2;
      // Un nombre no se escribe encima de otro más importante.
      const isCovered = taken.some(
        ([x, y, other]) =>
          Math.abs(x - place.x) < half + other + 4 && Math.abs(y - top) < 17,
      );
      if (!isCovered) taken.push([place.x, top, half]);
      label.style.opacity = isCovered
        ? "0"
        : label.classList.contains("is-focus")
          ? "1"
          : fade.toFixed(2);
      label.style.zIndex = String(1000 - Math.round(place.away * 100));
      label.style.transform = `translate(${place.x.toFixed(1)}px, ${top.toFixed(1)}px) translateX(-50%)`;
    }
    composer.render(delta);
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(front, camera);
    renderer.autoClear = true;
  };
  frame = requestAnimationFrame(animate);

  return {
    setGraph: (next) => {
      const before = new Map(
        graph.nodes.map((node, at) => [
          node.id,
          current.slice(at * 3, at * 3 + 3),
        ]),
      );
      const isFirst = !graph.nodes.length;
      graph = next;
      hovered = -1;
      const saved = new Map(
        [...places].map(([id, [x, y]]) => [
          id,
          { x: x * flatScale, y: -y * flatScale },
        ]),
      );
      const layout = flat
        ? new Map(
            settleLayout(graph, new Map([...flat, ...saved])).map(
              ({ nodeId, x, y }): [string, Vec3] => [
                nodeId,
                [x / flatScale, -y / flatScale, 0],
              ],
            ),
          )
        : layoutBrain(graph, places);
      places = new Map([...places, ...layout]);
      const index = new Map(graph.nodes.map((node, at) => [node.id, at]));
      links = graph.edges.flatMap(({ source, target: end, type }) => {
        const from = index.get(source);
        const to = index.get(end);
        return from === undefined || to === undefined
          ? []
          : [{ from, to, isLink: type === "links_to" }];
      });
      const count = graph.nodes.length;
      crowd = flat ? 1 : share(count, 1 / 3);
      degreeOrder = graph.nodes
        .map((_, at) => at)
        .sort((a, b) => graph.nodes[b]!.degree - graph.nodes[a]!.degree);
      target = new Float32Array(count * 3);
      current = new Float32Array(count * 3);
      const sizes = new Float32Array(count);
      const kinds = new Float32Array(count);
      graph.nodes.forEach((node, at) => {
        const place = layout.get(node.id)!;
        target.set(place, at * 3);
        // Al abrir, las ideas nacen del centro; después, cada una en su lugar.
        const start = before.get(node.id);
        if (start) current.set(start, at * 3);
        else
          current.set(
            isFirst ? place.map((value) => value * 0.25) : place,
            at * 3,
          );
        sizes[at] = nodeSize(node) * crowd;
        kinds[at] = nodeTypes.indexOf(node.type);
      });
      const attribute = (values: Float32Array, size: number) =>
        new BufferAttribute(values, size).setUsage(DynamicDrawUsage);
      badgeGeometry.dispose();
      badgeGeometry.setAttribute("position", attribute(current, 3));
      badgeGeometry.setAttribute("size", attribute(sizes, 1));
      badgeGeometry.setAttribute("kind", attribute(kinds, 1));
      badgeGeometry.setAttribute(
        "light",
        attribute(new Float32Array(count), 1),
      );
      badgeGeometry.setAttribute("mark", attribute(new Float32Array(count), 1));
      const vertices = links.length * curveSteps * 4;
      const along = new Float32Array(vertices);
      const seeds = new Float32Array(vertices);
      const sides = new Float32Array(vertices);
      for (let at = 0; at < vertices; at += 1) {
        const local = at % (curveSteps * 4);
        const corner = local % 4;
        along[at] = (Math.floor(local / 4) + (corner < 2 ? 0 : 1)) / curveSteps;
        seeds[at] = (Math.floor(at / (curveSteps * 4)) * 0.61803) % 1;
        sides[at] = (corner % 2 ? -1 : 1) * (corner < 2 ? 1 : 2);
      }
      const triangles = new Uint32Array((vertices / 4) * 6);
      for (let at = 0; at < vertices / 4; at += 1)
        triangles.set(
          [0, 1, 2, 2, 1, 3].map((corner) => at * 4 + corner),
          at * 6,
        );
      synapseGeometry.dispose();
      synapseGeometry.setAttribute(
        "position",
        attribute(new Float32Array(vertices * 3), 3),
      );
      synapseGeometry.setIndex(new BufferAttribute(triangles, 1));
      synapseGeometry.setAttribute(
        "other",
        attribute(new Float32Array(vertices * 3), 3),
      );
      synapseGeometry.setAttribute("side", attribute(sides, 1));
      synapseGeometry.setAttribute("along", attribute(along, 1));
      synapseGeometry.setAttribute("seed", attribute(seeds, 1));
      synapseGeometry.setAttribute(
        "light",
        attribute(new Float32Array(vertices), 1),
      );
      synapseGeometry.setAttribute(
        "tint",
        attribute(new Float32Array(vertices * 3), 3),
      );
      for (const bolt of boltPool) bolt.link = -1;
      if (flat) {
        const edge = (axis: number, pick: (...values: number[]) => number) =>
          graph.nodes.reduce(
            (found, _, at) => pick(found, target[at * 3 + axis]!),
            target[axis] ?? 0,
          );
        middle.set(
          (edge(0, Math.min) + edge(0, Math.max)) / 2,
          (edge(1, Math.min) + edge(1, Math.max)) / 2,
          0,
        );
        if (isFitted) lookFromHome();
        savePositions();
      }
      isMoving = true;
      placeEverything();
      paint();
    },
    setState: (next) => {
      const isNewSelection =
        next.selectedId && next.selectedId !== state.selectedId;
      state = next;
      const place = places.get(next.selectedId ?? "");
      if (isNewSelection && place && flat) {
        // Solo se mueve si lo elegido quedó fuera de la vista.
        projected.set(...place).project(camera);
        if (Math.max(Math.abs(projected.x), Math.abs(projected.y)) > 0.82) {
          isFitted = false;
          slide = new Vector3(...place);
        }
      } else if (isNewSelection && place) {
        // Gira hasta dejar lo elegido al frente.
        visited = new Vector3(...place).normalize();
        visited.y = Math.min(0.32, Math.max(-0.1, visited.y));
        visited.normalize();
        controls.autoRotate = false;
      }
      if (!next.selectedId) resumeAt = performance.now() + 5000;
      paint();
    },
    zoomBy: (factor) => {
      isFitted = false;
      distanceGoal = Math.min(
        controls.maxDistance,
        Math.max(
          controls.minDistance,
          (distanceGoal ?? camera.position.distanceTo(controls.target)) /
            factor,
        ),
      );
    },
    fit: () => {
      isFitted = true;
      visited = homeDirection.clone();
      slide = middle.clone();
      distanceGoal = fittingDistance();
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      canvas.removeEventListener("webglcontextlost", onLost);
      controls.dispose();
      scene.traverse((object) => {
        if (
          object instanceof Mesh ||
          object instanceof Points ||
          object instanceof LineSegments ||
          object instanceof LineLoop
        ) {
          (object.geometry as BufferGeometry).dispose();
          for (const material of [object.material].flat()) material.dispose();
        }
      });
      badgeGeometry.dispose();
      badges.material.dispose();
      atlas.dispose();
      composer.passes.forEach((pass) => pass.dispose());
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
      labelLayer.remove();
    },
  };
};
