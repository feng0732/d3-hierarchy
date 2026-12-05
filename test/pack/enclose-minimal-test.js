import assert from "assert";
import {packEnclose} from "../../src/index.js";

// Verification tolerance for enclosure and for deciding whether a circle lies
// on the boundary of the enclosing circle.  The relative scale accounts for
// families that mix very large and very small radii.
const RELATIVE_EPSILON = 1e-11;

// Tolerance (in radians) when checking that the support directions are not
// contained in an open semicircle.
const ANGLE_EPSILON = 1e-7;

const TAU = 2 * Math.PI;

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function scaleOf(circles, outer) {
  let scale = Math.max(1, Math.abs(outer.r), Math.abs(outer.x), Math.abs(outer.y));
  for (const circle of circles) {
    scale = Math.max(scale, Math.abs(circle.x), Math.abs(circle.y), Math.abs(circle.r));
  }
  return scale;
}

function precision(circles, outer) {
  return RELATIVE_EPSILON * scaleOf(circles, outer);
}

// Signed distance from the boundary of outer to the boundary of circle:
// positive means the circle lies strictly inside, zero means it touches.
function margin(circle, outer) {
  return outer.r - distance(circle, outer) - circle.r;
}

function angleOf(circle, outer) {
  const angle = Math.atan2(circle.y - outer.y, circle.x - outer.x);
  return angle < 0 ? angle + TAU : angle;
}

function maximumGap(angles) {
  const sorted = angles.slice().sort((a, b) => a - b);
  let gap = TAU - (sorted[sorted.length - 1] - sorted[0]);
  for (let i = 1; i < sorted.length; ++i) {
    gap = Math.max(gap, sorted[i] - sorted[i - 1]);
  }
  return gap;
}

// A set of boundary circles certifies that outer is the minimal enclosing
// circle if either one of them is concentric with outer, or their directions
// are not contained in an open semicircle (their convex hull contains outer’s
// center).  See, for example, Welzl’s minimum enclosing ball optimality
// conditions: the active constraints must have a positive multiplier.
function certifies(circles, outer, indices, tolerance) {
  if (!indices.length) return false;
  for (const index of indices) {
    if (distance(circles[index], outer) <= tolerance) return true;
  }
  if (indices.length < 2) return false;
  return maximumGap(indices.map((index) => angleOf(circles[index], outer))) <= Math.PI + ANGLE_EPSILON;
}

function activeIndices(circles, outer, tolerance) {
  const indices = [];
  for (let i = 0; i < circles.length; ++i) {
    if (margin(circles[i], outer) <= tolerance) indices.push(i);
  }
  return indices;
}

function combinations(n, k) {
  const result = [];
  const current = [];
  for (let i = 0; i < k; ++i) current.push(i);
  for (;;) {
    result.push(current.slice());
    let i = k - 1;
    while (i >= 0 && current[i] === n - k + i) --i;
    if (i < 0) return result;
    ++current[i];
    for (let j = i + 1; j < k; ++j) current[j] = current[j - 1] + 1;
  }
}

// Returns an inclusion-minimal set of boundary circles that certifies outer.
// The minimum enclosing circle of a finite set of circles is determined by at
// most three of them, so only subsets of size one, two and three are examined.
function minimalSupport(circles, outer, tolerance) {
  const active = activeIndices(circles, outer, tolerance);
  for (let k = 1; k <= Math.min(3, active.length); ++k) {
    for (const subset of combinations(active.length, k)) {
      const indices = subset.map((i) => active[i]);
      if (certifies(circles, outer, indices, tolerance)) return indices;
    }
  }
  return null;
}

function permutationsOf(circles) {
  const n = circles.length;
  if (n <= 7) return allPermutations(circles);
  const result = [];
  result.push(circles.slice().reverse());
  for (let shift = 1; shift < n; ++shift) {
    result.push(circles.slice(shift).concat(circles.slice(0, shift)));
  }
  let seed = 1;
  const random = () => (seed = (1664525 * seed + 1013904223) % 4294967296) / 4294967296;
  for (let t = 0; t < 32; ++t) {
    const permutation = circles.slice();
    for (let i = n - 1; i > 0; --i) {
      const j = Math.floor(random() * (i + 1));
      const swap = permutation[i];
      permutation[i] = permutation[j];
      permutation[j] = swap;
    }
    result.push(permutation);
  }
  return result;
}

