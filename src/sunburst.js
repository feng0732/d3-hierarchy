import roundNode from "./treemap/round.js";
import treemapDice from "./treemap/dice.js";

export default function() {
  var angle = 2 * Math.PI,
      radius = 1,
      padding = 0,
      round = false;

  function sunburst(root) {
    var n = root.height + 1;
    root.x0 = 0;
    root.y0 = 0;
    root.x1 = angle;
    root.y1 = radius / n;
    root.eachBefore(positionNode(radius, n));
    if (round) root.eachBefore(roundNode);
    return root;
  }

  // The angular span of each child is proportional to its value (see
  // treemapDice, which also guards against zero-value parents), while the
  // radial span is determined solely by depth: depth d maps to the ring
  // [radius * d / n, radius * (d + 1) / n], with the root anchored at the
  // center. Because sibling boundaries are accumulated from the same
  // parent extent, and ring boundaries are computed from the same
  // expression at a given depth, shared edges are identical values and
  // therefore remain coincident (and tileable) after rounding.
  function positionNode(radius, n) {
    return function(node) {
      if (node.children) {
        treemapDice(node, node.x0, radius * (node.depth + 1) / n, node.x1, radius * (node.depth + 2) / n);
      }
      var x0 = node.x0,
          y0 = node.y0,
          x1 = node.x1 - padding,
          y1 = node.y1 - padding;
      if (x1 < x0) x0 = x1 = (x0 + x1) / 2;
      if (y1 < y0) y0 = y1 = (y0 + y1) / 2;
      node.x0 = x0;
      node.y0 = y0;
      node.x1 = x1;
      node.y1 = y1;
    };
  }

  sunburst.angle = function(x) {
    return arguments.length ? (angle = +x, sunburst) : angle;
  };

  sunburst.radius = function(x) {
    return arguments.length ? (radius = +x, sunburst) : radius;
  };

  sunburst.padding = function(x) {
    return arguments.length ? (padding = +x, sunburst) : padding;
  };

  sunburst.round = function(x) {
    return arguments.length ? (round = !!x, sunburst) : round;
  };

  return sunburst;
}
