import assert from "assert";
import {readFileSync} from "fs";
import {hierarchy, partition} from "../src/index.js";

const simple = JSON.parse(readFileSync("./test/data/simple2.json"));
const flare = JSON.parse(readFileSync("./test/data/flare.json"));

// A shallow tree whose parent nodes carry no own value; after sum() the
// subtree values are: root = 8, a = 4 (2 + 2), b = 3, c = 1.
const tree = {
  name: "r",
  children: [
    {name: "a", children: [{name: "a1", value: 2}, {name: "a2", value: 2}]},
    {name: "b", value: 3},
    {name: "c", value: 1}
  ]
};

function roundedRect(node, digits) {
  const f = Math.pow(10, digits == null ? 6 : digits);
  return {
    x0: Math.round(node.x0 * f) / f,
    y0: Math.round(node.y0 * f) / f,
    x1: Math.round(node.x1 * f) / f,
    y1: Math.round(node.y1 * f) / f
  };
}

function byName(root) {
  const map = new Map();
  root.each(function(node) { map.set(node.data.name, node); });
  return map;
}

function layout(data, configure, size) {
  const p = partition().size(size || [100, 100]);
  if (configure) configure(p);
  const root = hierarchy(data).sum(function(d) { return d.value || 0; });
  p(root);
  return {p, root};
}

// The hard contract from the task: every emitted rectangle is finite,
// non-inverted, inside the canvas and inside its parent's x-domain; siblings
// stay ordered and never cross into each other's visible region.
function assertGeometryContract(root, size) {
  root.each(function(node) {
    const r = roundedRect(node, 9);
    assert.ok([r.x0, r.y0, r.x1, r.y1].every(Number.isFinite),
      "node " + node.data.name + " has non-finite coordinates");
    assert.ok(r.x1 >= r.x0, "node " + node.data.name + " has inverted x");
    assert.ok(r.y1 >= r.y0, "node " + node.data.name + " has inverted y");
    assert.ok(r.x0 >= -1e-9 && r.x1 <= size[0] + 1e-9,
      "node " + node.data.name + " escapes width " + size[0] + ": " + JSON.stringify(r));
    assert.ok(r.y0 >= -1e-9 && r.y1 <= size[1] + 1e-9,
      "node " + node.data.name + " escapes height " + size[1] + ": " + JSON.stringify(r));
    if (node.parent) {
      assert.ok(node.x0 >= node.parent.x0 - 1e-9 && node.x1 <= node.parent.x1 + 1e-9,
        "node " + node.data.name + " x=[" + node.x0 + "," + node.x1 +
        "] is not constrained by parent x=[" + node.parent.x0 + "," + node.parent.x1 + "]");
    }
  });

  root.each(function(node) {
    const children = node.children;
    if (!children) return;
    for (let i = 1; i < children.length; ++i) {
      const a = children[i - 1], b = children[i];
      assert.ok(a.x0 <= b.x0 + 1e-9, "siblings are out of order at " + node.data.name);
      const aVisible = a.x1 > a.x0 + 1e-9;
      const bVisible = b.x1 > b.x0 + 1e-9;
      if (aVisible && bVisible) {
        assert.ok(a.x1 <= b.x0 + 1e-9,
          "adjacent siblings cross: " + a.data.name + ".x1=" + a.x1 + " > " +
          b.data.name + ".x0=" + b.x0);
      }
    }
  });
}

