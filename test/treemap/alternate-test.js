import assert from "assert";
import {hierarchy, treemap, treemapAlternate} from "../../src/index.js";
import {round} from "./round.js";

const values = [6, 6, 4, 3, 2, 2, 1];

function childValues() {
  return values.map(value => ({value}));
}

it("treemapAlternate(parent, x0, y0, x1, y1) cuts horizontally (slice) at odd depth", () => {
  const root = {depth: 1, value: 24, children: childValues()};
  treemapAlternate(root, 0, 0, 6, 4);
  assert.deepStrictEqual(root.children.map(round), [
    {x0: 0.00, x1: 6.00, y0: 0.00, y1: 1.00},
    {x0: 0.00, x1: 6.00, y0: 1.00, y1: 2.00},
    {x0: 0.00, x1: 6.00, y0: 2.00, y1: 2.67},
    {x0: 0.00, x1: 6.00, y0: 2.67, y1: 3.17},
    {x0: 0.00, x1: 6.00, y0: 3.17, y1: 3.50},
    {x0: 0.00, x1: 6.00, y0: 3.50, y1: 3.83},
    {x0: 0.00, x1: 6.00, y0: 3.83, y1: 4.00}
  ]);
});

it("treemapAlternate(parent, x0, y0, x1, y1) cuts vertically (dice) at even depth", () => {
  const root = {depth: 2, value: 24, children: childValues()};
  treemapAlternate(root, 0, 0, 4, 6);
  assert.deepStrictEqual(root.children.map(round), [
    {x0: 0.00, x1: 1.00, y0: 0.00, y1: 6.00},
    {x0: 1.00, x1: 2.00, y0: 0.00, y1: 6.00},
    {x0: 2.00, x1: 2.67, y0: 0.00, y1: 6.00},
    {x0: 2.67, x1: 3.17, y0: 0.00, y1: 6.00},
    {x0: 3.17, x1: 3.50, y0: 0.00, y1: 6.00},
    {x0: 3.50, x1: 3.83, y0: 0.00, y1: 6.00},
    {x0: 3.83, x1: 4.00, y0: 0.00, y1: 6.00}
  ]);
});

it("treemapAlternate converges on one cut direction for all nodes sharing a depth", () => {
  const data = {
    children: [
      {children: [{value: 1}, {value: 2}, {children: [{value: 1}, {value: 3}]}]},
      {children: [{value: 4}, {children: [{value: 2}, {value: 2}]}]}
    ]
  };
  const root = treemap()
      .size([10, 10])
      .tile(treemapAlternate)(
        hierarchy(data).sum(d => d.value)
      );

  const directions = new Map();
  root.each(node => {
    if (!node.children) return;
    const horizontal = node.children.every(c => c.x0 === node.x0 && c.x1 === node.x1);
    const vertical = node.children.every(c => c.y0 === node.y0 && c.y1 === node.y1);
    assert.ok(horizontal || vertical, "each parent is cut in a single direction");
    const direction = horizontal ? "h" : "v";
    if (directions.has(node.depth)) {
      assert.strictEqual(directions.get(node.depth), direction);
    } else {
      directions.set(node.depth, direction);
    }
  });

  // Adjacent depths alternate, starting with a vertical (dice) cut at depth 0.
  assert.strictEqual(directions.get(0), "v");
  const depths = [...directions.keys()].sort((a, b) => a - b);
  for (let i = 1; i < depths.length; ++i) {
    assert.notStrictEqual(directions.get(depths[i - 1]), directions.get(depths[i]));
  }
});

