// Validation of the repair criteria from hierarchy-binary-split.md.
// Runs the REAL src binary, the minimal consistency patch, and the hardened
// reference fix through:
//   (a) the exact assertions of test/treemap/binary-test.js,
//   (b) every flagship counterexample,
//   (c) 100k randomized extreme-weight vectors with exact geometric audits.
// Exit code != 0 if the hardened fix violates any hard invariant.
import assert from "node:assert/strict";
import realBinary from "../src/treemap/binary.js";
import minimalBinary from "./binary-minimal.js";
import fixedBinary from "./binary-fixed.js";
import {hierarchy, treemap, treemapBinary} from "../src/index.js";
import {round} from "../test/treemap/round.js";

let failures = 0;
function ok(cond, msg) { if (!cond) { failures++; console.error("  ASSERT FAIL:", msg); } }

// ---------- (a) backward compatibility with the shipped binary tests ----------
const expected1 = [
  {x0: 0.00, x1: 3.00, y0: 0.00, y1: 2.00},
  {x0: 0.00, x1: 3.00, y0: 2.00, y1: 4.00},
  {x0: 3.00, x1: 4.71, y0: 0.00, y1: 2.33},
  {x0: 4.71, x1: 6.00, y0: 0.00, y1: 2.33},
  {x0: 3.00, x1: 4.20, y0: 2.33, y1: 4.00},
  {x0: 4.20, x1: 5.40, y0: 2.33, y1: 4.00},
  {x0: 5.40, x1: 6.00, y0: 2.33, y1: 4.00}
];
{
  const root = {value: 24, children: [{value:6},{value:6},{value:4},{value:3},{value:2},{value:2},{value:1}]};
  fixedBinary(root, 0, 0, 6, 4);
  assert.deepStrictEqual(root.children.map(round), expected1);
  console.log("(a1) fixedBinary reproduces binary-test scenario 1 (rounded) OK");
}
{
  const data = {children: [{value:0},{value:0},{value:1}]};
  const root = hierarchy(data).sum(d => d.value);
  treemap().tile(fixedBinary)(root);
  const a = root.leaves().map(d => [d.x0, d.x1, d.y0, d.y1]);
  assert.deepStrictEqual(a, [[0,1,0,0],[1,1,0,0],[0,1,0,1]]);
  console.log("(a2) treemap + fixedBinary reproduces zero-input test exactly OK");
}
// the same zero test must still pass with the real tile (baseline guard)
{
  const root = hierarchy({children: [{value:0},{value:0},{value:1}]}).sum(d => d.value);
  treemap().tile(treemapBinary)(root);
  assert.deepStrictEqual(root.leaves().map(d => [d.x0,d.x1,d.y0,d.y1]), [[0,1,0,0],[1,1,0,0],[0,1,0,1]]);
  console.log("(a3) real treemapBinary zero-input test baseline OK");
}

// ---------- audit helpers ----------
function reverseSum(w) { let s = 0; for (let i = w.length-1; i>=0; --i) s += w[i]; return s; }
function audit(rects, w, W=1, H=1) {
  const issues = [];
  rects.forEach((r,i) => {
    const [x0,y0,x1,y1] = r;
    if (![x0,y0,x1,y1].every(Number.isFinite)) issues.push(`#${i} non-finite`);
    if (Number.isFinite(x0) && Number.isFinite(x1) && x0 > x1) issues.push(`#${i} reversed-x`);
    if (Number.isFinite(y0) && Number.isFinite(y1) && y0 > y1) issues.push(`#${i} reversed-y`);
    if (Number.isFinite(x0)&&Number.isFinite(x1)&&(x0 < 0 || x1 > W)) issues.push(`#${i} x-out-of-bounds`);
    if (Number.isFinite(y0)&&Number.isFinite(y1)&&(y0 < 0 || y1 > H)) issues.push(`#${i} y-out-of-bounds`);
  });
  for (let a=0;a<rects.length;a++) for (let b=a+1;b<rects.length;b++) {
    const A=rects[a], B=rects[b];
    if ([...A,...B].every(Number.isFinite)) {
      const ox = Math.min(A[2],B[2])-Math.max(A[0],B[0]);
      const oy = Math.min(A[3],B[3])-Math.max(A[1],B[1]);
      if (ox > 0 && oy > 0) issues.push(`overlap #${a}#${b}`);
    }
  }
  return issues;
}
function runImpl(impl, w, P) {
  const ch = w.map(v => ({value:v}));
  impl({value: P, children: ch}, 0,0,1,1);
  return ch.map(c => [c.x0,c.y0,c.x1,c.y1]);
}

