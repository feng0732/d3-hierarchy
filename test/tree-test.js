import assert from "assert";
import {hierarchy, tree} from "../src/index.js";

// Minimum horizontal gap between the edges of two adjacent labels.
const labelGap = 1;

// A separation function that accounts for label widths: two adjacent nodes
// need room for both of their half-widths plus a fixed gap, so that the
// labels of sibling subtrees never occlude each other.
function labelSeparation(a, b) {
  return (a.data.w + b.data.w) / 2 + labelGap;
}

// A tree with a deep-and-narrow branch on one side (a chain of single
// children with wide labels) and a shallow-and-wide branch on the other
// (many leaves with labels of varying widths). With the default separation
// the wide labels of these two branches overlap.
function labelTree() {
  return hierarchy({
    name: "root", w: 8,
    children: [
      {name: "deep", w: 6, children: [
        {name: "deep1", w: 6, children: [
          {name: "deep2", w: 6, children: [
            {name: "deep3", w: 6, children: [
              {name: "deep4", w: 6}
            ]}
          ]}
        ]}
      ]},
      {name: "wide", w: 6, children: [
        {name: "wide1", w: 3},
        {name: "wide2", w: 5},
        {name: "wide3", w: 2},
        {name: "wide4", w: 4},
        {name: "wide5", w: 3}
      ]}
    ]
  });
}

// Every internal node must be centered over its outermost children.
function assertAncestorsCentered(root) {
  root.each(function(node) {
    if (node.children) {
      const children = node.children,
          midpoint = (children[0].x + children[children.length - 1].x) / 2;
      assert.ok(Math.abs(node.x - midpoint) < 1e-6,
          `${node.data.name} is centered over its children: x=${node.x}, midpoint=${midpoint}`);
    }
  });
}

// At every depth, the label boxes (x ± w/2, with widths scaled by `scale`)
// of adjacent nodes must not overlap, and the spacing must be at least the
// gap required by the label-aware separation.
function assertContoursDisjoint(root, scale) {
  const byDepth = new Map();
  root.each(function(node) {
    let nodes = byDepth.get(node.depth);
    if (!nodes) byDepth.set(node.depth, nodes = []);
    nodes.push(node);
  });
  for (const nodes of byDepth.values()) {
    nodes.sort((a, b) => a.x - b.x);
    for (let i = 1; i < nodes.length; ++i) {
      const a = nodes[i - 1],
          b = nodes[i],
          clearance = b.x - a.x - labelSeparation(a, b) * scale;
      assert.ok(clearance >= -1e-6,
          `labels of ${a.data.name} and ${b.data.name} at depth ${a.depth} overlap or touch: clearance=${clearance}`);
    }
  }
}

// The uniform x-scale factor between two layouts of the same tree.
function xScale(reference, scaled) {
  const names = new Map();
  reference.each((node) => names.set(node.data.name, node));
  let a = null, b = null;
  scaled.each(function(node) {
    const r = names.get(node.data.name);
    if (a === null) a = {s: node.x, r: r.x};
    else if (r.x !== a.r && b === null) b = {s: node.x, r: r.x};
  });
  assert.ok(b, "found two nodes with distinct reference x-coordinates");
  return (b.s - a.s) / (b.r - a.r);
}

it("tree with default separation lets wide labels of sibling subtrees overlap", () => {
  const root = tree().nodeSize([1, 1])(labelTree());
  const byDepth = new Map();
  root.each(function(node) {
    let nodes = byDepth.get(node.depth);
    if (!nodes) byDepth.set(node.depth, nodes = []);
    nodes.push(node);
  });
  let overlap = false;
  for (const nodes of byDepth.values()) {
    nodes.sort((a, b) => a.x - b.x);
    for (let i = 1; i < nodes.length; ++i) {
      if (nodes[i].x - nodes[i - 1].x < (nodes[i - 1].data.w + nodes[i].data.w) / 2) overlap = true;
    }
  }
  assert.ok(overlap, "the fixture exhibits label overlap under the default separation");
});

it("tree.nodeSize() with label-aware separation spaces sibling subtrees by label size", () => {
  const root = tree()
      .separation(labelSeparation)
      .nodeSize([1, 1])(labelTree());
  assertContoursDisjoint(root, 1);
  assertAncestorsCentered(root);
});

it("tree.nodeSize([dx, dy]) scales the label-aware spacing uniformly", () => {
  const dx = 7;
  const root = tree()
      .separation(labelSeparation)
      .nodeSize([dx, 13])(labelTree());
  assertContoursDisjoint(root, dx);
  assertAncestorsCentered(root);
});

it("tree.size() with label-aware separation keeps sibling subtree contours disjoint", () => {
  const layout = tree().separation(labelSeparation);
  const reference = layout.nodeSize([1, 1])(labelTree());
  const root = layout.size([960, 500])(labelTree());
  const kx = xScale(reference, root);
  assert.ok(kx > 0, `overall-size layout applies a positive x-scale: kx=${kx}`);
  assertContoursDisjoint(root, kx);
  assertAncestorsCentered(root);
});

it("tree.size() preserves label-proportional spacing between siblings", () => {
  const root = tree()
      .separation(labelSeparation)
      .size([960, 500])(labelTree());
  // Sibling leaves are spaced by exactly separation() in unit coordinates,
  // so under overall-size scaling their gaps must all share one ratio.
  const wide = root.children[1].children;
  let ratio = null;
  for (let i = 1; i < wide.length; ++i) {
    const r = (wide[i].x - wide[i - 1].x) / labelSeparation(wide[i - 1], wide[i]);
    assert.ok(r > 0, `positive spacing between ${wide[i - 1].data.name} and ${wide[i].data.name}`);
    if (ratio === null) ratio = r;
    else assert.ok(Math.abs(r - ratio) < 1e-6,
        `uniform scaling of label spacing: ratio=${r}, expected ${ratio}`);
  }
});
