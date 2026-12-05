import {optional} from "./accessors.js";
import {Node, computeHeight} from "./hierarchy/index.js";

var preroot = {depth: -1},
    ambiguous = {},
    imputed = {};

function defaultId(d) {
  return d.id;
}

function defaultParentId(d) {
  return d.parentId;
}

export default function() {
  var id = defaultId,
      parentId = defaultParentId,
      path;

  function stratify(data) {
    var nodes = Array.from(data),
        currentId = id,
        currentParentId = parentId,
        n,
        d,
        i,
        root,
        parent,
        node,
        nodeId,
        nodeKey,
        nodeByKey = new Map;

    if (path != null) {
      // Canonical slash-path ids for every explicit record, plus the id of
      // each path's immediate parent. A slash preceded by an odd number of
      // backslashes is an escaped separator and stays part of its segment.
      const ids = nodes.map((d, i) => normalize(path(d, i, data)));
      const parents = ids.map(parentof);

      // Close the path set over its parent relation. Whenever a parent path is
      // not already an explicit node, infer it as an implicit parent: append it
      // as a synthetic record and enqueue its own parent. The index loop reads
      // the growing `parents` array, so every inferred level is visited until
      // the virtual root ("") is reached. Explicit and inferred paths that
      // share an id are merged through `known`, never duplicated.
      const known = new Set(ids);
      known.add("");
      for (let k = 0; k < parents.length; ++k) {
        const parentId = parents[k];
        if (known.has(parentId)) continue;
        known.add(parentId);
        ids.push(parentId);
        parents.push(parentof(parentId));
        nodes.push(imputed);
      }

      currentId = (_, i) => ids[i];
      currentParentId = (_, i) => parents[i];
    }

    for (i = 0, n = nodes.length; i < n; ++i) {
      d = nodes[i], node = nodes[i] = new Node(d);
      if ((nodeId = currentId(d, i, data)) != null && (nodeId += "")) {
        nodeKey = node.id = nodeId;
        nodeByKey.set(nodeKey, nodeByKey.has(nodeKey) ? ambiguous : node);
      }
      if ((nodeId = currentParentId(d, i, data)) != null && (nodeId += "")) {
        node.parent = nodeId;
      }
    }

    for (i = 0; i < n; ++i) {
      node = nodes[i];
      if (nodeId = node.parent) {
        parent = nodeByKey.get(nodeId);
        if (!parent) throw new Error("missing: " + nodeId);
        if (parent === ambiguous) throw new Error("ambiguous: " + nodeId);
        if (parent.children) parent.children.push(node);
        else parent.children = [node];
        node.parent = parent;
      } else {
        if (root) throw new Error("multiple roots");
        root = node;
      }
    }

    if (!root) throw new Error("no root");

    // The inferred closure may place a chain of unary implicit nodes above the
    // shallowest explicit-or-branching common ancestor. Collapse that chain so
    // the returned root is the stable common root of the explicit paths; the
    // collapsed implicit nodes stay detached and are never laid out.
    if (path != null) {
      while (root.data === imputed && root.children.length === 1) {
        root = root.children[0];
        --n;
      }

      // Implicit nodes carry no source datum; expose null as their data. This
      // covers both the inferred nodes retained in the tree and the collapsed
      // chain above the selected root.
      for (let i = 0; i < nodes.length; ++i) {
        node = nodes[i];
        if (node.data === imputed) node.data = null;
      }
    }

    root.parent = preroot;
    root.eachBefore(function(node) { node.depth = node.parent.depth + 1; --n; }).eachBefore(computeHeight);
    root.parent = null;
    if (n > 0) throw new Error("cycle");

    return root;
  }

  stratify.id = function(x) {
    return arguments.length ? (id = optional(x), stratify) : id;
  };

  stratify.parentId = function(x) {
    return arguments.length ? (parentId = optional(x), stratify) : parentId;
  };

  stratify.path = function(x) {
    return arguments.length ? (path = optional(x), stratify) : path;
  };

  return stratify;
}

// To normalize a path, we coerce to a string, strip the trailing slash if any
// (as long as the trailing slash is not immediately preceded by another slash),
// and add leading slash if missing.
function normalize(path) {
  path = `${path}`;
  let i = path.length;
  if (slash(path, i - 1) && !slash(path, i - 2)) path = path.slice(0, -1);
  return path[0] === "/" ? path : `/${path}`;
}

// Walk backwards to find the first slash that is not the leading slash, e.g.:
// "/foo/bar" ⇥ "/foo", "/foo" ⇥ "/", "/" ↦ "". (The root is special-cased
// because the id of the root must be a truthy value.)
function parentof(path) {
  let i = path.length;
  if (i < 2) return "";
  while (--i > 1) if (slash(path, i)) break;
  return path.slice(0, i);
}

// Slashes can be escaped; to determine whether a slash is a path delimiter, we
// count the number of preceding backslashes escaping the forward slash: an odd
// number indicates an escaped forward slash.
function slash(path, i) {
  if (path[i] === "/") {
    let k = 0;
    while (i > 0 && path[--i] === "\\") ++k;
    if ((k & 1) === 0) return true;
  }
  return false;
}
