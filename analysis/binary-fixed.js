// Reference hardened replacement for src/treemap/binary.js.
// NOT part of the shipped library; used by analysis/validate-fix.mjs to prove
// the I/O repair criteria in hierarchy-binary-split.md are satisfiable.
//
// Changes vs src/treemap/binary.js (3.1.2):
//  1. Prefix sums are the single source of truth for split selection. The
//     top-level segment mass is derived from sums ranges (never the external
//     parent.value, which hierarchy/sum.js computes in reverse order and may
//     include the parent's own data value). Child masses are prefix
//     differences on BOTH sides; when a prefix difference collapses to 0 by
//     FP saturation while the raw range still contains positive weights, the
//     group mass is recovered by a direct (fallback) range sum.
//  2. Weights outside the contract (NaN/Infinity/<0) are sanitized to 0 at the
//     tile boundary instead of producing NaN coordinates.
//  3. The cut coordinate is evaluated with a cancellation-resistant
//     minority-side ratio and hard-clamped to the inherited interval, so a cut
//     can never exit the rectangle (no reversed child intervals, no out-of-bounds
//     leaves). For extreme ratios this preserves sub-ULP slivers whenever the
//     coordinate space can represent them (e.g. [1e16,1] on a unit box).
//  4. An all-zero total is assigned deterministic zero-area ordered strips
//     instead of handing the whole box to the first node.
//  The split-index selection (lower_bound + nearest-midpoint adjustment) and
//  the axis rule are intentionally unchanged, so benign inputs produce the
//  same coordinates (verified against test/treemap/binary-test.js).
export default function binaryFixed(parent, x0, y0, x1, y1) {
  var nodes = parent.children,
      i, n = nodes.length,
      sums = new Array(n + 1);

  function weightAt(idx) {
    var w = nodes[idx].value;
    return typeof w === "number" && Number.isFinite(w) && w > 0 ? w : 0;
  }
  function rawRangeMass(a, b) {
    var s = 0;
    for (var t = a; t < b; ++t) s += weightAt(t);
    return s;
  }
  // Cancellation-resistant affine cut: place the cut so the two spans share
  // L:R. When one side is the minority, evaluate its span directly from the
  // minority ratio (avoids t=1 rounding that erases a sub-ULP sliver).
  function cutCoordinate(lo, hi, L, R) {
    var span = hi - lo;
    if (!(span > 0)) return lo;
    var total = L + R;
    if (!(total > 0) || !Number.isFinite(total)) {
      // Overflowed aggregate: fall back to a clamped monotone ratio.
      var t0 = Number.isFinite(L) && L > 0 ? (Number.isFinite(total) ? L / total : 1) : 0;
      if (!Number.isFinite(t0)) t0 = 0;
      if (t0 < 0) t0 = 0; else if (t0 > 1) t0 = 1;
      return clampCoord(lo + span * t0, lo, hi);
    }
    var c;
    if (L <= R) {
      c = lo + span * (L / total);
    } else {
      c = hi - span * (R / total);
    }
    return clampCoord(c, lo, hi);
  }
  function clampCoord(c, lo, hi) {
    if (!Number.isFinite(c)) return lo;
    if (c < lo) return lo;
    if (c > hi) return hi;
    return c;
  }

  for (sums[0] = 0, i = 0; i < n; ++i) sums[i + 1] = sums[i] + weightAt(i);

  if (sums[n] === 0 && n >= 2) {
    // No positive mass: every leaf gets a finite, ordered, zero-area strip
    // chain along the longer edge. No node claims positive area.
    var horizontal = (x1 - x0) >= (y1 - y0);
    for (var z = 0; z < n; ++z) {
      var node = nodes[z];
      if (horizontal) {
        node.x0 = x0 + (x1 - x0) * z / n;
        node.x1 = x0 + (x1 - x0) * (z + 1) / n;
        node.y0 = node.y1 = y0;
      } else {
        node.y0 = y0 + (y1 - y0) * z / n;
        node.y1 = y0 + (y1 - y0) * (z + 1) / n;
        node.x0 = node.x1 = x0;
      }
    }
    return;
  }

  partition(0, n, x0, y0, x1, y1);

  function partition(i, j, x0, y0, x1, y1) {
    if (i >= j - 1) {
      var node = nodes[i];
      node.x0 = x0, node.y0 = y0;
      node.x1 = x1, node.y1 = y1;
      return;
    }

    var valueOffset = sums[i],
        segmentValue = sums[j] - valueOffset,
        valueTarget = (segmentValue / 2) + valueOffset,
        k = i + 1,
        hi = j - 1;

    while (k < hi) {
      var mid = k + hi >>> 1;
      if (sums[mid] < valueTarget) k = mid + 1;
      else hi = mid;
    }

    if ((valueTarget - sums[k - 1]) < (sums[k] - valueTarget) && i + 1 < k) --k;

    var valueLeft = sums[k] - valueOffset;
    var valueRight = sums[j] - sums[k];
    // Recover masses lost to prefix-sum saturation (extreme dynamic range).
    if (!(valueLeft > 0)) valueLeft = rawRangeMass(i, k);
    if (!(valueRight > 0)) valueRight = rawRangeMass(k, j);

    if ((x1 - x0) > (y1 - y0)) {
      var xk = (valueLeft + valueRight) > 0
        ? cutCoordinate(x0, x1, valueLeft, valueRight)
        : x1; // historical value===0 far-edge convention
      partition(i, k, x0, y0, xk, y1);
      partition(k, j, xk, y0, x1, y1);
    } else {
      var yk = (valueLeft + valueRight) > 0
        ? cutCoordinate(y0, y1, valueLeft, valueRight)
        : y1;
      partition(i, k, x0, y0, x1, yk);
      partition(k, j, x0, yk, x1, y1);
    }
  }
}