it("treemapAlternate keeps sibling boundaries flush without accumulation drift", () => {
  // Irrational scale factors make offset accumulation drift visibly.
  const root = {depth: 1, value: 1, children: [{value: 0.1}, {value: 0.2}, {value: 0.3}, {value: 0.4}]};
  treemapAlternate(root, 0, 0, Math.PI, Math.E);
  const nodes = root.children;

  for (let i = 1; i < nodes.length; ++i) {
    assert.strictEqual(nodes[i].y0, nodes[i - 1].y1, "adjacent siblings share an exact edge");
  }
  assert.strictEqual(nodes[0].y0, 0);
  assert.strictEqual(nodes[nodes.length - 1].y1, Math.E, "last sibling reaches the far edge exactly");
  assert.ok(nodes.every(n => n.x0 === 0 && n.x1 === Math.PI));
});

it("treemapAlternate preserves sibling order", () => {
  const data = {children: [{value: 3}, {value: 1}, {value: 2}]};
  const root = treemap().size([6, 6]).tile(treemapAlternate)(
    hierarchy(data).sum(d => d.value)
  );
  const [a, b, c] = root.children;
  // Root depth 0 is even: vertical columns laid out in the children’s array order.
  assert.deepStrictEqual(root.children.map(d => d.data.value), [3, 1, 2]);
  assert.ok(a.x0 <= b.x0 && b.x0 <= c.x0);
  assert.strictEqual(a.x0, root.x0);
  assert.strictEqual(c.x1, root.x1);
  assert.strictEqual(a.x1, b.x0);
  assert.strictEqual(b.x1, c.x0);
});

it("treemapAlternate re-tiles a moved subtree with its new depth parity and flush edges", () => {
  const data = {
    children: [
      {name: "a", children: [{value: 1}, {value: 1}, {value: 2}]},
      {name: "b", children: [{value: 2}, {value: 2}]}
    ]
  };
  const layout = treemap().size([8, 8]).tile(treemapAlternate);
  const root = layout(hierarchy(data).sum(d => d.value));

  const cutOf = node => node.children.every(c => c.x0 === node.x0 && c.x1 === node.x1) ? "h" : "v";
  const assertFlush = node => {
    if (!node.children) return;
    const hs = node.children;
    if (cutOf(node) === "h") {
      assert.strictEqual(hs[0].y0, node.y0);
      assert.strictEqual(hs[hs.length - 1].y1, node.y1);
      for (let i = 1; i < hs.length; ++i) assert.strictEqual(hs[i].y0, hs[i - 1].y1);
    } else {
      assert.strictEqual(hs[0].x0, node.x0);
      assert.strictEqual(hs[hs.length - 1].x1, node.x1);
      for (let i = 1; i < hs.length; ++i) assert.strictEqual(hs[i].x0, hs[i - 1].x1);
    }
  };

  // Before the move: depth 0 cut vertically (even), depth 1 cut horizontally (odd).
  assert.strictEqual(cutOf(root), "v");
  const a = root.children[0];
  const b = root.children[1];
  assert.strictEqual(a.depth, 1);
  assert.strictEqual(cutOf(a), "h");
  root.each(assertFlush);

  // Move the whole subtree "a" under "b", sinking it one depth, then re-layout.
  root.children.splice(0, 1);
  b.children.push(a);
  a.parent = b;
  root.eachBefore(node => {
    if (node.parent) node.depth = node.parent.depth + 1;
    node.value = node.children
      ? node.children.reduce((sum, child) => sum + child.value, 0)
      : node.value;
  });
  layout(root);

  assert.strictEqual(a.depth, 2);
  assert.strictEqual(cutOf(a), "v"); // even depth => vertical dice, flipped from before
  assert.strictEqual(cutOf(b), "h"); // b stays at depth 1, odd => horizontal slice
  root.each(node => node.children && assertFlush(node));
});

