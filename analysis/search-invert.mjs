// Search for the hard failure class: a selected split whose cut coordinate
// exits the parent interval (equiv. valueLeft > value / negative residual),
// which reverses child intervals and breaks subsequence geometric order.
// Uses a pure mirror of binary.js arithmetic to record events, then confirms
// any hit against the REAL src/treemap/binary.js with exact checks.
import realBinary from "../src/treemap/binary.js";

function mirrorCuts(weights, P) {
  const n = weights.length;
  const sums = new Array(n + 1);
  sums[0] = 0;
  for (let s = 0, i = 0; i < n; ++i) { sums[i + 1] = s += weights[i]; }
  const events = [];
  (function partition(i, j, value, x0, y0, x1, y1, depth) {
    if (i >= j - 1) return;
    const valueOffset = sums[i];
    const valueTarget = (value / 2) + valueOffset;
    let k = i + 1, hi = j - 1;
    while (k < hi) { const mid = k + hi >>> 1; if (sums[mid] < valueTarget) k = mid + 1; else hi = mid; }
    if ((valueTarget - sums[k - 1]) < (sums[k] - valueTarget) && i + 1 < k) --k;
    const valueLeft = sums[k] - valueOffset;
    const valueRight = value - valueLeft;
    const horizontal = !((x1 - x0) > (y1 - y0));
    let cut;
    if (!horizontal) {
      const xk = value ? (x0 * valueRight + x1 * valueLeft) / value : x1;
      cut = {axis: "x", cut: xk, lo: x0, hi: x1};
      partition(i, k, valueLeft, x0, y0, xk, y1, depth+1);
      partition(k, j, valueRight, xk, y0, x1, y1, depth+1);
    } else {
      const yk = value ? (y0 * valueRight + y1 * valueLeft) / value : y1;
      cut = {axis: "y", cut: yk, lo: y0, hi: y1};
      partition(i, k, valueLeft, x0, y0, x1, yk, depth+1);
      partition(k, j, valueRight, x0, yk, x1, y1, depth+1);
    }
    if (cut.cut < cut.lo || cut.cut > cut.hi || !Number.isFinite(cut.cut)) {
      events.push({i, j, k, value, valueLeft, valueRight, ...cut, depth, sums: sums.slice()});
    }
  })(0, n, P ?? reverseSum(weights), 0, 0, 1, 1, 0);
  return {events, sums, P: P ?? reverseSum(weights)};
}

// Mimic src/hierarchy/sum.js: root own value 0 + reverse-order child values
function reverseSum(w) { let s = 0; for (let i = w.length - 1; i >= 0; --i) s += w[i]; return s; }

function confirmReal(weights, P) {
  const children = weights.map(v => ({value: v}));
  const parent = {value: P, children};
  let threw = null;
  try { realBinary(parent, 0, 0, 1, 1); } catch (e) { threw = String(e); }
  const bad = [];
  children.forEach((c, i) => {
    if (![c.x0,c.y0,c.x1,c.y1].every(Number.isFinite)) bad.push(`leaf#${i} non-finite ${c.x0},${c.y0},${c.x1},${c.y1}`);
    if (c.x0 > c.x1 || c.y0 > c.y1) bad.push(`leaf#${i} REVERSED [${c.x0},${c.y0}->${c.x1},${c.y1}] w=${weights[i]}`);
    if (c.x0 < 0 || c.x1 > 1 || c.y0 < 0 || c.y1 > 1) bad.push(`leaf#${i} OUT-OF-BOUNDS [${c.x0},${c.y0}->${c.x1},${c.y1}] w=${weights[i]}`);
  });
  return {bad, threw, rects: children.map(c => [c.x0,c.y0,c.x1,c.y1])};
}

// ---- targeted: structured extreme vectors ----
const targeted = [
  [1e16, 1, 1, 1, 1],
  [1,1,1,1e16],
  [1e18, 1, 1, 1, 1, 1],
  [1, 1e18, 1, 1],
  [2**53, 1, 1, 1, 1, 1],
  [Number.MAX_VALUE/2, 1, 1],
  [1e308, 1e308, 1],
  [1e308, 1, 1e308],
  [1e100, 1e-100, 1e100, 1e-100],
  [1e-300, 1e300, 1e-300, 1e300],
  [10**15, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  [1, 2, 3, 4, 5, 10**15],
  [10**16, 10**16, 1],
  [1, 10**16, 10**16],
  [9007199254740993, 9007199254740993, 1], // 2^53+1 rounds
];
let hits = 0;
for (const w of targeted) {
  const {events, sums, P} = mirrorCuts(w);
  const conf = confirmReal(w, P);
  if (events.length || conf.bad.length || conf.threw) {
    hits++;
    console.log("\nHIT?", JSON.stringify(w));
    console.log("  P(reverse)=", P, " F(forward total)=", sums[w.length]);
    for (const e of events) console.log("  CUT-EVENT", JSON.stringify({i:e.i,j:e.j,k:e.k,V:e.value,VL:e.valueLeft,VR:e.valueRight,axis:e.axis,cut:e.cut,lo:e.lo,hi:e.hi}));
    console.log("  REAL:", conf.bad, conf.threw);
    if (conf.bad.length) console.log("  rects:", JSON.stringify(conf.rects));
  }
}
console.log(`\ntargeted vectors with hard events: ${hits}/${targeted.length}`);

// ---- randomized search for cut-exit / reversal with finite weights ----
console.log("\n--- random search 300000 vectors ---");
let found = 0, tested = 0;
const examples = [];
const bigScales = [1, 2, 3, 10, 100, 1e6, 1e12, 1e15, 2**53, 2**53+1, 2**53+2, 1e16, 1e17, 1e18, 1e20, 1e100, 1e200, 1e300, 1e308, Number.MAX_VALUE/2];
const smallScales = [0, 1, 1e-6, 1e-12, 1e-100, 1e-200, Number.MIN_VALUE, 1e-320];
function rw() {
  const r = Math.random();
  if (r < 0.3) return 0;
  const pool = r < 0.75 ? bigScales : smallScales;
  const s = pool[Math.floor(Math.random()*pool.length)];
  const m = 1 + Math.floor(Math.random()*10000);
  return Math.min(Number.MAX_VALUE, s * m); // keep finite
}
for (let t = 0; t < 300000 && found < 8; t++) {
  const n = 2 + Math.floor(Math.random()*10);
  const w = Array.from({length:n}, rw);
  if (!w.every(Number.isFinite)) continue;
  tested++;
  const P = reverseSum(w);
  const {events} = mirrorCuts(w, P);
  if (events.length) {
    const conf = confirmReal(w, P);
    found++;
    examples.push({w, P, events: events.slice(0,4), realBad: conf.bad.slice(0,6), rects: conf.rects});
  }
}
console.log(`tested=${tested} vectors with cut-exit events=${found}`);
for (const e of examples) {
  console.log("\nEXAMPLE w=", JSON.stringify(e.w));
  console.log("  P=", e.P);
  for (const ev of e.events) console.log("  event:", JSON.stringify(ev));
  console.log("  realBad:", JSON.stringify(e.realBad));
  console.log("  rects:", JSON.stringify(e.rects));
}
