// Positions the children of parent along one axis using cumulative-value
// prefixes instead of accumulating offsets. Because both edges of the
// subdivision are pinned to the parent rectangle (x0/x1 or y0/y1), the
// siblings tile the parent exactly: adjacent siblings share an edge with no
// floating-point gap or overlap, and the final sibling always reaches the
// far edge. This keeps boundaries flush after a whole subtree is moved and
// re-laid-out at a different depth. Siblings are placed in parent.children
// order.
//
// When horizontal is true, children are stacked horizontally (treemapSlice:
// full-width rows separated by horizontal cuts); otherwise they are stacked
// vertically (treemapDice: full-height columns separated by vertical cuts).
function position(parent, x0, y0, x1, y1, horizontal) {
  var nodes = parent.children,
      n = nodes.length,
      value = parent.value,
      sums = new Array(n + 1),
      node,
      i = -1,
      sum = 0;

  while (++i < n) sums[i + 1] = sum += +nodes[i].value || 0;

  // Clamp a computed edge to the parent span so that extremely small weights,
  // whose ideal edge differs from an endpoint by less than floating-point
  // epsilon, never produce an inverted (x1 < x0 / y1 < y0) rectangle.
  function edge(start, end, prefix) {
    var v = start + (end - start) * prefix / value,
        epsilon = 1e-14 * Math.max(1, Math.abs(end - start));
    // Anything indistinguishable from an endpoint at machine precision snaps
    // to that endpoint; interior points stay interior, keeping ordered
    // siblings ordered even when a weight is effectively zero.
    if (!(v >= start)) return start;
    if (!(v <= end)) return end;
    if (v === start || Math.abs(v - start) < epsilon) return start;
    if (v === end || Math.abs(v - end) < epsilon) return end;
    return v;
  }

  if (horizontal) {
    i = -1;
    while (++i < n) {
      node = nodes[i];
      node.x0 = x0, node.x1 = x1;
      node.y0 = value ? edge(y0, y1, sums[i]) : y0;
      node.y1 = value ? edge(y0, y1, sums[i + 1]) : y0;
    }
    // Pin the final sibling to the far edge regardless of rounding drift.
    if (n) nodes[n - 1].y1 = y1;
  } else {
    i = -1;
    while (++i < n) {
      node = nodes[i];
      node.y0 = y0, node.y1 = y1;
      node.x0 = value ? edge(x0, x1, sums[i]) : x0;
      node.x1 = value ? edge(x0, x1, sums[i + 1]) : x0;
    }
    if (n) nodes[n - 1].x1 = x1;
  }
}

// Builds a tiling method that alternates the subdivision direction with
// depth, so every node at the same depth is cut in the same direction (the
// convergence rule). horizontalAt is either a predicate invoked with each
// node’s depth (returning true for horizontal/treemapSlice cuts) or an
// iterable of depths that must be horizontal. With no argument, odd depths
// are horizontal and even depths are vertical, matching treemapSliceDice.
export default function custom(horizontalAt) {
  var horizontal, set;

  if (typeof horizontalAt === "function") {
    horizontal = horizontalAt;
  } else if (horizontalAt != null) {
    set = new Set(horizontalAt);
    horizontal = function(depth) { return set.has(depth); };
  } else {
    horizontal = function(depth) { return depth & 1; };
  }

  function alternate(parent, x0, y0, x1, y1) {
    if (!parent.children) return;

    // Collapse an inverted parent rectangle so every child stays a legal,
    // non-inverted rectangle nested inside the parent.
    if (x1 < x0) x0 = x1 = (x0 + x1) / 2;
    if (y1 < y0) y0 = y1 = (y0 + y1) / 2;

    position(parent, x0, y0, x1, y1, horizontal(+parent.depth || 0));
  }

  // Returns a new tiling method with the specified horizontal-depth rule,
  // mirroring the squarify.ratio(...) factory convention.
  alternate.horizontal = function(x) {
    return custom(x);
  };

  return alternate;
}

// The default alternation: horizontal (slice) on odd depths, vertical (dice)
// on even depths. The prefix-sum positioner guarantees flush sibling
// boundaries while preserving treemapSliceDice parity semantics.
export var treemapAlternate = custom();