function allPermutations(circles) {
  const result = [];
  const used = new Array(circles.length).fill(false);
  const current = [];
  (function visit() {
    if (current.length === circles.length) {
      result.push(current.slice());
      return;
    }
    for (let i = 0; i < circles.length; ++i) {
      if (used[i]) continue;
      used[i] = true;
      current.push(circles[i]);
      visit();
      current.pop();
      used[i] = false;
    }
  })();
  return result;
}

// Checks the boundary margins, the minimal support set and, when indexMap is
// given, that the result of the family is preserved under a permutation of the
// input.  indexMap maps positions in circles back to positions in the original
// family.
function assertResult(circles, outer, expected, indexMap) {
  indexMap = indexMap || circles.map((circle, i) => i);
  assert.ok(outer, `${expected.name}: packEnclose returned ${outer}`);

  const tolerance = precision(circles, outer);

  assert.ok(
    Math.abs(outer.r - expected.radius) <= tolerance,
    `${expected.name}: enclosing radius ${outer.r} is not minimal ${expected.radius}`
  );

  const margins = circles.map((circle) => margin(circle, outer));

  // Every circle must lie inside the enclosing circle, up to roundoff.
  for (let i = 0; i < circles.length; ++i) {
    assert.ok(
      margins[i] >= -tolerance,
      `${expected.name}: circle ${indexMap[i]} escapes the enclosing circle by ${-margins[i]}`
    );
  }

  // Circles that determine the outer circle touch it exactly.
  for (const index of expected.boundary) {
    const position = indexMap.indexOf(index);
    assert.ok(position >= 0, `${expected.name}: missing boundary circle ${index}`);
    assert.ok(
      margins[position] <= tolerance,
      `${expected.name}: boundary circle ${index} has a margin of ${margins[position]}`
    );
  }

  // All other circles must have a strictly positive margin.
  for (const index of expected.interior) {
    const position = indexMap.indexOf(index);
    assert.ok(position >= 0, `${expected.name}: missing interior circle ${index}`);
    assert.ok(
      margins[position] > tolerance,
      `${expected.name}: interior circle ${index} has a margin of only ${margins[position]}`
    );
  }

  // The boundary circles that touch outer must admit a minimal support set.
  const support = minimalSupport(circles, outer, tolerance);
  assert.ok(support, `${expected.name}: no subset of the boundary certifies the outer circle`);
  assert.strictEqual(
    support.length,
    expected.support.length,
    `${expected.name}: support has ${support.length} circles, expected ${expected.support.length}`
  );

  const originals = support.map((position) => indexMap[position]);
  for (const index of expected.support.contains) {
    assert.ok(
      originals.indexOf(index) >= 0,
      `${expected.name}: support ${originals} omits required circle ${index}`
    );
  }

  // The support must be inclusion-minimal: removing any member destroys the
  // certificate.
  for (let i = 0; i < support.length; ++i) {
    const rest = support.slice(0, i).concat(support.slice(i + 1));
    assert.ok(
      !certifies(circles, outer, rest, tolerance),
      `${expected.name}: support ${originals} is not minimal, ${originals[i]} can be removed`
    );
  }
}

function tangent(degrees, radius, r) {
  const angle = degrees * Math.PI / 180;
  return {x: (radius - r) * Math.cos(angle), y: (radius - r) * Math.sin(angle), r};
}

function nearCollinearChain() {
  const circles = [];
  for (let i = 0; i < 12; ++i) {
    circles.push({x: i * 10, y: i % 2 ? 1e-4 : -1e-4, r: 1 + (i % 3) * 0.5});
  }
  return circles;
}

