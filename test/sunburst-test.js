import assert from "assert";
import {readFileSync} from "fs";
import {hierarchy, sunburst} from "../src/index.js";

const simple = JSON.parse(readFileSync("./test/data/simple.json"));

function defaultValue(d) {
  return d.value;
}

function box(node) {
  return {
    x0: node.x0,
    y0: node.y0,
    x1: node.x1,
    y1: node.y1
  };
}

it("sunburst() has the expected defaults", () => {
  const s = sunburst();
  assert.strictEqual(s.angle(), 2 * Math.PI);
  assert.strictEqual(s.radius(), 1);
  assert.strictEqual(s.padding(), 0);
  assert.strictEqual(s.round(), false);
});

it("sunburst.angle(angle) coerces the specified angle to a number", () => {
  const s = sunburst().angle("4");
  assert.strictEqual(s.angle(), 4);
});

it("sunburst.radius(radius) coerces the specified radius to a number", () => {
  const s = sunburst().radius("42");
  assert.strictEqual(s.radius(), 42);
});

it("sunburst.round(round) coerces the specified round to boolean", () => {
  const s = sunburst().round("yes");
  assert.strictEqual(s.round(), true);
});

it("sunburst(root) maps sibling weights to angles and depth to rings", () => {
  const s = sunburst().angle(15).radius(3);
  const root = s(hierarchy(simple).sum(defaultValue));
  assert.deepStrictEqual(root.descendants().map(box), [
    {x0:  0, x1: 15, y0: 0, y1: 1}, // root: centered, one ring deep
    {x0:  0, x1:  6, y0: 1, y1: 2}, // value 6 of 15
    {x0:  6, x1: 15, y0: 1, y1: 2}, // value 9 of 15
    {x0:  0, x1:  1, y0: 2, y1: 3}, // value 1 of 6
    {x0:  1, x1:  3, y0: 2, y1: 3}, // value 2 of 6
    {x0:  3, x1:  6, y0: 2, y1: 3}, // value 3 of 6
    {x0:  6, x1: 10, y0: 2, y1: 3}, // value 4 of 9
    {x0: 10, x1: 13, y0: 2, y1: 3}, // value 3 of 9
    {x0: 13, x1: 15, y0: 2, y1: 3}  // value 2 of 9
  ]);
});

it("sunburst(root) spans the full angle by default", () => {
  const s = sunburst();
  const root = s(hierarchy(simple).sum(defaultValue));
  assert.strictEqual(root.x0, 0);
  assert.strictEqual(root.x1, 2 * Math.PI);
  assert.strictEqual(root.y0, 0);
  assert.strictEqual(root.y1, 1 / 3);
});

it("sunburst(root) gives zero-value nodes a zero-width angle without NaN", () => {
  const s = sunburst().angle(2).radius(3);
  const root = s(hierarchy({
    children: [
      {value: 0},
      {value: 2},
      {children: [
        {value: 0},
        {value: 0}
      ]}
    ]
  }).sum(defaultValue));
  const nodes = root.descendants();
  for (const node of nodes) {
    for (const k of ["x0", "y0", "x1", "y1"]) {
      assert.ok(Number.isFinite(node[k]), `expected finite ${k}, got ${node[k]}`);
    }
  }
  assert.deepStrictEqual(nodes.map(box), [
    {x0: 0, x1: 2, y0: 0, y1: 1},
    {x0: 0, x1: 0, y0: 1, y1: 2},
    {x0: 0, x1: 2, y0: 1, y1: 2},
    {x0: 2, x1: 2, y0: 1, y1: 2},
    {x0: 2, x1: 2, y0: 2, y1: 3},
    {x0: 2, x1: 2, y0: 2, y1: 3}
  ]);
});

it("sunburst(root) observes the specified padding", () => {
  const s = sunburst().angle(15).radius(3).padding(0.5);
  const root = s(hierarchy(simple).sum(defaultValue));
  assert.strictEqual(s.padding(), 0.5);
  assert.deepStrictEqual(root.descendants().map(box), [
    {x0:  0, x1: 14.5, y0: 0, y1: 0.5},
    {x0:  0, x1:  5.5, y0: 1, y1: 1.5},
    {x0:  6, x1: 14.5, y0: 1, y1: 1.5},
    {x0:  0, x1:  0.5, y0: 2, y1: 2.5},
    {x0:  1, x1:  2.5, y0: 2, y1: 2.5},
    {x0:  3, x1:  5.5, y0: 2, y1: 2.5},
    {x0:  6, x1:  9.5, y0: 2, y1: 2.5},
    {x0: 10, x1: 12.5, y0: 2, y1: 2.5},
    {x0: 13, x1: 14.5, y0: 2, y1: 2.5}
  ]);
});

it("sunburst.round(true) produces integer boundaries that remain tileable", () => {
  const s = sunburst().angle(10).radius(10).round(true);
  const root = s(hierarchy(simple).sum(defaultValue));
  for (const node of root.descendants()) {
    for (const k of ["x0", "y0", "x1", "y1"]) {
      assert.strictEqual(node[k], Math.round(node[k]));
    }
  }
  assertTiles(root);
});

it("sunburst(root) remains tileable for fractional angles and radii", () => {
  const s = sunburst().angle(7).radius(5);
  const root = s(hierarchy(simple).sum(defaultValue));
  assertTiles(root);
});

function assertTiles(root) {
  root.each((node) => {
    if (!node.children) return;
    let x = node.x0;
    for (const child of node.children) {
      assert.strictEqual(child.x0, x); // contiguous: no gaps or overlaps
      assert.strictEqual(child.y0, node.y1); // children start on the parent’s outer ring
      x = child.x1;
    }
    assert.ok(Math.abs(x - node.x1) < 1e-9 || x === node.x1);
  });
}
