import { describe, expect, it } from "vitest";
import {
  cerebellumDistance,
  cerebrumDistance,
  corticalFold,
  layoutBrain,
  surfacePoint,
  type Vec3,
} from "@/application/brain-layout";
import { settleLayout } from "@/application/graph-layout";
import type { KnowledgeGraph } from "@/domain/entities/knowledge-graph";

const graphOf = (count: number, pairs: [number, number][]): KnowledgeGraph => ({
  nodes: Array.from({ length: count }, (_, at) => ({
    id: `note:${at}`,
    entityId: String(at),
    type: "note",
    title: `Nota ${at}`,
    degree: pairs.filter((pair) => pair.includes(at)).length,
  })),
  edges: pairs.map(([from, to]) => ({
    source: `note:${from}`,
    target: `note:${to}`,
    type: "links_to",
  })),
});
const between = (a: readonly number[], b: readonly number[]) =>
  Math.hypot(...a.map((value, at) => value - b[at]!));

/** Dos grupos de diez notas, unidas en cadena y sin contacto entre grupos. */
const groups = graphOf(
  20,
  [0, 10].flatMap((start) =>
    Array.from({ length: 9 }, (_, at): [number, number] => [
      start + at,
      start + at + 1,
    ]),
  ),
);

describe("layoutBrain", () => {
  it("keeps every node inside the brain, even with hundreds of them", () => {
    for (const graph of [groups, graphOf(400, [])])
      for (const point of layoutBrain(graph).values())
        expect(cerebrumDistance(point)).toBeLessThan(0);
  });

  it("gives the same brain for the same notes", () => {
    expect([...layoutBrain(groups)]).toEqual([...layoutBrain(groups)]);
  });

  it("puts connected notes closer than unrelated ones", () => {
    const places = layoutBrain(groups);
    const at = (index: number) => places.get(`note:${index}`)!;
    const linked = groups.edges.map(({ source, target }) =>
      between(places.get(source)!, places.get(target)!),
    );
    const unrelated = Array.from({ length: 10 }, (_, a) =>
      Array.from({ length: 10 }, (_, b) => between(at(a), at(b + 10))),
    ).flat();
    const mean = (values: number[]) =>
      values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean(linked)).toBeLessThan(mean(unrelated) * 0.8);
    expect(Math.min(...linked, ...unrelated)).toBeGreaterThan(0.02);
  });

  it("does not move what is already in place", () => {
    const places = layoutBrain(groups);
    expect([...layoutBrain(groups, places)]).toEqual([...places]);
    expect(layoutBrain({ nodes: [], edges: [] }).size).toBe(0);
  });
});

describe("brain shape", () => {
  it("has two equal hemispheres with a gap between them", () => {
    const side: Vec3 = [0.35, 0.2, -0.1];
    const mirrored: Vec3 = [-0.35, 0.2, -0.1];
    expect(cerebrumDistance(side)).toBeLessThan(0);
    expect(cerebrumDistance(mirrored)).toBe(cerebrumDistance(side));
    expect(corticalFold(mirrored)).toBe(corticalFold(side));
    expect(cerebrumDistance([0, 0.4, 0])).toBeGreaterThan(0);
  });

  it("finds the surface from the inside", () => {
    const point = surfacePoint(cerebrumDistance, [0.33, 0.04, 0], [0, 1, 0]);
    expect(Math.abs(cerebrumDistance(point))).toBeLessThan(0.01);
    expect(cerebellumDistance([0.2, -0.46, -0.6])).toBeLessThan(0);
  });
});

describe("settleLayout", () => {
  it("separates the flat map and respects saved places", () => {
    const first = settleLayout(groups, new Map());
    expect(first).toHaveLength(20);
    for (const { x, y } of first) expect(Number.isFinite(x + y)).toBe(true);
    const closest = first.flatMap((a, at) =>
      first.slice(at + 1).map((b) => between([a.x, a.y], [b.x, b.y])),
    );
    expect(Math.min(...closest)).toBeGreaterThan(20);
    const again = settleLayout(
      groups,
      new Map(first.map((place) => [place.nodeId, place])),
    );
    again.forEach((place, at) =>
      expect(
        between([place.x, place.y], [first[at]!.x, first[at]!.y]),
      ).toBeLessThan(1),
    );
  });
});
