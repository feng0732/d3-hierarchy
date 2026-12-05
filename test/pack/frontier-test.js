import assert from "assert";
import {packSiblings} from "../../src/index.js";
import {packSiblingsRandom} from "../../src/pack/siblings.js";
import lcg from "../../src/lcg.js";

// Replay a radius sequence through the real sibling packer. Every call gets
// fresh circle objects so the mutating layout can be replayed repeatedly.
function replay(radii) {
  return packSiblings(radii.map(function(r) {
    return {r: r};
  }));
}

function coordinatePairs(circles) {
  return circles.map(function(c) {
    return [c.x, c.y];
  });
}

// Same overlap convention as src/pack/siblings.js `intersects`: circles are
// considered overlapping only when the penetration exceeds 1e-6.
function intersects(a, b) {
  var dr = a.r + b.r - 1e-6,
      dx = b.x - a.x,
      dy = b.y - a.y;
  return dr > 0 && dr * dr > dx * dx + dy * dy;
}

function assertNonOverlapping(circles, label) {
  for (var i = 0, n = circles.length; i < n; ++i) {
    for (var j = i + 1; j < n; ++j) {
      assert.ok(
        !intersects(circles[i], circles[j]),
        (label ? label + ": " : "") + "circles " + i + " and " + j + " overlap"
      );
    }
  }
}

// Distance minus the sum of radii: ~0 for a tangent pair, positive for a gap.
function tangentError(a, b) {
  return Math.hypot(b.x - a.x, b.y - a.y) - (a.r + b.r);
}

// The placement math leaves tangent pairs within ~1e-13 relative error for
// the radii used here, while every genuine non-tangent pair in the replayed
// sequences keeps a clearance of at least ~5e-2, so this threshold separates
// the two classes with a wide margin.
function isTangent(a, b) {
  return Math.abs(tangentError(a, b)) <= 1e-8 * Math.max(1, a.r + b.r);
}

function assertTangentPair(circles, i, j, message) {
  var err = tangentError(circles[i], circles[j]);
  assert.ok(
    isTangent(circles[i], circles[j]),
    message + " (circles " + i + " and " + j + " are not tangent; gap=" + err + ")"
  );
}

function assertNotTangentPair(circles, i, j, message) {
  assert.ok(
    !isTangent(circles[i], circles[j]),
    message + " (circles " + i + " and " + j + " stayed tangent; gap=" + tangentError(circles[i], circles[j]) + ")"
  );
}

// Enumerate the exact set of tangent pairs in a finished layout.
function tangentEdges(circles) {
  var edges = [];
  for (var i = 0, n = circles.length; i < n; ++i) {
    for (var j = i + 1; j < n; ++j) {
      if (isTangent(circles[i], circles[j])) edges.push(i + "-" + j);
    }
  }
  return edges.sort();
}

function assertTangentEdgeSet(circles, expected, message) {
  assert.deepStrictEqual(tangentEdges(circles), expected.slice().sort(), message);
}

// The front-chain is a cyclic doubly-linked list; every link joins a tangent
// pair. `order` is the expected chain walked in the list's `next` direction.
function assertFrontierChain(circles, order, message) {
  for (var k = 0; k < order.length; ++k) {
    var i = order[k];
    var j = order[(k + 1) % order.length];
    assertTangentPair(circles, i, j, message + " chain link " + i + "->" + j);
  }
}

// Signed twice-area of the chain center polygon. The packer grows the chain on
// one consistent side of each tangent pair, so the `next`-direction walk has
// a fixed (positive, counter-clockwise) winding; a reversed or rewired chain
// that picked the other side would flip the sign.
function signedArea2(circles, order) {
  var area2 = 0;
  for (var k = 0; k < order.length; ++k) {
    var p = circles[order[k]];
    var q = circles[order[(k + 1) % order.length]];
    area2 += p.x * q.y - q.x * p.y;
  }
  return area2;
}

