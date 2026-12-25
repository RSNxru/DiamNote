import type { KnowledgeGraph } from "@/domain/entities/knowledge-graph";

/** Ejes: x hacia los lados, y hacia arriba y z hacia la frente. */
export type Vec3 = [x: number, y: number, z: number];

const length = (x: number, y: number, z: number) =>
  Math.sqrt(x * x + y * y + z * z);

/** Distancia aproximada a un elipsoide: negativa adentro, positiva afuera. */
const ellipsoid = (
  [x, y, z]: Vec3,
  [cx, cy, cz]: Vec3,
  [rx, ry, rz]: Vec3,
): number => {
  const dx = x - cx;
  const dy = y - cy;
  const dz = z - cz;
  const near = length(dx / rx, dy / ry, dz / rz);
  const slope = length(dx / (rx * rx), dy / (ry * ry), dz / (rz * rz));
  return slope ? (near * (near - 1)) / slope : -Math.min(rx, ry, rz);
};

const blend = (a: number, b: number, softness: number): number => {
  const mix = Math.max(softness - Math.abs(a - b), 0) / softness;
  return Math.min(a, b) - mix * mix * softness * 0.25;
};

/** Hemisferios con sus lóbulos, separados por la fisura del medio. */
export const cerebrumDistance = ([x, y, z]: Vec3): number => {
  const point: Vec3 = [Math.abs(x), y, z];
  let distance = ellipsoid(point, [0.33, 0.16, -0.08], [0.42, 0.54, 0.86]);
  distance = blend(
    distance,
    ellipsoid(point, [0.3, 0.08, 0.42], [0.34, 0.4, 0.55]),
    0.16,
  );
  distance = blend(
    distance,
    ellipsoid(point, [0.5, -0.3, 0.12], [0.24, 0.22, 0.54]),
    0.1,
  );
  // El borde de la fisura se redondea: un corte recto se vería dentado.
  return -blend(-distance, point[0] - 0.02, 0.09);
};

export const cerebellumDistance = (point: Vec3): number =>
  ellipsoid(
    [Math.abs(point[0]), point[1], point[2]],
    [0.2, -0.46, -0.6],
    [0.32, 0.22, 0.3],
  );

/** 0 en el fondo de un surco y 1 en lo alto de un pliegue. */
export const corticalFold = ([x, y, z]: Vec3): number => {
  const side = Math.abs(x);
  const wave =
    Math.sin(side * 7.5 + 1.9 * Math.sin(z * 6.1 + 1.1) + y * 2) +
    Math.sin(y * 9.4 + 2.1 * Math.sin(side * 5.6 + z * 5.2)) +
    Math.sin(z * 9.8 + 1.9 * Math.sin(y * 7.3 + 0.4));
  return Math.abs(Math.sin(wave * 2.1 + 0.5));
};

/** Dónde corta la superficie un rayo que sale del centro hacia afuera. */
export const surfacePoint = (
  distance: (point: Vec3) => number,
  center: Vec3,
  direction: Vec3,
): Vec3 => {
  const at = (step: number): Vec3 => [
    center[0] + direction[0] * step,
    center[1] + direction[1] * step,
    center[2] + direction[2] * step,
  ];
  let outside = 1.6;
  while (outside > 0.05 && distance(at(outside)) > 0) outside -= 0.05;
  let inside = outside;
  outside += 0.05;
  for (let step = 0; step < 9; step += 1) {
    const middle = (inside + outside) / 2;
    if (distance(at(middle)) > 0) outside = middle;
    else inside = middle;
  }
  return at(inside);
};

const hash = (text: string): number => {
  let value = 2166136261;
  for (let index = 0; index < text.length; index += 1)
    value = Math.imul(value ^ text.charCodeAt(index), 16777619);
  value ^= value >>> 15;
  value = Math.imul(value, 2246822507);
  return (value ^ (value >>> 13)) >>> 0;
};
const fraction = (text: string) => hash(text) / 4294967296;

const margin = 0.1;
const isInside = (point: Vec3) => cerebrumDistance(point) < -margin;

/** Lleva un punto al interior acercándolo al centro de su hemisferio. */
const keepInside = (point: Vec3): void => {
  const center = point[0] < 0 ? -0.33 : 0.33;
  for (let step = 0; step < 40 && !isInside(point); step += 1) {
    point[0] += (center - point[0]) * 0.08;
    point[1] += (0.14 - point[1]) * 0.08;
    point[2] += (0.02 - point[2]) * 0.08;
  }
};

/**
 * Reparte el conocimiento dentro del cerebro: lo conectado queda cerca y todo lo
 * demás se separa. El mismo contenido da siempre el mismo resultado.
 */
export const layoutBrain = (
  graph: KnowledgeGraph,
  known: ReadonlyMap<string, Vec3> = new Map(),
): Map<string, Vec3> => {
  const count = graph.nodes.length;
  const index = new Map(graph.nodes.map((node, at) => [node.id, at]));
  const points = graph.nodes.map(({ id }): Vec3 => {
    const previous = known.get(id);
    if (previous) return [...previous];
    const point: Vec3 = [
      (fraction(`${id}x`) - 0.5) * 1.5,
      (fraction(`${id}y`) - 0.4) * 1.1,
      (fraction(`${id}z`) - 0.5) * 1.8,
    ];
    keepInside(point);
    return point;
  });
  const links = graph.edges.flatMap(({ source, target, type }) => {
    const from = index.get(source);
    const to = index.get(target);
    return from === undefined || to === undefined
      ? []
      : [{ from, to, strength: type === "links_to" ? 0.09 : 0.055 }];
  });
  const isKnown = graph.nodes.every(({ id }) => known.has(id));
  // Con miles de notas se dan menos vueltas para no congelar la ventana.
  const rounds = isKnown ? 0 : Math.round(Math.min(220, 3e7 / (count * count)));
  const spacing = 0.95 / Math.cbrt(Math.max(count, 1));
  const push = points.map((): Vec3 => [0, 0, 0]);
  for (let round = 0; round < rounds; round += 1) {
    const heat = 1 - round / rounds;
    for (const force of push) force.fill(0);
    for (let a = 0; a < count; a += 1)
      for (let b = a + 1; b < count; b += 1) {
        const from = points[a]!;
        const to = points[b]!;
        const x = to[0] - from[0];
        const y = to[1] - from[1];
        const z = to[2] - from[2];
        const squared = x * x + y * y + z * z + 1e-4;
        const force = (spacing * spacing * 0.075) / squared;
        const first = push[a]!;
        const second = push[b]!;
        first[0] -= x * force;
        first[1] -= y * force;
        first[2] -= z * force;
        second[0] += x * force;
        second[1] += y * force;
        second[2] += z * force;
      }
    for (const { from, to, strength } of links)
      for (let axis = 0; axis < 3; axis += 1) {
        const pull = (points[to]![axis]! - points[from]![axis]!) * strength;
        push[from]![axis]! += pull;
        push[to]![axis]! -= pull;
      }
    points.forEach((point, at) => {
      const force = push[at]!;
      const size = length(...force);
      const limit = size ? (Math.min(size, 0.09) / size) * (0.2 + heat) : 0;
      point[0] += force[0] * limit;
      point[1] += force[1] * limit;
      point[2] += force[2] * limit;
      keepInside(point);
    });
  }
  return new Map(graph.nodes.map(({ id }, at) => [id, points[at]!]));
};