describe("partition padding", () => {
  it("has the expected defaults", () => {
    const p = partition();
    assert.deepStrictEqual(p.size(), [1, 1]);
    assert.strictEqual(p.round(), false);
    assert.strictEqual(typeof p.padding(), "function");
    assert.strictEqual(p.padding()(), 0);
    assert.strictEqual(p.paddingInner()(), 0);
    assert.strictEqual(p.paddingOuter()(), 0);
    assert.strictEqual(p.paddingTop()(), 0);
    assert.strictEqual(p.paddingRight()(), 0);
    assert.strictEqual(p.paddingBottom()(), 0);
    assert.strictEqual(p.paddingLeft()(), 0);
  });

  it("padding(padding) composes inner and outer padding (treemap-style API)", () => {
    const p = partition().padding("42");
    assert.strictEqual(p.padding()(), 42);
    assert.strictEqual(p.paddingInner()(), 42);
    assert.strictEqual(p.paddingOuter()(), 42);
    assert.strictEqual(p.paddingTop()(), 42);
    assert.strictEqual(p.paddingRight()(), 42);
    assert.strictEqual(p.paddingBottom()(), 42);
    assert.strictEqual(p.paddingLeft()(), 42);
  });

  it("paddingInner observes a number and accepts a node accessor", () => {
    const p = partition().paddingInner(2.5);
    assert.strictEqual(p.paddingInner()(), 2.5);
    const seen = [];
    const f = partition().paddingInner(function(node) {
      seen.push(node.depth);
      return node.depth * 3;
    });
    const root = hierarchy(tree).sum(function(d) { return d.value || 0; });
    f.size([100, 100])(root);
    assert.ok(seen.length > 0);
    assert.ok(seen.indexOf(0) !== -1);
    assertGeometryContract(root, [100, 100]);
  });

  it("paddingOuter sets all four sides and the side accessors chain", () => {
    const p = partition().paddingOuter(7);
    assert.strictEqual(p.paddingOuter()(), 7);
    assert.strictEqual(p.paddingTop()(), 7);
    assert.strictEqual(p.paddingRight()(), 7);
    assert.strictEqual(p.paddingBottom()(), 7);
    assert.strictEqual(p.paddingLeft()(), 7);

    const q = partition()
      .paddingTop(1).paddingRight(2).paddingBottom(3).paddingLeft(4);
    assert.strictEqual(q.paddingTop()(), 1);
    assert.strictEqual(q.paddingRight()(), 2);
    assert.strictEqual(q.paddingBottom()(), 3);
    assert.strictEqual(q.paddingLeft()(), 4);
  });

  it("round and size behave as before", () => {
    const p = partition();
    assert.strictEqual(p.round("yes"), p);
    assert.strictEqual(p.round(), true);
    assert.deepStrictEqual(p.size([600, 400]).size(), [600, 400]);
  });

  it("lays out the default zero-padding band-and-dice geometry", () => {
    const {root} = layout(tree);
    const m = byName(root);
    assert.deepStrictEqual(roundedRect(m.get("r")), {x0: 0, y0: 0, x1: 100, y1: 33.333333});
    assert.deepStrictEqual(roundedRect(m.get("a")), {x0: 0, y0: 33.333333, x1: 50, y1: 66.666667});
    assert.deepStrictEqual(roundedRect(m.get("b")), {x0: 50, y0: 33.333333, x1: 87.5, y1: 66.666667});
    assert.deepStrictEqual(roundedRect(m.get("c")), {x0: 87.5, y0: 33.333333, x1: 100, y1: 66.666667});
    assert.deepStrictEqual(roundedRect(m.get("a1")), {x0: 0, y0: 66.666667, x1: 25, y1: 100});
    assert.deepStrictEqual(roundedRect(m.get("a2")), {x0: 25, y0: 66.666667, x1: 50, y1: 100});
    assertGeometryContract(root, [100, 100]);
  });

  it("paddingInner reserves exact gaps between adjacent children and between depth lanes", () => {
    const {root} = layout(tree, function(p) { p.paddingInner(4); });
    const m = byName(root);

    // Vertical lane gaps are 4; three lanes share the remaining 92 height.
    assert.deepStrictEqual(roundedRect(m.get("r")), {x0: 0, y0: 0, x1: 100, y1: 30.666667});
    assert.deepStrictEqual(roundedRect(m.get("a")), {x0: 0, y0: 34.666667, x1: 46, y1: 65.333333});
    assert.deepStrictEqual(roundedRect(m.get("a1")), {x0: 0, y0: 69.333333, x1: 21, y1: 100});

    // Root sibling group: 100 - 2*4 gaps = 92 distributed 4:3:1 over value 8.
    const a = m.get("a"), b = m.get("b"), c = m.get("c");
    assert.strictEqual(a.x1, 46);
    assert.strictEqual(b.x0, 50);
    assert.strictEqual(b.x1, 84.5);
    assert.strictEqual(c.x0, 88.5);
    assert.strictEqual(c.x1, 100);
    assert.strictEqual(b.x0 - a.x1, 4);
    assert.strictEqual(c.x0 - b.x1, 4);

    // Nested group inside a's column keeps the same gap and aligns to a.
    const a1 = m.get("a1"), a2 = m.get("a2");
    assert.strictEqual(a1.x0, a.x0);
    assert.strictEqual(a2.x1, a.x1);
    assert.strictEqual(a2.x0 - a1.x1, 4);
    assertGeometryContract(root, [100, 100]);
  });

  it("paddingOuter frames the nested canvas without creating inner gaps", () => {
    const {root} = layout(tree, function(p) { p.paddingOuter(4); });
    const m = byName(root);

    assert.deepStrictEqual(roundedRect(m.get("r")), {x0: 4, y0: 4, x1: 96, y1: 34.666667});
    assert.deepStrictEqual(roundedRect(m.get("a")), {x0: 4, y0: 34.666667, x1: 50, y1: 65.333333});
    assert.deepStrictEqual(roundedRect(m.get("c")), {x0: 84.5, y0: 34.666667, x1: 96, y1: 65.333333});
    assert.deepStrictEqual(roundedRect(m.get("a1")), {x0: 4, y0: 65.333333, x1: 27, y1: 96});
    assert.deepStrictEqual(roundedRect(m.get("a2")), {x0: 27, y0: 65.333333, x1: 50, y1: 96});

    // No inner gaps: siblings are contiguous and fill the framed domain.
    const a = m.get("a"), b = m.get("b"), c = m.get("c");
    assert.strictEqual(b.x0, a.x1);
    assert.strictEqual(c.x0, b.x1);
    assertGeometryContract(root, [100, 100]);
  });

  it("padding(p) composes equal inner and outer whitespace", () => {
    const {root} = layout(tree, function(p) { p.padding(4); });
    const m = byName(root);

    // Outer frame [4,96]^2; two inter-lane gaps of 4 leave lane height 28.
    assert.deepStrictEqual(roundedRect(m.get("r")), {x0: 4, y0: 4, x1: 96, y1: 32});
    assert.deepStrictEqual(roundedRect(m.get("a")), {x0: 4, y0: 36, x1: 46, y1: 64});
    assert.deepStrictEqual(roundedRect(m.get("b")), {x0: 50, y0: 36, x1: 81.5, y1: 64});
    assert.deepStrictEqual(roundedRect(m.get("c")), {x0: 85.5, y0: 36, x1: 96, y1: 64});
    assert.deepStrictEqual(roundedRect(m.get("a1")), {x0: 4, y0: 68, x1: 23, y1: 96});
    assert.deepStrictEqual(roundedRect(m.get("a2")), {x0: 27, y0: 68, x1: 46, y1: 96});

    assert.strictEqual(m.get("a").y0 - m.get("r").y1, 4);
    assert.strictEqual(m.get("a1").y0 - m.get("a").y1, 4);
    assertGeometryContract(root, [100, 100]);
  });

  it("keeps extreme padding and narrow blocks strictly constrained", () => {
    const extremeTrees = [
      {children: [{value: 1}, {value: 1}, {value: 1}, {value: 1}, {value: 1}, {value: 1}, {value: 1}]},
      {children: [{value: 1e9}, {value: 1}, {value: 1e-9}]},
      {
        children: [
          {children: [{children: [{value: 1}, {value: 1}]}, {value: 1}]},
          {children: [{value: 1}]},
          {value: 1}
        ]
      }
    ];
    const sizes = [[100, 100], [4, 4], [1, 1], [3, 7], [100.5, 80.25]];
    const configs = [
      p => p.padding(1000),
      p => p.paddingInner(1000).paddingOuter(1000),
      p => p.paddingInner(50),
      p => p.paddingOuter(50),
      p => p.paddingTop(999).paddingRight(999).paddingBottom(999).paddingLeft(999).paddingInner(999),
      p => p.padding(100).round(true),
      p => p.paddingInner(100).paddingOuter(100).round(true)
    ];

    for (const data of extremeTrees) {
      for (const size of sizes) {
        for (const configure of configs) {
          const {root} = layout(data, configure, size);
          assertGeometryContract(root, size);
        }
      }
    }
  });

  it("keeps rounded boundaries inside the parent domain", () => {
    const {root} = layout(
      {children: [{value: 6}, {value: 4}, {value: 2}, {value: 1}]},
      function(p) { p.size([10, 10]).paddingInner(2).paddingOuter(1).round(true); },
      [10, 10]
    );
    root.each(function(node) {
      for (const k of ["x0", "y0", "x1", "y1"]) {
        assert.strictEqual(node[k], Math.round(node[k]), "rounded coordinate is integer");
      }
    });
    assertGeometryContract(root, [10, 10]);
  });

  it("supports depth-dependent inner padding accessors across title lanes", () => {
    const data = {
      children: [
        {children: [{children: [{value: 1}, {value: 1}]}, {value: 1}]},
        {value: 1}
      ]
    };
    const {root} = layout(data, function(p) {
      p.size([100, 100]).paddingInner(function(node) { return node.depth * 2; });
    });
    assertGeometryContract(root, [100, 100]);

    // All nodes at a given depth share the same title-lane y edges.
    const byDepth = new Map();
    root.each(function(node) {
      if (!byDepth.has(node.depth)) byDepth.set(node.depth, new Set());
      byDepth.get(node.depth).add(node.y0);
      byDepth.get(node.depth).add(node.y1);
    });
    for (const ys of byDepth.values()) assert.strictEqual(ys.size, 2);
  });

  it("lays out the flare dataset with composable padding", () => {
    for (const configure of [
      p => p,
      p => p.padding(2),
      p => p.paddingInner(3).paddingOuter(5),
      p => p.padding(1).round(true)
    ]) {
      const root = hierarchy(flare).sum(function(d) { return d.value || 0; });
      const p = partition().size([1000, 800]);
      configure(p);
      p(root);
      assertGeometryContract(root, [1000, 800]);
    }
  });

  it("lays out simple2 with large padding without reverse regions", () => {
    const root = hierarchy(simple).sum(function(d) { return d.value || 0; });
    const p = partition().size([60, 40]).padding(30).round(true);
    p(root);
    assertGeometryContract(root, [60, 40]);
  });
});
