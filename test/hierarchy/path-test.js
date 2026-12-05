import assert from "assert";
import {hierarchy} from "../../src/index.js";

// Edge-bundling routes rely on node.path(end): the route climbs from the
// start node up to the least common ancestor, where it turns back and
// descends to the end node.
//
//                         root
//                        /    \
//                       a      b
//                      / \      \
//                    aa   ab     ba
//                   /  \          \
//                 aaa  aab        baa
const root = hierarchy({
  id: "root",
  children: [
    {
      id: "a",
      children: [
        {
          id: "aa",
          children: [
            {id: "aaa"},
            {id: "aab"}
          ]
        },
        {id: "ab"}
      ]
    },
    {
      id: "b",
      children: [
        {
          id: "ba",
          children: [
            {id: "baa"}
          ]
        }
      ]
    }
  ]
});

const byId = new Map(root.descendants().map(node => [node.data.id, node]));
const ids = nodes => nodes.map(node => node.data.id);

// Independent least-common-ancestor computation built on node.ancestors()
// rather than node.path(), so the turn-back point is checked from outside
// the implementation under test.
function leastCommonAncestor(a, b) {
  const ancestors = new Set(a.ancestors());
  let node = b;
  while (!ancestors.has(node)) node = node.parent;
  return node;
}

// Structural invariants of a bundling path:
//   * the start node is the first control point and the end node the last;
//   * the least common ancestor is the unique turn-back point (included once);
//   * before the turn every step goes to the parent, after it every step
//     goes to a child, so no intermediate ancestor is omitted or repeated;
//   * the full ancestor chains of both endpoints are represented.
function assertPathIsValid(start, end, path) {
  const ancestor = leastCommonAncestor(start, end);
  const turn = path.indexOf(ancestor);

  assert.strictEqual(path[0], start);
  assert.strictEqual(path[path.length - 1], end);

  // Every control point is unique: the common ancestor must not be repeated.
  assert.strictEqual(new Set(path).size, path.length);

  // The least common ancestor occurs exactly once and is the turn-back point.
  assert(turn >= 0);
  assert.strictEqual(turn, path.lastIndexOf(ancestor));

  // Ascending leg: each control point is the parent of the previous one.
  for (let i = 0; i < turn; ++i) {
    assert.strictEqual(path[i].parent, path[i + 1]);
  }

  // Descending leg: each control point is a child of the previous one.
  for (let i = turn; i < path.length - 1; ++i) {
    assert.ok(path[i].children.includes(path[i + 1]));
  }

  // The ascending leg is the start node's ancestor chain up to the LCA...
  assert.deepStrictEqual(
    path.slice(0, turn + 1),
    start.ancestors().slice(0, turn + 1)
  );

  // ...and the descending leg is the end node's ancestor chain reversed.
  assert.deepStrictEqual(
    path.slice(turn),
    end.ancestors().slice(0, path.length - turn).reverse()
  );
}

it("node.path(end) returns the node alone when start and end are the same node", () => {
  for (const id of ["root", "aaa", "baa"]) {
    const node = byId.get(id);
    const path = node.path(node);
    assert.deepStrictEqual(ids(path), [id]);
    assert.strictEqual(path.length, 1);
    assert.strictEqual(path[0], node);
    assertPathIsValid(node, node, path);
  }
});

it("node.path(end) turns back once at the shared parent for sibling nodes", () => {
  const aaa = byId.get("aaa");
  const aab = byId.get("aab");
  const aa = byId.get("aa");

  // The shared parent sits in the middle as the sole turn-back point.
  let path = aaa.path(aab);
  assert.deepStrictEqual(ids(path), ["aaa", "aa", "aab"]);
  assert.strictEqual(path[1], aa);
  assert.strictEqual(path.indexOf(aa), 1);
  assert.strictEqual(path.lastIndexOf(aa), 1);
  assertPathIsValid(aaa, aab, path);

  // Reversing the endpoints reverses the control-point order.
  path = aab.path(aaa);
  assert.deepStrictEqual(ids(path), ["aab", "aa", "aaa"]);
  assertPathIsValid(aab, aaa, path);

  // Siblings directly under the root turn back at the root.
  const a = byId.get("a");
  const b = byId.get("b");
  path = a.path(b);
  assert.deepStrictEqual(ids(path), ["a", "root", "b"]);
  assert.strictEqual(path[1], root);
  assertPathIsValid(a, b, path);
});

it("node.path(end) descends straight from an ancestor to a descendant", () => {
  const aaa = byId.get("aaa");
  const a = byId.get("a");
  const aa = byId.get("aa");

  // The ancestor is itself the least common ancestor, so the path starts at
  // the turn-back point and contains only a descending leg.
  let path = root.path(aaa);
  assert.deepStrictEqual(ids(path), ["root", "a", "aa", "aaa"]);
  assert.strictEqual(path[0], root);
  assert.strictEqual(path.indexOf(root), 0);
  assertPathIsValid(root, aaa, path);

  path = aa.path(aaa);
  assert.deepStrictEqual(ids(path), ["aa", "aaa"]);
  assertPathIsValid(aa, aaa, path);

  // Ascending from the descendant to the ancestor is the same chain reversed,
  // with the turn-back point at the final control point.
  path = aaa.path(root);
  assert.deepStrictEqual(ids(path), ["aaa", "aa", "a", "root"]);
  assert.strictEqual(path[path.length - 1], root);
  assert.strictEqual(path.lastIndexOf(root), path.length - 1);
  assertPathIsValid(aaa, root, path);

  path = aaa.path(a);
  assert.deepStrictEqual(ids(path), ["aaa", "aa", "a"]);
  assertPathIsValid(aaa, a, path);
});

it("node.path(end) turns back at the least common ancestor across levels without omitting or repeating ancestors", () => {
  const aaa = byId.get("aaa");
  const baa = byId.get("baa");

  // Cousins in different subtrees: the full chain on each side of the root
  // must be present, with the root the unique turn-back point.
  let path = aaa.path(baa);
  assert.deepStrictEqual(ids(path), ["aaa", "aa", "a", "root", "b", "ba", "baa"]);
  assert.strictEqual(path[3], root);
  assert.strictEqual(path.indexOf(root), 3);
  assert.strictEqual(path.lastIndexOf(root), 3);
  assertPathIsValid(aaa, baa, path);

  // Unequal depths: the deeper branch contributes more control points, and
  // the intermediate ancestor aa must neither be skipped nor duplicated.
  const aab = byId.get("aab");
  const ab = byId.get("ab");
  const a = byId.get("a");
  path = aab.path(ab);
  assert.deepStrictEqual(ids(path), ["aab", "aa", "a", "ab"]);
  assert.strictEqual(path[2], a);
  assert.strictEqual(path.indexOf(a), path.lastIndexOf(a));
  assertPathIsValid(aab, ab, path);

  path = ab.path(aab);
  assert.deepStrictEqual(ids(path), ["ab", "a", "aa", "aab"]);
  assertPathIsValid(ab, aab, path);
});

it("node.path(end) is reversible: end.path(start) is the reverse of start.path(end)", () => {
  const pairs = [
    ["aaa", "aab"],
    ["aaa", "baa"],
    ["root", "aaa"],
    ["aab", "ab"],
    ["aaa", "aaa"]
  ];
  for (const [startId, endId] of pairs) {
    const start = byId.get(startId);
    const end = byId.get(endId);
    assert.deepStrictEqual(end.path(start), start.path(end).reverse());
  }
});
