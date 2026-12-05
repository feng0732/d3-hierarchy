import assert from "assert";
import {hierarchy, pack} from "../../src/index.js";

// A small two-level hierarchy: root with two leaves.
function tree() {
  return hierarchy({
    children: [{value: 1}, {value: 4}]
  }).sum(d => d.value);
}

it("pack.scale() defaults to \"area\"", () => {
  assert.strictEqual(pack().scale(), "area");
});

it("pack.scale(\"fixed\") sets and returns the fixed scale mode", () => {
  const p = pack();
  assert.strictEqual(p.scale("fixed"), p);
  assert.strictEqual(p.scale(), "fixed");
});

it("pack.scale(\"area\") restores the default scale mode", () => {
  const p = pack().scale("fixed");
  assert.strictEqual(p.scale("area"), p);
  assert.strictEqual(p.scale(), "area");
});

it("pack.scale(x) throws for an invalid mode", () => {
  assert.throws(() => pack().scale("nope"));
});

it("area mode scales the root circle to fit the layout size", () => {
  const root = pack().size([200, 100])(tree());
  assert.strictEqual(root.x, 100);
  assert.strictEqual(root.y, 50);
  assert(Math.abs(root.r - 50) < 1e-6);
});

it("area mode keeps each layer's radius ratio when the viewport changes", () => {
  const small = pack().size([100, 100])(tree());
  const large = pack().size([200, 200])(tree());
  const childRatio = root => root.children.map(c => c.r / root.r);
  assert.deepStrictEqual(childRatio(small).map(r => round(r)), childRatio(large).map(r => round(r)));
  assert.strictEqual(round(large.r / small.r), 2);
  assert.strictEqual(large.x, 100);
  assert.strictEqual(large.y, 100);
});

it("area mode adapts even with an explicit radius accessor", () => {
  const root = pack()
      .size([100, 100])
      .radius(() => 5)(tree());
  assert.strictEqual(root.x, 50);
  assert.strictEqual(root.y, 50);
  assert(root.r <= 50 + 1e-6);
  // Leaf radii are equal because every leaf was given the same radius.
  assert.strictEqual(root.children[0].r, root.children[1].r);
});

it("fixed mode uses explicit radii as physical units and never scales them", () => {
  const root = pack()
      .size([960, 960])
      .radius(d => d.data.r)
      .scale("fixed")(hierarchy({children: [{r: 10}, {r: 20}]}));
  assert.strictEqual(root.children[0].r, 10);
  assert.strictEqual(root.children[1].r, 20);
  assert.strictEqual(root.r, 30);
  // The root circle is still centered in the viewport.
  assert.strictEqual(root.x, 480);
  assert.strictEqual(root.y, 480);
});

it("fixed mode preserves radii across viewport changes", () => {
  const small = pack().radius(d => d.data.r).scale("fixed").size([100, 100])(hierarchy({children: [{r: 10}, {r: 20}]}));
  const large = pack().radius(d => d.data.r).scale("fixed").size([400, 200])(hierarchy({children: [{r: 10}, {r: 20}]}));
  assert.strictEqual(small.children[0].r, large.children[0].r);
  assert.strictEqual(small.children[1].r, large.children[1].r);
  assert.strictEqual(small.r, large.r);
  // Only the center moves with the viewport.
  assert.strictEqual(large.x, 200);
  assert.strictEqual(large.y, 100);
});

it("fixed mode padding is a physical unit, not a viewport fraction", () => {
  const without = pack().radius(d => d.data.r).scale("fixed")(hierarchy({children: [{r: 5}, {r: 5}]}));
  const withPadding = pack().radius(d => d.data.r).scale("fixed").padding(2)(hierarchy({children: [{r: 5}, {r: 5}]}));
  // Doubling the viewport must not change the padding-grown radii.
  const largerViewport = pack().radius(d => d.data.r).scale("fixed").padding(2).size([2000, 2000])(hierarchy({children: [{r: 5}, {r: 5}]}));
  assert(withPadding.r > without.r);
  assert.strictEqual(withPadding.r, largerViewport.r);
});

it("the scale mode is orthogonal to the radius accessor", () => {
  const p = pack(),
      accessor = () => 1;
  assert.strictEqual(p.radius(accessor), p);
  assert.strictEqual(p.radius(), accessor);
  assert.strictEqual(p.scale(), "area");
  assert.strictEqual(p.scale("fixed"), p);
  assert.strictEqual(p.radius(), accessor); // changing scale never touches the radius accessor
});

it("fixed mode still nests every child inside its parent circle", () => {
  const root = pack()
      .radius(() => 3)
      .padding(1)
      .scale("fixed")(hierarchy({children: [{children: [{value: 1}, {value: 1}]}, {value: 1}]}).sum(d => d.value));
  root.each(node => {
    if (node.parent) {
      const dx = node.x - node.parent.x,
            dy = node.y - node.parent.y;
      assert(Math.sqrt(dx * dx + dy * dy) + node.r <= node.parent.r + 1e-6);
    }
  });
});

function round(x) {
  return Math.round(x * 1e6) / 1e6;
}