// Each family is designed so that the minimum enclosing circle is known
// analytically, or is obtained from an exhaustive search below.  The families
// deliberately include coincident circles, (nearly) collinear centers and
// radii that differ by many orders of magnitude, in addition to one regular
// (scalene) three-circle case.
const families = [
  {
    name: "a single circle",
    circles: [{x: 3, y: -2, r: 5}],
    radius: 5,
    boundary: [0],
    interior: [],
    support: {length: 1, contains: [0]}
  },
  {
    name: "concentric nested family",
    circles: [{x: 0, y: 0, r: 20}, {x: 12, y: 0, r: 1.5}, {x: -3, y: 9, r: 0.01}, {x: 0, y: -14, r: 4}],
    radius: 20,
    boundary: [0],
    interior: [1, 2, 3],
    support: {length: 1, contains: [0]}
  },
  {
    name: "coincident duplicates",
    circles: [{x: 1, y: 2, r: 3}, {x: 1, y: 2, r: 3}, {x: 10, y: 2, r: 4}],
    radius: 8,
    boundary: [0, 1, 2],
    interior: [],
    support: {length: 2, contains: [2]}
  },
  {
    name: "coincident clusters with disparate radii",
    circles: [
      {x: -100, y: 0, r: 60},
      {x: -100, y: 0, r: 59.9},
      {x: -100, y: 0, r: 0.5},
      {x: 100, y: 50, r: 2},
      {x: 100, y: 50, r: 1.9}
    ],
    radius: 134.07764064044153,
    boundary: [0, 3],
    interior: [1, 2, 4],
    support: {length: 2, contains: [0, 3]}
  },
  {
    name: "concentric circles of different radii",
    circles: [{x: 0, y: 0, r: 2}, {x: 0, y: 0, r: 10}, {x: 0, y: 0, r: 6}],
    radius: 10,
    boundary: [1],
    interior: [0, 2],
    support: {length: 1, contains: [1]}
  },
  {
    name: "coincident circles with different radii",
    circles: [{x: 0, y: 0, r: 5}, {x: 0, y: 0, r: 1}, {x: 3, y: 0, r: 2}],
    radius: 5,
    boundary: [0, 2],
    interior: [1],
    support: {length: 1, contains: [0]}
  },
  {
    name: "zero-radius pair",
    circles: [{x: 0, y: 0, r: 0}, {x: 2, y: 0, r: 0}],
    radius: 1,
    boundary: [0, 1],
    interior: [],
    support: {length: 2, contains: [0, 1]}
  },
  {
    name: "zero-radius coincident pair",
    circles: [{x: 5, y: 5, r: 0}, {x: 5, y: 5, r: 0}],
    radius: 0,
    boundary: [0, 1],
    interior: [],
    support: {length: 1, contains: []}
  },
  {
    name: "zero-radius flanks around a circle",
    circles: [{x: 0, y: 0, r: 3}, {x: 10, y: 0, r: 0}, {x: -10, y: 0, r: 0}],
    radius: 10,
    boundary: [1, 2],
    interior: [0],
    support: {length: 2, contains: [1, 2]}
  },
  {
    name: "nearly collinear circles of equal radius",
    circles: [{x: 0, y: 0, r: 1}, {x: 100, y: 0.001, r: 1}, {x: 200, y: -0.002, r: 1}],
    radius: 101.000000005,
    boundary: [0, 2],
    interior: [1],
    support: {length: 2, contains: [0, 2]}
  },
  {
    name: "nearly collinear circles with disparate radii",
    circles: [{x: 0, y: 0, r: 7}, {x: 10, y: 0.0001, r: 0.01}, {x: 20, y: -0.0001, r: 5}, {x: 5, y: 0, r: 1}],
    radius: 16.000000000125,
    boundary: [0, 2],
    interior: [1, 3],
    support: {length: 2, contains: [0, 2]}
  },
  {
    name: "nearly collinear chain",
    circles: nearCollinearChain(),
    radius: 56.50000000009091,
    boundary: [0, 11],
    interior: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    support: {length: 2, contains: [0, 11]}
  },
  {
    name: "nearly collinear with a large contained circle",
    circles: [{x: -100, y: 0, r: 2}, {x: 0, y: 0.0001, r: 90}, {x: 100, y: 0, r: 2}],
    radius: 102,
    boundary: [0, 2],
    interior: [1],
    support: {length: 2, contains: [0, 2]}
  },
  {
    name: "huge flanks with tiny boundary circles",
    circles: [{x: 0, y: 0, r: 1e9}, {x: 3e9, y: 0, r: 1}, {x: -3e9, y: 0, r: 1}],
    radius: 3000000001,
    boundary: [1, 2],
    interior: [0],
    support: {length: 2, contains: [1, 2]}
  },
  {
    name: "scalene triangle with distinct radii",
    circles: [{x: 0, y: 0, r: 1}, {x: 10, y: 0, r: 2}, {x: 3, y: 8, r: 3}],
    radius: 7.862222212130394,
    boundary: [0, 1, 2],
    interior: [],
    support: {length: 3, contains: [0, 1, 2]}
  },
  {
    name: "tangent triple with disparate radii",
    circles: [tangent(0, 10, 4), tangent(120, 10, 1), tangent(250, 10, 0.5)],
    radius: 10,
    boundary: [0, 1, 2],
    interior: [],
    support: {length: 3, contains: [0, 1, 2]}
  },
  {
    name: "tangent triple just inside a semicircle",
    circles: [tangent(0, 100, 1), tangent(179.9, 100, 1), tangent(300, 100, 2)],
    radius: 100,
    boundary: [0, 1, 2],
    interior: [],
    support: {length: 3, contains: [0, 1, 2]}
  },
  {
    name: "tangent triple with huge radii",
    circles: [tangent(10, 1e6, 1e5), tangent(130, 1e6, 1e3), tangent(260, 1e6, 0.1)],
    radius: 1e6,
    boundary: [0, 1, 2],
    interior: [],
    support: {length: 3, contains: [0, 1, 2]}
  },
  {
    name: "tangent triple with tiny radii",
    circles: [tangent(5, 1e-3, 3e-4), tangent(125, 1e-3, 1e-4), tangent(265, 1e-3, 2e-5)],
    radius: 1e-3,
    boundary: [0, 1, 2],
    interior: [],
    support: {length: 3, contains: [0, 1, 2]}
  },
  {
    name: "tangent triple with a coincident duplicate",
    circles: [tangent(0, 10, 4), tangent(120, 10, 1), tangent(250, 10, 0.5), tangent(120, 10, 1)],
    radius: 10,
    boundary: [0, 1, 2, 3],
    interior: [],
    support: {length: 3, contains: [0, 2]}
  },
  {
    name: "tangent triple surrounded by contained circles",
    circles: [
      tangent(20, 50, 8),
      tangent(140, 50, 0.5),
      tangent(270, 50, 25),
      {x: 0, y: 0, r: 1},
      {x: 10, y: -5, r: 2},
      {x: -20, y: 12, r: 0.01},
      {x: 30, y: 20, r: 5}
    ],
    radius: 50,
    boundary: [0, 1, 2],
    interior: [3, 4, 5, 6],
    support: {length: 3, contains: [0, 1, 2]}
  },
  {
    name: "nearly concentric circles",
    circles: [{x: 0, y: 0, r: 10}, {x: 1e-9, y: 0, r: 0.5}, {x: 0, y: 1e-9, r: 2}, {x: 1e-9, y: 1e-9, r: 0.1}],
    radius: 10,
    boundary: [0],
    interior: [1, 2, 3],
    support: {length: 1, contains: [0]}
  },
  {
    name: "disparate circles inside a large one",
    circles: [{x: 0, y: 0, r: 0.001}, {x: 5, y: 0, r: 100}, {x: 6, y: 4, r: 0.05}, {x: -2, y: 7, r: 1}],
    radius: 100,
    boundary: [1],
    interior: [0, 2, 3],
    support: {length: 1, contains: [1]}
  }
];

