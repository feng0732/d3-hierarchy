import assert from "assert";
import {hierarchy, treemap, treemapResquarify} from "../../src/index.js";

// Cross-frame row-stability tests for the squarified treemap: treemapResquarify
// reuses the rows recorded on parent._squarify across frames (stable layout for
// continuous edits), while a fresh layout regroups the rows (required when
// leaves are added or weights change substantially).

const WIDTH = 6;
const HEIGHT = 4;
const TOTAL_AREA = WIDTH * HEIGHT;
const EPS = 1e-9;

function makeRoot(values) {
  return hierarchy({children: values.map((value, i) => ({name: `L${i}`, value}))})
      .sum(d => d.value);
}

function layout(root, tile, size) {
  return treemap().tile(tile || treemapResquarify).size(size || [WIDTH, HEIGHT])(root);
}

// The row structure recorded by treemapResquarify, as arrays of leaf names.
function rowNames(root) {
  return root._squarify.map(row => row.children.map(d => d.data.name));
}

function area(d) {
  return (d.x1 - d.x0) * (d.y1 - d.y0);
}

// Sorted pairs of leaves whose rectangles share a boundary segment of
// positive length (touching at a point does not count).
function adjacency(leaves) {
  const pairs = [];
  for (let i = 0; i < leaves.length; ++i) {
    for (let j = i + 1; j < leaves.length; ++j) {
      const a = leaves[i], b = leaves[j];
      const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if ((overlapX > EPS && (Math.abs(a.y1 - b.y0) < EPS || Math.abs(b.y1 - a.y0) < EPS))
          || (overlapY > EPS && (Math.abs(a.x1 - b.x0) < EPS || Math.abs(b.x1 - a.x0) < EPS))) {
        pairs.push(`${a.data.name}:${b.data.name}`);
      }
    }
  }
  return pairs.sort();
}

// The leaf areas must exactly partition the root rectangle, and each leaf
// area must be proportional to its value.
function assertAreasConserved(root, totalArea) {
  const leaves = root.leaves();
  const total = leaves.reduce((sum, d) => sum + area(d), 0);
  assert.ok(Math.abs(total - totalArea) < 1e-6, `total leaf area ${total} != ${totalArea}`);
  for (const leaf of leaves) {
    const expected = leaf.value / root.value * totalArea;
    assert.ok(Math.abs(area(leaf) - expected) < 1e-6,
        `leaf ${leaf.data.name} area ${area(leaf)} != expected ${expected}`);
  }
}

function assertVisible(leaf) {
  assert.ok(leaf.x1 > leaf.x0 && leaf.y1 > leaf.y0,
      `leaf ${leaf.data.name} is not visible: [${leaf.x0}, ${leaf.y0}] - [${leaf.x1}, ${leaf.y1}]`);
}

it("treemapResquarify reuses rows across continuous small weight edits, preserving adjacency and area", () => {
  const root = makeRoot([6, 6, 4, 3, 2, 2, 1]);
  layout(root);
  const rows1 = rowNames(root);
  const adjacency1 = adjacency(root.leaves());
  assertAreasConserved(root, TOTAL_AREA);

  // A continuous edit: one leaf grows slightly between frames.
  root.leaves()[2].data.value = 4.5;
  root.sum(d => d.value);
  layout(root);

  // The row structure and the adjacency relations are unchanged…
  assert.deepStrictEqual(rowNames(root), rows1);
  assert.deepStrictEqual(adjacency(root.leaves()), adjacency1);
  // …while the areas track the edited weights exactly.
  assertAreasConserved(root, TOTAL_AREA);
});