it("treemapAlternate.horizontal(depths) pins the specified depths to horizontal cuts", () => {
  const tile = treemapAlternate.horizontal(new Set([2]));
  const mk = depth => ({depth, value: 3, children: [{value: 1}, {value: 2}]});

  const even = mk(2);
  tile(even, 0, 0, 4, 6);
  assert.ok(even.children.every(c => c.x0 === 0 && c.x1 === 4)); // horizontal rows
  assert.strictEqual(even.children[0].y0, 0);
  assert.strictEqual(even.children[1].y1, 6);

  const other = mk(1);
  tile(other, 0, 0, 4, 6);
  // Depth 1 is not in the pinned set; the override replaces parity, so it is
  // cut vertically into columns rather than as horizontal rows.
  assert.ok(other.children.every(c => c.y0 === 0 && c.y1 === 6));
  assert.strictEqual(other.children[0].x0, 0);
  assert.strictEqual(other.children[1].x1, 4);
});

it("treemapAlternate.horizontal(predicate) accepts a depth predicate", () => {
  // Force every depth to vertical columns.
  const tile = treemapAlternate.horizontal(() => false);
  const root = {depth: 3, value: 4, children: [{value: 1}, {value: 3}]};
  tile(root, 0, 0, 4, 8);
  assert.deepStrictEqual(root.children.map(round), [
    {x0: 0.00, x1: 1.00, y0: 0.00, y1: 8.00},
    {x0: 1.00, x1: 4.00, y0: 0.00, y1: 8.00}
  ]);
});

it("treemapAlternate keeps zero-value nodes as legal, non-inverted rectangles", () => {
  const data = {children: [{value: 0}, {value: 0}, {value: 1}]};
  const root = treemap().tile(treemapAlternate)(hierarchy(data).sum(d => d.value));
  const leaves = root.leaves();
  for (const node of root.descendants()) {
    assert.ok(node.x0 <= node.x1 && node.y0 <= node.y1, "no inverted rectangles");
    assert.ok(Number.isFinite(node.x0) && Number.isFinite(node.y0) &&
        Number.isFinite(node.x1) && Number.isFinite(node.y1), "no NaN coordinates");
    assert.ok(node.x0 >= root.x0 && node.x1 <= root.x1 &&
        node.y0 >= root.y0 && node.y1 <= root.y1, "nested inside the root");
  }
  // Zero-weight leaves collapse onto the leading edge; the valued leaf
  // occupies the whole unit square, flush against the collapsed ones.
  assert.deepStrictEqual(leaves[0], leaves[1]);
  assert.strictEqual(leaves[0].x0, leaves[0].x1);
  assert.deepStrictEqual([leaves[2].x0, leaves[2].x1, leaves[2].y0, leaves[2].y1], [0, 1, 0, 1]);
});

it("treemapAlternate handles all-zero parents without NaN", () => {
  const root = {depth: 1, value: 0, children: [{value: 0}, {value: 0}]};
  treemapAlternate(root, 0, 0, 4, 0);
  assert.deepStrictEqual(root.children.map(round), [
    {x0: 0.00, x1: 4.00, y0: 0.00, y1: 0.00},
    {x0: 0.00, x1: 4.00, y0: 0.00, y1: 0.00}
  ]);

  const vertical = {depth: 2, value: 0, children: [{value: 0}, {value: 0}]};
  treemapAlternate(vertical, 0, 0, 0, 4);
  assert.deepStrictEqual(vertical.children.map(round), [
    {x0: 0.00, x1: 0.00, y0: 0.00, y1: 4.00},
    {x0: 0.00, x1: 0.00, y0: 0.00, y1: 4.00}
  ]);
});

it("treemapAlternate keeps tiny-weight rectangles ordered and inside the parent", () => {
  const data = {children: [{value: 1e-12}, {value: 1}]};
  const root = treemap().size([10, 10]).tile(treemapAlternate)(
    hierarchy(data).sum(d => d.value)
  );
  const [tiny, big] = root.leaves();
  assert.ok(tiny.x0 <= tiny.x1 && tiny.y0 <= tiny.y1);
  assert.strictEqual(tiny.x0, 0);
  assert.strictEqual(big.x1, 10);
  assert.strictEqual(tiny.x1, big.x0);
  assert.ok(tiny.x1 >= 0);
});
