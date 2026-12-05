import roundNode from "./treemap/round.js";
import constant, {constantZero} from "./constant.js";

export default function() {
  var dx = 1,
      dy = 1,
      round = false,
      paddingInner = constantZero,
      paddingTop = constantZero,
      paddingRight = constantZero,
      paddingBottom = constantZero,
      paddingLeft = constantZero;

  function partition(root) {
    var depthCount = root.height + 1;

    // The nested canvas is first reduced to its outer frame: the four outer
    // paddings are fitted to the canvas so that an outer padding larger than
    // the rectangle can never invert the frame or escape the canvas.
    var frame = safeFrame(
      dx, dy,
      paddingValue(paddingLeft, root),
      paddingValue(paddingTop, root),
      paddingValue(paddingRight, root),
      paddingValue(paddingBottom, root)
    );

    // Every depth owns one title lane. The vertical inner gap between two
    // consecutive lanes is resolved from the inner-padding accessor at that
    // depth, so title bars at different depths can carry different spacing and
    // the gaps compose across the nesting. The total gap budget is fitted to
    // the frame height before the lane heights are derived.
    var firstAtDepth = new Array(depthCount);
    root.eachBefore(function(node) {
      if (firstAtDepth[node.depth] === undefined) firstAtDepth[node.depth] = node;
    });

    var rowGapCount = depthCount - 1;
    var rowGap = new Array(rowGapCount);
    var gapTotal = 0;
    for (var depth = 0; depth < rowGapCount; ++depth) {
      var gap = paddingValue(paddingInner, firstAtDepth[depth] || root);
      rowGap[depth] = gap;
      gapTotal += gap;
    }

    var frameHeight = frame.y1 - frame.y0;
    if (gapTotal > frameHeight && gapTotal > 0) {
      var fit = frameHeight / gapTotal;
      for (depth = 0; depth < rowGapCount; ++depth) rowGap[depth] *= fit;
      gapTotal = frameHeight;
    }

    var laneHeight = (frameHeight - gapTotal) / depthCount;
    var lanes = new Array(depthCount);
    var y = frame.y0;
    for (depth = 0; depth < depthCount; ++depth) {
      lanes[depth] = [y, y + laneHeight];
      y += laneHeight;
      if (depth < rowGapCount) y += rowGap[depth];
    }

    // The root title bar fills the outer frame horizontally and the first
    // title lane vertically.
    root.x0 = frame.x0;
    root.y0 = lanes[0][0];
    root.x1 = frame.x1;
    root.y1 = lanes[0][1];

    root.eachBefore(positionNode(lanes));
    if (round) root.eachBefore(roundNode);
    root.eachBefore(constrainNode);

    return root;
  }

  function positionNode(lanes) {
    return function(node) {
      var children = node.children;
      if (!children) return;
      var lane = lanes[node.depth + 1];
      placeChildren(
        node,
        node.x0, lane[0],
        node.x1, lane[1],
        paddingValue(paddingInner, node)
      );
    };
  }

  // Slices the node's children along x inside the given rectangle, reserving
  // `gap` between adjacent children. The gap is fitted to the available width
  // and the remaining width is distributed proportionally to the child values,
  // so narrow children never acquire a negative visible size and adjacent
  // blocks always stay ordered within the parent domain.
  function placeChildren(node, x0, y0, x1, y1, gap) {
    var children = node.children,
        count = children.length,
        width = x1 - x0,
        fittedGap = fitGap(gap, width, count),
        available = width - fittedGap * (count - 1),
        scale = node.value ? available / node.value : 0,
        x = x0,
        i = -1,
        child;

    while (++i < count) {
      child = children[i];
      child.y0 = y0;
      child.y1 = y1;
      child.x0 = x;
      child.x1 = x + (child.value || 0) * scale;
      x = child.x1 + fittedGap;
    }
  }

  // Caps a single inter-child gap so that all gaps of a sibling group fit the
  // allocated width; a group with fewer than two children has no inner gap.
  function fitGap(gap, size, count) {
    if (!(gap > 0) || count < 2 || !(size > 0)) return 0;
    var maxGap = size / (count - 1);
    return gap > maxGap ? maxGap : gap;
  }

  // Builds the outer frame of the nested canvas, fitting opposite paddings so
  // the frame remains a valid rectangle strictly inside the canvas.
  function safeFrame(width, height, left, top, right, bottom) {
    var x0 = 0,
        y0 = 0,
        x1 = width,
        y1 = height;

    left = positivePadding(left);
    top = positivePadding(top);
    right = positivePadding(right);
    bottom = positivePadding(bottom);

    if (left + right > width) {
      var sx = width / (left + right);
      left *= sx;
      right *= sx;
    }
    if (top + bottom > height) {
      var sy = height / (top + bottom);
      top *= sy;
      bottom *= sy;
    }

    return {
      x0: x0 + left,
      y0: y0 + top,
      x1: x1 - right,
      y1: y1 - bottom
    };
  }

  function positivePadding(value) {
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  function paddingValue(accessor, node) {
    var value = typeof accessor === "function" ? accessor(node) : accessor;
    return positivePadding(+value);
  }

  // Final invariant guard: after layout (and after coordinate rounding) every
  // node is clamped into the canvas and, for non-root nodes, into the already
  // constrained x-domain of its parent. Any residual inversion is collapsed
  // to a centered line or point rather than emitted as a reversed region.
  function constrainNode(node) {
    var parent = node.parent;
    var x0 = clamp(node.x0, 0, dx),
        y0 = clamp(node.y0, 0, dy),
        x1 = clamp(node.x1, 0, dx),
        y1 = clamp(node.y1, 0, dy);

    if (parent) {
      x0 = clamp(x0, parent.x0, parent.x1);
      x1 = clamp(x1, parent.x0, parent.x1);
    }

    if (x1 < x0) {
      var xm = (x0 + x1) / 2;
      x0 = x1 = xm;
    }
    if (y1 < y0) {
      var ym = (y0 + y1) / 2;
      y0 = y1 = ym;
    }

    node.x0 = x0;
    node.y0 = y0;
    node.x1 = x1;
    node.y1 = y1;
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  partition.round = function(x) {
    return arguments.length ? (round = !!x, partition) : round;
  };

  partition.size = function(x) {
    return arguments.length ? (dx = +x[0], dy = +x[1], partition) : [dx, dy];
  };

  partition.padding = function(x) {
    return arguments.length ? partition.paddingInner(x).paddingOuter(x) : paddingInner;
  };

  partition.paddingInner = function(x) {
    return arguments.length
      ? (paddingInner = typeof x === "function" ? x : constant(+x), partition)
      : paddingInner;
  };

  partition.paddingOuter = function(x) {
    return arguments.length
      ? partition.paddingTop(x).paddingRight(x).paddingBottom(x).paddingLeft(x)
      : paddingTop;
  };

  partition.paddingTop = function(x) {
    return arguments.length
      ? (paddingTop = typeof x === "function" ? x : constant(+x), partition)
      : paddingTop;
  };

  partition.paddingRight = function(x) {
    return arguments.length
      ? (paddingRight = typeof x === "function" ? x : constant(+x), partition)
      : paddingRight;
  };

  partition.paddingBottom = function(x) {
    return arguments.length
      ? (paddingBottom = typeof x === "function" ? x : constant(+x), partition)
      : paddingBottom;
  };

  partition.paddingLeft = function(x) {
    return arguments.length
      ? (paddingLeft = typeof x === "function" ? x : constant(+x), partition)
      : paddingLeft;
  };

  return partition;
}
