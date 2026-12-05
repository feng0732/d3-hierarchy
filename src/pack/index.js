import {optional} from "../accessors.js";
import constant, {constantZero} from "../constant.js";
import lcg from "../lcg.js";
import {packSiblingsRandom} from "./siblings.js";

const SCALE_AREA = "area",
      SCALE_FIXED = "fixed";

function defaultRadius(d) {
  return Math.sqrt(d.value);
}

export default function() {
  var radius = null,
      dx = 1,
      dy = 1,
      padding = constantZero,
      scale = SCALE_AREA;

  function pack(root) {
    const random = lcg();
    root.x = dx / 2, root.y = dy / 2;
    if (scale === SCALE_FIXED) {
      // Fixed physical-radius mode: radii (and padding) are used as-is; the
      // packing is centered on the viewport but never scaled to fit it.
      root.eachBefore(radiusLeaf(radius || defaultRadius))
          .eachAfter(packChildrenRandom(padding, 0.5, random))
          .eachBefore(translateChild(1));
    } else {
      // Area mode: pack at a natural scale first, then scale the whole
      // hierarchy proportionally so the root circle fits the layout size.
      // When padding is in effect, the first (padding-free) pass yields the
      // natural root radius, from which the padding scaling factor and the
      // final translation factor are derived (two-pass algorithm).
      root.eachBefore(radiusLeaf(radius || defaultRadius))
          .eachAfter(packChildrenRandom(constantZero, 1, random))
          .eachAfter(packChildrenRandom(padding, root.r / Math.min(dx, dy), random))
          .eachBefore(translateChild(Math.min(dx, dy) / (2 * root.r)));
    }
    return root;
  }

  pack.radius = function(x) {
    return arguments.length ? (radius = optional(x), pack) : radius;
  };

  pack.size = function(x) {
    return arguments.length ? (dx = +x[0], dy = +x[1], pack) : [dx, dy];
  };

  pack.padding = function(x) {
    return arguments.length ? (padding = typeof x === "function" ? x : constant(+x), pack) : padding;
  };

  // Unified entry for choosing the packing scale:
  // - "area" (default): adaptive scale; radii are derived from the leaf
  //   values (or the radius accessor) and the whole layout is scaled to fit
  //   the layout size, with padding measured in viewport units.
  // - "fixed": fixed physical radii; radii and padding are used exactly as
  //   specified and are never scaled to the viewport, while the root circle
  //   stays centered in the layout size.
  pack.scale = function(x) {
    if (!arguments.length) return scale;
    if (x !== SCALE_AREA && x !== SCALE_FIXED) throw new Error("invalid scale");
    scale = x;
    return pack;
  };

  return pack;
}

function radiusLeaf(radius) {
  return function(node) {
    if (!node.children) {
      node.r = Math.max(0, +radius(node) || 0);
    }
  };
}

function packChildrenRandom(padding, k, random) {
  return function(node) {
    if (children = node.children) {
      var children,
          i,
          n = children.length,
          r = padding(node) * k || 0,
          e;

      if (r) for (i = 0; i < n; ++i) children[i].r += r;
      e = packSiblingsRandom(children, random);
      if (r) for (i = 0; i < n; ++i) children[i].r -= r;
      node.r = e + r;
    }
  };
}

function translateChild(k) {
  return function(node) {
    var parent = node.parent;
    node.r *= k;
    if (parent) {
      node.x = parent.x + k * node.x;
      node.y = parent.y + k * node.y;
    }
  };
}
