import assert from "assert";
import {stratify, tree, cluster, treemap, partition} from "../src/index.js";

// Serialize a hierarchy node the same way the upstream stratify tests do:
// drop the back-reference to parent and keep only plain data.
function noparent(node) {
  const copy = {};
  for (const k in node) {
    if (node.hasOwnProperty(k)) { // eslint-disable-line no-prototype-builtins
      switch (k) {
        case "children": copy.children = node.children.map(noparent); break;
        case "parent": break;
        default: copy[k] = node[k]; break;
      }
    }
  }
  return copy;
}

function pathStratify() {
  return stratify().path((d) => d.path);
}

// Order-independent structural signature: one entry per node describing its id,
// the id of its parent, and whether it was inferred (data === null).
function relationSignature(root) {
  return root.descendants()
    .map((n) => `${n.id}\t${n.parent ? n.parent.id : "<root>"}\t${n.data === null ? "imputed" : "explicit"}`)
    .sort()
    .join("\n");
}

it("stratify.path infers implicit parents for missing intermediate directories and converges at the implicit root", () => {
  const root = pathStratify()([
    {path: "/assets/textures/hero\\/face.png", kind: "texture"},
    {path: "/assets/textures/hero\\/body.png", kind: "texture"},
    {path: "/assets/textures/villain.png", kind: "texture"},
    {path: "/assets/models/hero.glb", kind: "model"},
    {path: "/audio/hero.ogg", kind: "audio"},
    {path: "/config.json", kind: "config"}
  ]);

  // The convergence point of the slash-path hierarchy is the implicit "/"
  // parent: it has no source datum (data is null) and gathers every branch.
  assert.strictEqual(root.id, "/");
  assert.strictEqual(root.data, null);
  assert.strictEqual(root.depth, 0);

  assert.deepStrictEqual(noparent(root), {
    id: "/",
    depth: 0,
    height: 3,
    data: null,
    children: [
      {
        id: "/config.json",
        depth: 1,
        height: 0,
        data: {path: "/config.json", kind: "config"}
      },
      {
        id: "/audio",
        depth: 1,
        height: 1,
        data: null,
        children: [
          {
            id: "/audio/hero.ogg",
            depth: 2,
            height: 0,
            data: {path: "/audio/hero.ogg", kind: "audio"}
          }
        ]
      },
      {
        id: "/assets",
        depth: 1,
        height: 2,
        data: null,
        children: [
          {
            id: "/assets/textures",
            depth: 2,
            height: 1,
            data: null,
            children: [
              {
                id: "/assets/textures/hero\\/face.png",
                depth: 3,
                height: 0,
                data: {path: "/assets/textures/hero\\/face.png", kind: "texture"}
              },
              {
                id: "/assets/textures/hero\\/body.png",
                depth: 3,
                height: 0,
                data: {path: "/assets/textures/hero\\/body.png", kind: "texture"}
              },
              {
                id: "/assets/textures/villain.png",
                depth: 3,
                height: 0,
                data: {path: "/assets/textures/villain.png", kind: "texture"}
              }
            ]
          },
          {
            id: "/assets/models",
            depth: 2,
            height: 1,
            data: null,
            children: [
              {
                id: "/assets/models/hero.glb",
                depth: 3,
                height: 0,
                data: {path: "/assets/models/hero.glb", kind: "model"}
              }
            ]
          }
        ]
      }
    ]
  });
});

it("stratify.path treats escaped slashes as segment text, not delimiters", () => {
  const root = pathStratify()([
    {path: "/assets/hero\\/face.png"},
    {path: "/assets/hero\\/body.png"}
  ]);

  // The unary implicit chain above the branching common parent is collapsed,
  // so the stable common root is the inferred "/assets" node.
  assert.strictEqual(root.id, "/assets");
  assert.strictEqual(root.data, null);
  assert.strictEqual(root.children.length, 2);

  for (const child of root.children) {
    // The escaped slash must survive inside the segment id and must not have
    // introduced an extra hierarchy level.
    assert.ok(child.id.includes("\\/"), `expected escaped slash in ${child.id}`);
    assert.strictEqual(child.depth, 1);
    assert.strictEqual(child.children, undefined);
  }

  const ids = root.descendants().map((n) => n.id);
  assert.ok(ids.includes("/assets/hero\\/face.png"));
  assert.ok(ids.includes("/assets/hero\\/body.png"));
});

it("stratify.path keeps explicit and inferred nodes consistent when a middle directory is explicit", () => {
  const root = pathStratify()([
    {path: "/a", kind: "dir"},
    {path: "/a/b/c", kind: "file"},
    {path: "/a/b/d", kind: "file"}
  ]);

  // The explicit "/a" is the stable common root; the missing "/a/b" is inferred
  // and attached to it instead of creating a duplicate "/a" ancestor.
  assert.strictEqual(root.id, "/a");
  assert.deepStrictEqual(root.data, {path: "/a", kind: "dir"});
  assert.strictEqual(root.children.length, 1);

  const inferredB = root.children[0];
  assert.strictEqual(inferredB.id, "/a/b");
  assert.strictEqual(inferredB.data, null);
  assert.strictEqual(inferredB.parent, root);
  assert.deepStrictEqual(inferredB.children.map((n) => n.id), ["/a/b/c", "/a/b/d"]);

  // Exactly four nodes: explicit /a and two files plus one inferred directory.
  assert.strictEqual(root.descendants().length, 4);

  // No id repeats along any ancestor chain (no duplicate ancestors).
  for (const leaf of root.leaves()) {
    const ancestorIds = leaf.ancestors().map((n) => n.id);
    assert.strictEqual(new Set(ancestorIds).size, ancestorIds.length);
  }
});