// ---------- (b) flagship cases ----------
const flagships = [
  {name: "C6 drift (negative residual -4)", w: [9007199254740996,10000000000000002,10000000000000004,4094,31,0]},
  {name: "C8 drift (reversed leaves)", w: [0,10000000000000278,161,10000000000000782,83,4503599627371097,0,0]},
  {name: "B saturation [1e16,1]", w: [1e16,1]},
  {name: "B saturation [2^53,1,1,1]", w: [2**53,1,1,1]},
  {name: "D overflow sum [MAX,MAX,1]", w: [Number.MAX_VALUE,Number.MAX_VALUE,1]},
  {name: "D infinity-ish [1e308,1e308,1]", w: [1e308,1e308,1]},
  {name: "Z all zeros", w: [0,0,0]},
  {name: "Z leading zero run + positive", w: [0,0,0,1]},
  {name: "Z zero sandwich", w: [1,0,1]},
  {name: "mixed extreme", w: [1e20,1e10,1,0,0,1e-20]}
];
console.log("\n(b) flagship cases — hard invariant issue counts [real / minimal / fixed]:");
for (const c of flagships) {
  const P = reverseSum(c.w);
  const rReal = audit(runImpl(realBinary, c.w, P), c.w);
  const rMin = audit(runImpl(minimalBinary, c.w, P), c.w);
  const rFix = audit(runImpl(fixedBinary, c.w, P), c.w);
  console.log(`  ${c.name.padEnd(42)} real=${String(rReal.length).padStart(3)} minimal=${String(rMin.length).padStart(3)} fixed=${String(rFix.length).padStart(3)}`);
  if (rReal.length) console.log(`      real issues: ${rReal.slice(0,4).join("; ")}`);
  if (rMin.length) console.log(`      minimal issues: ${rMin.slice(0,4).join("; ")}`);
  if (rFix.length) { console.log(`      FIXED ISSUES: ${rFix.join("; ")}`); failures++; }
  // Fixed must additionally keep every coordinate ordered & bounded even when
  // weights include overflowing totals / non-finite individual values.
  ok(rFix.length === 0, `fixed clean on ${c.name}`);
}
// explicit I/O contracts for the headline drift case on the FIXED impl
{
  const w = flagships[0].w, P = reverseSum(w);
  const rects = runImpl(fixedBinary, w, P);
  const last = rects[5];
  ok(last[1] <= last[3] && last[1] >= 0 && last[3] <= 1,
     `C6 fixed leaf#5 ordered/in-bounds: ${last}`);
  const leaf4 = rects[4];
  ok(leaf4[3] <= 1 && leaf4[1] <= leaf4[3], `C6 fixed leaf#4 in-bounds: ${leaf4}`);
  console.log("  C6 fixed rects:", JSON.stringify(rects));
}
{
  const w = [0,0,0];
  const rects = runImpl(fixedBinary, w, 0);
  ok(rects.every(r => r[2]===r[0] || r[3]===r[1]), "all-zero fixed: every leaf zero-area");
  ok(audit(rects,w).length===0, "all-zero fixed: audit clean");
  console.log("  all-zero fixed rects:", JSON.stringify(rects));
}
{
  // RC2 representability criterion: [1e16,1] on a unit box — the tiny share
  // ~1e-16 is a representable float extent, so the hardened cut must give the
  // positive-weight leaf a strictly positive (sub-ULP-scale) rect.
  const w = [1e16, 1];
  const rects = runImpl(fixedBinary, w, reverseSum(w));
  const areas = rects.map(r => Math.max(0,r[2]-r[0]) * Math.max(0,r[3]-r[1]));
  ok(areas[0] > 0 && areas[1] > 0, `saturation [1e16,1] fixed: both positive-weight leaves have positive area, areas=${areas}`);
  ok(audit(rects,w).length === 0, "saturation [1e16,1] fixed: audit clean");
  console.log("  [1e16,1] fixed rects:", JSON.stringify(rects), "areas:", areas.map(a=>a.toExponential(3)));
}