it("packEnclose(circles) encloses every circle with the minimal radius and a minimal support", () => {
  for (const family of families) {
    assertResult(family.circles, packEnclose(family.circles.slice()), family);
  }
});

it("packEnclose(circles) is stable when the input circles are reordered", () => {
  for (const family of families) {
    const base = packEnclose(family.circles.slice());
    const tolerance = precision(family.circles, base);
    for (const permutation of permutationsOf(family.circles)) {
      const outer = packEnclose(permutation.slice());
      const deviation = Math.max(
        Math.abs(outer.r - base.r),
        Math.hypot(outer.x - base.x, outer.y - base.y)
      );
      assert.ok(
        deviation <= tolerance,
        `${family.name}: reordering changes the enclosing circle by ${deviation}`
      );

      // The permuted input must also satisfy the margin and support checks.
      const indexMap = [];
      for (const circle of permutation) {
        indexMap.push(family.circles.indexOf(circle));
      }
      assertResult(permutation, outer, family, indexMap);
    }
  }
});

it("packEnclose(circles) agrees with an exhaustive search on the degenerate families", () => {
  for (const family of families) {
    const actual = packEnclose(family.circles.slice());
    const expected = exhaustiveEnclose(family.circles);
    const tolerance = precision(family.circles, actual);
    assert.ok(expected, `${family.name}: exhaustive search found no enclosing circle`);
    assert.ok(
      Math.abs(actual.r - expected.r) <= tolerance,
      `${family.name}: packEnclose returns radius ${actual.r}, exhaustive search finds ${expected.r}`
    );
    assert.ok(
      Math.hypot(actual.x - expected.x, actual.y - expected.y) <= tolerance,
      `${family.name}: packEnclose returns center (${actual.x}, ${actual.y}), exhaustive search finds (${expected.x}, ${expected.y})`
    );
  }
});

