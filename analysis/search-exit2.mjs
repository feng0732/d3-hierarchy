// Focused search for the ORDER-REVERSAL class with finite, non-overflowing
// totals: a selected cut coordinate strictly outside its parent interval.
// Distinguishes exit events (finite cut out of range) from non-finite events.
import realBinary from "../src/treemap/binary.js";

function reverseSum(w) { let s = 0; for (let i = w.length - 1; i >= 0; --i) s += w[i]; return s; }

// Pure mirror returning all cut records with exact same arithmetic.
function cuts(weights, P) {
  const n = weights.length;
  const sums = [0];
  for (let i = 0; i < n; ++i) sums[i+1] = sums[i] + weights[i];
  const recs = [];
  (function part(i, j, value, x0, y0, x1, y1) {
    if (i >= j - 1) return;
    const off = sums[i], T = value/2 + off;
    let k = i+1, hi = j-1;
    while (k < hi) { const m = k+hi>>>1; if (sums[m] < T) k = m+1; else hi = m; }
    if ((T - sums[k-1]) < (sums[k] - T) && i+1 < k) --k;
    const VL = sums[k] - off, VR = value - VL;
    if ((x1-x0) > (y1-y0)) {
      const xk = value ? (x0*VR + x1*VL)/value : x1;
      recs.push({i,j,k,VL,VR,axis:"x",c:xk,lo:x0,hi:x1});
      part(i,k,VL,x0,y0,xk,y1); part(k,j,VR,xk,y0,x1,y1);
    } else {
      const yk = value ? (y0*VR + y1*VL)/value : y1;
      recs.push({i,j,k,VL,VR,axis:"y",c:yk,lo:y0,hi:y1});
      part(i,k,VL,x0,y0,x1,yk); part(k,j,VR,x0,yk,x1,y1);
    }
  })(0,n,P,0,0,1,1);
  return {recs, sums};
}

function realRects(w, P) {
  const ch = w.map(v => ({value:v}));
  try { realBinary({value:P, children:ch}, 0,0,1,1); } catch(e) { return {threw:String(e)}; }
  return {rects: ch.map(c => [c.x0,c.y0,c.x1,c.y1])};
}

let predicateHits = 0, exitHits = 0, tested = 0;
const exitExamples = [], predExamples = [];
const anchors = [1, 2**53, 2**53+1, 2**53+2, 2**54, 1e15, 1e16, 1e17, 1e18, 1e20, 1e100, 1e200];
const smalls = [0, 1, 2, 3, 7, 1e-6, 1e-12, 1e-100, Number.MIN_VALUE];

function gen() {
  const n = 2 + Math.floor(Math.random()*10);
  const w = [];
  const mode = Math.random();
  for (let i = 0; i < n; i++) {
    const r = Math.random();
    if (r < 0.3) w.push(0);
    else if (mode < 0.4) { // anchor-scale + tiny neighbors (FP saturation)
      const a = anchors[Math.floor(Math.random()*anchors.length)];
      const s = smalls[Math.floor(Math.random()*smalls.length)];
      w.push(Math.random() < 0.5 ? a : (Math.random() < 0.5 ? s : a * (1 + Math.floor(Math.random()*5))));
    } else if (mode < 0.7) { // integer-ish around ULP boundaries
      const base = [0, 2**50, 2**52, 2**53, 2**53+2, 2**54, 1e15, 1e16][Math.floor(Math.random()*8)];
      w.push(base + Math.floor(Math.random()*1000));
    } else { // log-uniform moderate
      const e = -300 + Math.random()*420; // 1e-300 .. 1e120
      w.push(Math.pow(10, e) * (1 + Math.random()));
    }
  }
  return w;
}

for (let t = 0; t < 2000000; t++) {
  const w = gen();
  const P = reverseSum(w);
  const F = w.reduce((a,b)=>a+b,0);
  if (!Number.isFinite(P) || !Number.isFinite(F)) continue;
  tested++;
  const {recs, sums} = cuts(w, P);
  // predicate: any prefix sum exceeds the reverse total P
  let pred = false;
  for (let k = 1; k < w.length; k++) if (sums[k] > P) { pred = true; break; }
  if (pred) {
    predicateHits++;
    if (predExamples.length < 10) predExamples.push({w, P, F, over: sums.map((s,k)=>[k,s]).filter(([,s])=>s>P)});
  }
  const exit = recs.find(r => Number.isFinite(r.c) && (r.c < r.lo || r.c > r.hi));
  if (exit) {
    exitHits++;
    if (exitExamples.length < 10) {
      const conf = realRects(w, P);
      exitExamples.push({w, P, F, exit, conf});
    }
  }
}
console.log(`tested=${tested} predicate(S[k]>P) hits=${predicateHits} real exit cuts=${exitHits}`);
console.log("\n--- predicate examples ---");
for (const e of predExamples) console.log(JSON.stringify(e));
console.log("\n--- exit examples (confirmed against real binary) ---");
for (const e of exitExamples) console.log(JSON.stringify(e, null, 1));