// ---------- (c) randomized fuzz ----------
console.log("\n(c) randomized invariant fuzz (100000 vectors) ...");
const scales = [0,1,2,3,10,100,1e-6,1e-12,1e-100,1e-200,Number.MIN_VALUE,
                1e15,2**53,2**53+1,2**53+2,2**54,1e16,1e17,1e18,1e20,1e100,1e200,1e308,Number.MAX_VALUE];
function rw() {
  const r = Math.random();
  if (r < 0.3) return 0;
  const s = scales[Math.floor(Math.random()*scales.length)];
  if (s === 0) return 0;
  const m = 1 + Math.floor(Math.random()*10000);
  const v = s * m;
  return Number.isFinite(v) ? v : (Math.random() < 0.5 ? Number.MAX_VALUE : 1e308);
}
const stats = {real: {bad:0, examples:[]}, minimal: {bad:0, examples:[]}, fixed: {bad:0, examples:[]}};
const N = 100000;
for (let t=0;t<N;t++) {
  const n = 2 + Math.floor(Math.random()*10);
  const w = Array.from({length:n}, rw);
  const P = reverseSum(w);
  for (const [name, impl] of [["real",realBinary],["minimal",minimalBinary],["fixed",fixedBinary]]) {
    let rects;
    try { rects = runImpl(impl, w, P); } catch(e) { stats[name].bad++; if (stats[name].examples.length<5) stats[name].examples.push({w, err:String(e)}); continue; }
    const iss = audit(rects, w);
    if (iss.length) { stats[name].bad++; if (stats[name].examples.length<5) stats[name].examples.push({w, iss: iss.slice(0,3), rects: rects.map(r=>r.map(x=>Number.isFinite(x)?x:String(x)))}); }
  }
}
for (const [name, s] of Object.entries(stats)) {
  console.log(`  ${name.padEnd(8)} vectors with hard invariant violations: ${s.bad}/${N}`);
  for (const e of s.examples.slice(0,3)) console.log(`      ${JSON.stringify(e).slice(0,400)}`);
}
ok(stats.fixed.bad === 0, `hard invariants hold for fixed on all ${N} fuzz vectors`);
if (stats.fixed.bad) failures++;

// ---------- (d) fuzz through the full public pipeline with fixed tile ----------
console.log("\n(d) full treemap pipeline fuzz with fixed tile (20000 vectors) ...");
let pipeBad = 0; const pipeEx = [];
for (let t=0;t<20000;t++) {
  const n = 2 + Math.floor(Math.random()*10);
  const w = Array.from({length:n}, rw);
  const root = hierarchy({children: w.map(v=>({value:v}))}).sum(d=>d.value);
  try { treemap().size([1,1]).tile(fixedBinary)(root); } catch(e) { pipeBad++; if (pipeEx.length<5) pipeEx.push({w,err:String(e)}); continue; }
  const rects = root.leaves().map(d=>[d.x0,d.y0,d.x1,d.y1]);
  const iss = audit(rects, w);
  if (iss.length) { pipeBad++; if (pipeEx.length<5) pipeEx.push({w, iss: iss.slice(0,3)}); }
}
console.log(`  pipeline+fixed violations: ${pipeBad}/20000`);
for (const e of pipeEx.slice(0,3)) console.log(`      ${JSON.stringify(e).slice(0,400)}`);
ok(pipeBad === 0, "full pipeline with fixed tile clean on 20000 vectors");
if (pipeBad) failures++;

console.log(`\n${failures === 0 ? "ALL REPAIR-CRITERIA CHECKS PASSED" : failures + " CHECK(S) FAILED"}`);
process.exit(failures === 0 ? 0 : 1);