it("stratify.path selects the same common root and relations regardless of input order", () => {
  const paths = [
    "/assets/textures/hero.png",
    "/assets/textures/villain.png",
    "/assets/models/hero.glb",
    "/audio/hero.ogg",
    "/config.json"
  ];
  const make = (order) => pathStratify()(order.map((p) => ({path: p})));

  const base = make(paths);
  const baseSignature = relationSignature(base);
  assert.strictEqual(base.id, "/");
  assert.strictEqual(base.data, null);

  const permutations = [
    [...paths].reverse(),
    [paths[2], paths[0], paths[4], paths[1], paths[3]],
    [paths[4], paths[3], paths[2], paths[1], paths[0]],
    [paths[1], paths[3], paths[0], paths[4], paths[2]]
  ];

  for (const order of permutations) {
    const root = make(order);
    assert.strictEqual(root.id, base.id, "common root must be stable");
    assert.strictEqual(relationSignature(root), baseSignature, "parent relations must be stable");
    // The tree remains connected: links equal nodes minus one.
    assert.strictEqual(root.links().length, root.descendants().length - 1);
  }
});

it("stratify.path yields trees that all layouts can render without orphans or duplicate ancestors", () => {
  const data = [
    {path: "/assets/textures/a\\/1.png"},
    {path: "/assets/textures/b.png"},
    {path: "/assets/models/m.glb"},
    {path: "/audio/a.ogg"},
    {path: "/audio/b.ogg"},
    {path: "/README.md"}
  ];

  const root = pathStratify()(data);
  const nodeCount = root.descendants().length;

  // Every node is reachable from the root and has a proper parent link.
  for (const node of root.descendants()) {
    if (node !== root) {
      assert.ok(node.parent, `${node.id} has no parent`);
      assert.ok(root.descendants().includes(node.parent), `${node.id} parent is orphaned`);
    }
  }
  assert.strictEqual(root.links().length, nodeCount - 1);

  const assertNodeCount = (layoutRoot) => {
    assert.strictEqual(layoutRoot.descendants().length, nodeCount);
  };

  const treeRoot = tree().size([800, 600])(root);
  assertNodeCount(treeRoot);
  for (const node of treeRoot.descendants()) {
    assert.ok(Number.isFinite(node.x), `tree non-finite x for ${node.id}`);
    assert.ok(Number.isFinite(node.y), `tree non-finite y for ${node.id}`);
  }

  const clusterRoot = cluster().size([800, 600])(root);
  assertNodeCount(clusterRoot);
  for (const node of clusterRoot.descendants()) {
    assert.ok(Number.isFinite(node.x), `cluster non-finite x for ${node.id}`);
    assert.ok(Number.isFinite(node.y), `cluster non-finite y for ${node.id}`);
  }

  for (const [name, layout] of [["treemap", treemap().size([800, 600])], ["partition", partition().size([800, 600])]]) {
    const layoutRoot = layout(pathStratify()(data).sum(() => 1));
    assertNodeCount(layoutRoot);
    for (const node of layoutRoot.descendants()) {
      for (const key of ["x0", "y0", "x1", "y1"]) {
        assert.ok(Number.isFinite(node[key]), `${name} non-finite ${key} for ${node.id}`);
      }
    }
  }
});

it("stratify.path collapses a lone unary chain to the explicit leaf record", () => {
  const record = {path: "/a/b/c/d.txt", size: 42};
  const root = pathStratify()([record]);

  // All intermediate directories are inferred and collapsed away; the single
  // explicit record becomes the stable root with its original datum intact.
  assert.strictEqual(root.id, "/a/b/c/d.txt");
  assert.strictEqual(root.data, record);
  assert.strictEqual(root.depth, 0);
  assert.strictEqual(root.height, 0);
  assert.strictEqual(root.children, undefined);
  assert.strictEqual(root.descendants().length, 1);
});

it("stratify.path keeps operator state isolated between calls", () => {
  const s = pathStratify();
  assert.strictEqual(typeof s.path(), "function");

  const first = s([{path: "/a/b"}]);
  assert.strictEqual(first.id, "/a/b");
  assert.deepStrictEqual(first.data, {path: "/a/b"});

  const second = s([
    {path: "/x/y/1"},
    {path: "/x/y/2"}
  ]);
  assert.strictEqual(second.id, "/x/y");
  assert.strictEqual(second.data, null);
  assert.deepStrictEqual(second.children.map((n) => n.id), ["/x/y/1", "/x/y/2"]);

  // Calling again with the first shape is unaffected by the second call.
  const third = s([{path: "/a/b"}]);
  assert.strictEqual(third.id, "/a/b");
  assert.deepStrictEqual(third.data, {path: "/a/b"});
});

it("stratify.path invokes the path accessor with datum, index and data", () => {
  const seen = [];
  const data = [{name: "x", path: "/a"}, {name: "y", path: "/b"}];
  const s = stratify().path((d, i, all) => {
    seen.push([d.name, i, all === data]);
    return d.path;
  });
  const root = s(data);
  assert.deepStrictEqual(seen, [["x", 0, true], ["y", 1, true]]);
  assert.deepStrictEqual(root.children.map((n) => n.id).sort(), ["/a", "/b"]);
});