it("treemapResquarify keeps reused rows under a large weight change; regrouping changes rows and adjacency", () => {
  const root = makeRoot([6, 6, 4, 3, 2, 2, 1]);
  layout(root);
  const rows1 = rowNames(root);
  const adjacency1 = adjacency(root.leaves());

  // A discontinuous edit: the smallest leaf becomes the largest.
  root.leaves()[6].data.value = 20;
  root.sum(d => d.value);
  layout(root);

  // The reused rows keep the previous frame's row structure…
  assert.deepStrictEqual(rowNames(root), rows1);
  assertAreasConserved(root, TOTAL_AREA);
  // …but the adjacency relations shift with the geometry, which is why a
  // large weight change calls for regrouping.
  assert.notDeepStrictEqual(adjacency(root.leaves()), adjacency1);

  // Regrouping from scratch produces a different row structure and different
  // adjacency relations for the same weights, while still conserving area.
  const regrouped = makeRoot([6, 6, 4, 3, 2, 2, 20]);
  layout(regrouped);
  assert.deepStrictEqual(rowNames(regrouped), [["L0", "L1", "L2"], ["L3", "L4", "L5"], ["L6"]]);
  assert.notDeepStrictEqual(adjacency(regrouped.leaves()), adjacency1);
  assertAreasConserved(regrouped, TOTAL_AREA);
});

it("treemapResquarify requires regrouping for a new leaf to become visible", () => {
  const root = makeRoot([6, 6, 4, 3, 2, 2, 1]);
  layout(root);

  // A new leaf joins between frames.
  const added = hierarchy({name: "L7", value: 5});
  added.parent = root;
  added.depth = 1;
  root.children.push(added);
  root.sum(d => d.value);

  // The reused rows do not contain the new leaf, so it gets no position.
  layout(root);
  assert.ok(rowNames(root).every(names => names.indexOf("L7") < 0));
  assert.ok(Number.isNaN(added.x0), "added leaf is positioned despite stale rows");

  // Regrouping (invalidating the recorded rows) makes the new leaf visible.
  delete root._squarify;
  layout(root);
  assert.deepStrictEqual(rowNames(root), [["L0", "L1"], ["L2", "L3", "L4"], ["L5", "L6"], ["L7"]]);
  for (const leaf of root.leaves()) assertVisible(leaf);
  assertAreasConserved(root, TOTAL_AREA);
});

it("treemapResquarify.ratio(1) breaks the row exactly when the second weight drops below the first", () => {
  // In a square with ratio 1, adding a second child of value b to a row with
  // a child of value a keeps the row while b >= a (the worst aspect ratio is
  // unchanged at b === a) and breaks it for b < a. The weights below are
  // chosen so the comparisons are exact in binary floating point.
  const tile = treemapResquarify.ratio(1);
  const size = [1, 1];

  const equal = makeRoot([8, 8]); // exactly at the threshold: same row
  layout(equal, tile, size);
  assert.deepStrictEqual(rowNames(equal), [["L0", "L1"]]);
  assertAreasConserved(equal, 1);

  const larger = makeRoot([8, 16]); // above the threshold: same row
  layout(larger, tile, size);
  assert.deepStrictEqual(rowNames(larger), [["L0", "L1"]]);
  assertAreasConserved(larger, 1);

  const smaller = makeRoot([10, 6]); // past the threshold: new row
  layout(smaller, tile, size);
  assert.deepStrictEqual(rowNames(smaller), [["L0"], ["L1"]]);
  assertAreasConserved(smaller, 1);
});

it("treemapResquarify crosses the row-structure boundary only when regrouped", () => {
  const tile = treemapResquarify.ratio(1);
  const size = [1, 1];

  const root = makeRoot([8, 8]);
  layout(root, tile, size);
  assert.deepStrictEqual(rowNames(root), [["L0", "L1"]]);

  // The edit lands past the row-break threshold, but the reused rows keep
  // the previous frame's structure; the areas still track the weights.
  root.leaves()[1].data.value = 6;
  root.sum(d => d.value);
  layout(root, tile, size);
  assert.deepStrictEqual(rowNames(root), [["L0", "L1"]]);
  assertAreasConserved(root, 1);

  // Regrouping the same weights flips the row structure.
  const regrouped = makeRoot([8, 6]);
  layout(regrouped, tile, size);
  assert.deepStrictEqual(rowNames(regrouped), [["L0"], ["L1"]]);
  assertAreasConserved(regrouped, 1);
});