// Independent reference implementation: enumerate every candidate determined
// by one, two or three boundary circles, and keep the smallest candidate that
// encloses all the input circles.
function exhaustiveEnclose(circles) {
  let best = null;

  function consider(candidate) {
    if (!candidate || !(candidate.r >= 0)) return;
    const tolerance = precision(circles, candidate);
    for (const circle of circles) {
      if (margin(circle, candidate) < -tolerance) return;
    }
    if (best === null || candidate.r < best.r - 1e-12 * Math.max(1, Math.abs(best.r))) {
      best = candidate;
    }
  }

  for (let i = 0; i < circles.length; ++i) {
    consider({x: circles[i].x, y: circles[i].y, r: circles[i].r});
    for (let j = i + 1; j < circles.length; ++j) {
      consider(throughTwo(circles[i], circles[j]));
      for (let k = j + 1; k < circles.length; ++k) {
        for (const candidate of throughThree(circles[i], circles[j], circles[k])) {
          consider(candidate);
        }
      }
    }
  }

  return best;
}

function solve2(m11, m12, m21, m22, rhs1, rhs2) {
  const det = m11 * m22 - m12 * m21;
  return {
    x: (rhs1 * m22 - rhs2 * m12) / det,
    y: (m11 * rhs2 - m21 * rhs1) / det
  };
}

function throughTwo(a, b) {
  const x21 = b.x - a.x, y21 = b.y - a.y, r21 = b.r - a.r;
  const l = Math.hypot(x21, y21);
  if (l === 0) return null;
  return {
    x: (a.x + b.x + x21 / l * r21) / 2,
    y: (a.y + b.y + y21 / l * r21) / 2,
    r: (l + a.r + b.r) / 2
  };
}

// Candidates determined by three circles.  A point (x, y) and radius r satisfy
// |p - a| = r - a.r for every member of the support:
//   (b - a)·p = k1 + (b.r - a.r) r,
//   (c - a)·p = k2 + (c.r - a.r) r.
// Solving these linear equations for p in terms of r gives p = p0 + v r, and
// substituting into |p - a|² = (r - a.r)² gives a quadratic in r.
function throughThree(a, b, c) {
  const x21 = b.x - a.x, y21 = b.y - a.y;
  const x31 = c.x - a.x, y31 = c.y - a.y;
  const det = x21 * y31 - x31 * y21;
  const scale = Math.hypot(x21, y21) * Math.hypot(x31, y31);
  if (Math.abs(det) <= 1e-13 * scale) return []; // collinear centers

  const k1 = ((b.x * b.x + b.y * b.y - b.r * b.r) - (a.x * a.x + a.y * a.y - a.r * a.r)) / 2;
  const k2 = ((c.x * c.x + c.y * c.y - c.r * c.r) - (a.x * a.x + a.y * a.y - a.r * a.r)) / 2;
  const d1 = b.r - a.r, d2 = c.r - a.r;
  const p0 = solve2(x21, y21, x31, y31, k1, k2);
  const v = solve2(x21, y21, x31, y31, d1, d2);

  const wx = p0.x - a.x, wy = p0.y - a.y;
  const A = v.x * v.x + v.y * v.y - 1;
  const B = 2 * (wx * v.x + wy * v.y + a.r);
  const C = wx * wx + wy * wy - a.r * a.r;

  if (Math.abs(A) <= 1e-12) {
    if (Math.abs(B) <= 1e-12) return [];
    const r = -C / B;
    return r >= 0 ? [{x: p0.x + v.x * r, y: p0.y + v.y * r, r}] : [];
  }

  const discriminant = B * B - 4 * A * C;
  if (discriminant < 0) return [];
  const sqrt = Math.sqrt(discriminant);
  const candidates = [];
  for (const r of [(-B + sqrt) / (2 * A), (-B - sqrt) / (2 * A)]) {
    if (r >= 0) candidates.push({x: p0.x + v.x * r, y: p0.y + v.y * r, r});
  }
  return candidates;
}