function assertChainWinding(circles, order, message) {
  assert.ok(
    signedArea2(circles, order) > 1e-6,
    message + " chain " + order.join("->") + " has the wrong insertion winding (area2=" + signedArea2(circles, order) + ")"
  );
}

// Deterministic small LCG for the randomized replay sweep (seeded so the
// coverage is reproducible).
function seededRandom(seed) {
  var s = seed >>> 0;
  return function() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Enumerate every permutation of an array in place, invoking f for each leaf.
function permute(array, f, n) {
  if (n == null) n = array.length;
  if (n === 1) return void f(array);
  for (var i = 0; i < n - 1; ++i) {
    permute(array, f, n - 1);
    swap(array, n & 1 ? 0 : i, n - 1);
  }
  permute(array, f, n - 1);
}

function swap(array, i, j) {
  var t = array[i];
  array[i] = array[j];
  array[j] = t;
}

describe("packSiblings tangent frontier insertion", function() {
  it("seeds the frontier chain with the first three mutually tangent circles", function() {
    var circles = replay([4, 2, 1]);

    assertNonOverlapping(circles, "initial trio");
    assertTangentEdgeSet(circles, ["0-1", "0-2", "1-2"], "initial three-circle chain");
    assertFrontierChain(circles, [0, 1, 2], "initial chain");
    assertChainWinding(circles, [0, 1, 2], "initial chain");
  });

  it("replays a sequence that crosses adjacent chain circles and rolls back to an earlier candidate", function() {
    // Radius story (indices are insertion order):
    //   0: r=10 placed at the origin anchor; 1: r=1 placed tangent to 0;
    //   2: r=10 placed tangent to the (0,1) pair, closing the seed chain
    //      0 -> 1 -> 2 -> 0 (the two large circles 0 and 2 are tangent);
    //   3: r=1 inserted against the best pair (0,1), producing chain
    //      3 -> 1 -> 2 -> 0 -> 3; scoring then selects pair (0,3);
    //   4: r=10 is first placed tangent to pair (0,3). The forward scan from
    //      b=3 walks j=1 (no intersection) then j=2, which the candidate
    //      overlaps. The packer rolls the anchor forward: b=2, rewires
    //      0 -> 2 (detaching segment 0-3-1-2), decrements i and replays the
    //      same circle 4 against the earlier candidate pair (0,2). That
    //      placement succeeds and inserts 4 as 0 -> 4 -> 2.
    var radii = [10, 1, 10, 1, 10];
    var circles = replay(radii);

    // Internal non-overlap for every pair.
    assertNonOverlapping(circles, "crossing rollback replay");

    // Exact tangent-pair set of the finished layout. The surviving frontier
    // links are 0-4, 4-2 and 2-0; the other edges are tangencies left by the
    // bypassed circles 1 and 3.
    assertTangentEdgeSet(circles, [
      "0-1", "0-2", "0-3", "0-4",
      "1-2", "1-3",
      "2-4"
    ], "crossing rollback tangent pairs");

    // The retried insertion is tangent to the earlier candidate pair (0,2).
    assertTangentPair(circles, 0, 4, "rolled-back circle 4 tangent to anchor 0");
    assertTangentPair(circles, 2, 4, "rolled-back circle 4 tangent to hit node 2");

    // The rejected candidate anchor 3 must not remain tangent to circle 4:
    // after the rollback the two keep a clear (~0.048) non-overlapping gap.
    assertNotTangentPair(circles, 3, 4, "rejected candidate pair (3,4)");

    // Frontier chain update: the chain collapsed from the four-node stage
    // [3,1,2,0] to the three large circles [0,4,2], with the new sibling 4
    // taking the crossed segment's place in the next-link order.
    assertFrontierChain(circles, [0, 4, 2], "post-rollback frontier");
    assertChainWinding(circles, [0, 4, 2], "post-rollback frontier");

    // The bypassed siblings are still present and non-overlapping.
    assertTangentPair(circles, 0, 3, "bypassed circle 3 keeps its placement tangent");
    assertTangentPair(circles, 1, 3, "bypassed circle 3 keeps its sibling tangent");
  });

  it("observes the frontier chain update at every prefix stage of the crossing sequence", function() {
    var stages = [
      {
        radii: [10, 1, 10],
        chain: [0, 1, 2],
        edges: ["0-1", "0-2", "1-2"]
      },
      {
        radii: [10, 1, 10, 1],
        chain: [3, 1, 2, 0],
        edges: ["0-1", "0-2", "0-3", "1-2", "1-3"]
      },
      {
        radii: [10, 1, 10, 1, 10],
        chain: [0, 4, 2],
        edges: ["0-1", "0-2", "0-3", "0-4", "1-2", "1-3", "2-4"]
      }
    ];

    stages.forEach(function(stage) {
      var circles = replay(stage.radii);
      var label = "prefix [" + stage.radii.join(",") + "]";

      assertNonOverlapping(circles, label);
      assertTangentEdgeSet(circles, stage.edges, label + " tangent edge set");
      assertFrontierChain(circles, stage.chain, label + " frontier chain");
      assertChainWinding(circles, stage.chain, label + " frontier chain");
    });
  });

  it("covers repeated rollback to earlier candidates on both sides of the chain", function() {
    // Radius story (indices are insertion order):
    //   Circles 0..4 build the chain; scoring leaves pair (2,0) as the anchor
    //   for circle 5 (r=24).
    //   First attempt: circle 5 is placed tangent to (2,0). The forward scan
    //   starts at j = b.next = node 3 and finds circle 3 intersecting the
    //   candidate -> forward-side rollback to the earlier candidate pair
    //   (2,3), detaching anchor 0.
    //   Second attempt: placed tangent to (2,3); the backward scan starts at
    //   k = a.previous = node 4 and finds circle 4 intersecting ->
    //   backward-side rollback to pair (4,3), detaching anchor 2.
    //   Third attempt against (4,3) is clear; circle 5 inserts as 4 -> 5 -> 3.
    //   Circle 6 (r=11) then hits node 4 on its first forward scan and rolls
    //   back from pair (3,1) to (3,4) before inserting as 3 -> 6 -> 4.
    var radii = [2, 3, 2, 9, 16, 24, 11];
    var circles = replay(radii);

    assertNonOverlapping(circles, "chained two-sided rollback");

    assertTangentEdgeSet(circles, [
      "0-1", "0-2", "0-3",
      "1-2", "1-3", "1-4",
      "2-4",
      "3-5", "3-6",
      "4-5", "4-6"
    ], "chained rollback tangent pairs");

    // Circle 5 is tangent to the final candidate pair reached after both
    // rollback hops (nodes 4 and 3).
    assertTangentPair(circles, 4, 5, "circle 5 tangent to final backward anchor 4");
    assertTangentPair(circles, 3, 5, "circle 5 tangent to retained forward anchor 3");

    // The two superseded anchors from the failed attempts are not tangent to
    // circle 5 in the final layout.
    assertNotTangentPair(circles, 2, 5, "first rollback anchor 2 superseded");
    assertNotTangentPair(circles, 0, 5, "initial anchor 0 detached by first rollback");

    // Circle 6's rollback result: tangent to pair (3,4).
    assertTangentPair(circles, 3, 6, "circle 6 tangent to anchor 3");
    assertTangentPair(circles, 4, 6, "circle 6 tangent to rollback hit node 4");

    // Final frontier chain in next-link order: 3 -> 6 -> 4 -> 5 -> 3.
    assertFrontierChain(circles, [3, 6, 4, 5], "chained rollback final frontier");
    assertChainWinding(circles, [3, 6, 4, 5], "chained rollback final frontier");
  });

  it("captures the chain immediately after the double rollback of circle 5", function() {
    // The six-circle prefix ends exactly after circle 5's J-then-K rollback
    // and successful insertion, before circle 6 is replayed.
    var circles = replay([2, 3, 2, 9, 16, 24]);

    assertNonOverlapping(circles, "double-rollback prefix");
    assertTangentEdgeSet(circles, [
      "0-1", "0-2", "0-3",
      "1-2", "1-3", "1-4",
      "2-4",
      "3-5", "4-5"
    ], "double-rollback prefix tangent pairs");

    // Chain after the rollback rewires: 5 -> 3 -> 1 -> 4 -> 5 (nodes 0 and 2
    // were detached by the two rollback hops but keep their earlier tangencies).
    assertFrontierChain(circles, [5, 3, 1, 4], "post-double-rollback chain");
    assertChainWinding(circles, [5, 3, 1, 4], "post-double-rollback chain");
    assertTangentPair(circles, 5, 3, "inserted circle 5 link to 3");
    assertTangentPair(circles, 4, 5, "inserted circle 5 link to 4");
  });

  it("makes the frontier outcome depend on insertion order and replay deterministically", function() {
    var crossingRadii = [10, 1, 10, 1, 10];

    // Replaying the same ordered sequence twice yields bit-identical layouts.
    var first = replay(crossingRadii);
    var second = replay(crossingRadii);
    assert.deepStrictEqual(coordinatePairs(first), coordinatePairs(second), "replay is deterministic");

    var crossingEdges = tangentEdges(first);

    // Same multiset of radii in a different insertion order opens with the
    // three large circles as the seed trio and produces a different tangent
    // graph and frontier, proving the insertion order drives chain updates.
    var reordered = replay([10, 10, 10, 1, 1]);
    assertNonOverlapping(reordered, "reordered multiset");
    assertTangentEdgeSet(reordered, [
      "0-1", "0-2", "0-3", "0-4",
      "1-2", "1-3",
      "3-4"
    ], "reordered multiset tangent pairs");
    assert.notDeepStrictEqual(tangentEdges(reordered), crossingEdges, "insertion order changes the frontier");

    // Every permutation of the multiset (three r=10, two r=1) still packs
    // without internal overlap.
    var multiset = [10, 10, 10, 1, 1];
    permute(multiset, function(p) {
      assertNonOverlapping(replay(p), "permutation [" + p.join(",") + "]");
    });
  });

  it("keeps every seeded small-integer radius replay non-overlapping and deterministic", function() {
    var random = seededRandom(20261205);

    for (var trial = 0; trial < 200; ++trial) {
      var n = 4 + Math.floor(random() * 5); // 4..8 siblings
      var radii = [];
      for (var k = 0; k < n; ++k) radii.push(1 + Math.floor(random() * 30)); // r in 1..30

      var circles = replay(radii);
      var label = "sweep trial " + trial + " radii [" + radii.join(",") + "]";

      assertNonOverlapping(circles, label);
      circles.forEach(function(c) {
        assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), label + " has finite coordinates");
      });

      var again = replay(radii);
      assert.deepStrictEqual(coordinatePairs(circles), coordinatePairs(again), label + " replays identically");
    }
  });

  it("encloses the whole layout with the circle computed from the final frontier chain", function() {
    [
      [10, 1, 10, 1, 10],
      [2, 3, 2, 9, 16, 24, 11]
    ].forEach(function(radii) {
      var circles = radii.map(function(r) {
        return {r: r};
      });
      var enclosingRadius = packSiblingsRandom(circles, lcg());

      assert.ok(Number.isFinite(enclosingRadius) && enclosingRadius > 0, "enclosing radius for [" + radii.join(",") + "]");

      // The packer translates so the chain's enclosing circle is centered at
      // the origin; every placed circle must lie inside it.
      circles.forEach(function(c, i) {
        var support = Math.hypot(c.x, c.y) + c.r;
        assert.ok(
          support <= enclosingRadius + 1e-7 * Math.max(1, enclosingRadius),
          "circle " + i + " of [" + radii.join(",") + "] reaches support " + support + " beyond chain enclosing radius " + enclosingRadius
        );
      });
    });
  });
});
