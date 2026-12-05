// Empirical probe for src/treemap/binary.js split-point pathology.
// Runs the REAL implementation (direct tile call + full hierarchy/treemap pipeline)
// and checks input/output invariants. Analysis-only script.
import binary from "../src/treemap/binary.js";
import {hierarchy, treemap, treemapBinary} from "../src/index.js";

const EPS = 1e-9;

function rectArea(r) { return Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0); }

function check(leaves, W, H, label) {
  const findings = [];
  const span = Math.max(W, H, 1);
  let areaSum = 0;
  for (const l of leaves) {
    areaSum += rectArea(l);
    if (![l.x0, l.y0, l.x1, l.y1].every(Number.isFinite))
      findings.push(`NaN/Infinity coords on leaf #${l.i} w=${l.w}: ${JSON.stringify([l.x0,l.y0,l.x1,l.y1])}`);
    if (l.x0 < -EPS*span || l.x1 > W + EPS*span || l.y0 < -EPS*span || l.y1 > H + EPS*span)
      findings.push(`out-of-bounds leaf #${l.i} w=${l.w}: rect=${fmt(l)} root=${W}x${H}`);
    if (l.x0 > l.x1 + EPS*span || l.y0 > l.y1 + EPS*span)
      findings.push(`reversed interval leaf #${l.i} w=${l.w}: rect=${fmt(l)}`);
    if (l.w > 0 && (l.x1 === l.x0 || l.y1 === l.y0))
      findings.push(`POSITIVE-WEIGHT EMPTY leaf #${l.i} w=${l.w}: rect=${fmt(l)}`);
    if (l.w === 0 && rectArea(l) > 0)
      findings.push(`ZERO-WEIGHT POSITIVE-AREA leaf #${l.i}: rect=${fmt(l)} area=${rectArea(l)}`);
  }
  // pairwise positive-area overlap
  for (let a = 0; a < leaves.length; a++) for (let b = a+1; b < leaves.length; b++) {
    const A = leaves[a], B = leaves[b];
    const ox = Math.min(A.x1,B.x1) - Math.max(A.x0,B.x0);
    const oy = Math.min(A.y1,B.y1) - Math.max(A.y0,B.y0);
    if (ox > EPS*span && oy > EPS*span)
      findings.push(`OVERLAP leaves #${A.i}(w=${A.w}) & #${B.i}(w=${B.w}): intersection ${ox.toExponential(3)} x ${oy.toExponential(3)}`);
  }
  const rootArea = W*H;
  if (Math.abs(areaSum - rootArea) > EPS*rootArea + EPS)
    findings.push(`AREA NON-CONSERVATION: sumLeafArea=${areaSum} rootArea=${rootArea} relErr=${Math.abs(areaSum-rootArea)/rootArea}`);
  return findings;
}

function fmt(l) {
  return `[${num(l.x0)},${num(l.y0)} -> ${num(l.x1)},${num(l.y1)}]`;
}
function num(x) { return Math.abs(x) < 1e-12 ? x.toExponential(4) : (Math.round(x*1e6)/1e6).toString(); }

// ---- Direct call to the actual tile function ----
function runDirect(weights, {W=1, H=1, parentValue} = {}) {
  const children = weights.map(w => ({value: w}));
  const pv = parentValue ?? weights.reduce((a,b) => a + b, 0);
  const parent = {value: pv, children};
  binary(parent, 0, 0, W, H);
  return children.map((c,i) => ({i, w: weights[i], x0:c.x0, y0:c.y0, x1:c.x1, y1:c.y1}));
}

// ---- Full public pipeline: hierarchy.sum (reverse-order FP sum) + treemap ----
function runPipeline(weights, {W=1, H=1} = {}) {
  const data = {children: weights.map(w => ({value: w}))};
  const root = hierarchy(data).sum(d => d.value);
  const tm = treemap().size([W, H]).tile(treemapBinary);
  tm(root);
  return root.leaves().map((d,i) => ({i, w: d.value, x0:d.x0, y0:d.y0, x1:d.x1, y1:d.y1}))
    .map((l,idx) => ({...l, i: idx}));
}

function showCase(title, weights, opts={}) {
  console.log("\n================================================================");
  console.log(`CASE: ${title}`);
  console.log(`weights = ${JSON.stringify(weights)}  opts=${JSON.stringify(opts)}`);
  for (const [mode, runner] of [["direct", () => runDirect(weights, opts)], ["pipeline", () => runPipeline(weights, opts)]]) {
    const leaves = runner();
    const f = check(leaves, opts.W ?? 1, opts.H ?? 1);
    console.log(`--- ${mode} (parent.value=${mode==="direct" ? (opts.parentValue ?? weights.reduce((a,b)=>a+b,0)) : "<hierarchy.sum>"}):`);
    for (const l of leaves) console.log(`  #${l.i} w=${String(l.w).padEnd(10)} ${fmt(l)} area=${rectArea(l).toExponential(4)}`);
    console.log(f.length ? `  FINDINGS:\n    ${f.join("\n    ")}` : "  invariants OK");
  }
}

// ---- Hand-picked counterexamples ----
showCase("extreme ratio 1e16 vs 1 (FP saturation of prefix sums)", [1e16, 1]);
showCase("extreme ratio with leading smalls", [1, 1, 1e16]);
showCase("MAX_VALUE vs 1", [Number.MAX_VALUE, 1]);
showCase("1e308 run vs unit", [1e308, 1, 1]);
showCase("consecutive leading zeros x3 + positive", [0, 0, 0, 1]);
showCase("zeros sandwich positive", [1, 0, 1]);
showCase("zero-positive-zero", [0, 1, 0]);
showCase("long zero run middle", [5, 0, 0, 0, 0, 7]);
showCase("all zeros", [0, 0, 0]);
showCase("zeros tail", [1, 2, 0, 0]);
showCase("huge then long zero run then small", [1e18, 0, 0, 0, 3]);
showCase("powers around ULP boundary", [2**53, 1, 1, 1]);
showCase("mixed extreme scales", [1e20, 1e10, 1, 0, 0, 1e-20]);
showCase("negative weight (out of contract but accepted)", [10, -5, 5]);

// ---- Exhaustive small alphabet search on the REAL pipeline ----
console.log("\n================================================================");
console.log("EXHAUSTIVE SEARCH: sequences over alphabet [0,1,2] length 2..7 (pipeline)");
const alpha = [0, 1, 2];
let bad = 0, total = 0;
const examples = [];
function* seqs(n) {
  if (n === 0) { yield []; return; }
  for (const a of alpha) for (const rest of seqs(n-1)) yield [a, ...rest];
}
for (let n = 2; n <= 7; n++) {
  for (const w of seqs(n)) {
    total++;
    let leaves;
    try { leaves = runPipeline(w); } catch (e) { examples.push({w, err: String(e)}); bad++; continue; }
    const f = check(leaves, 1, 1);
    const serious = f.filter(x => /EMPTY|reversed|OUT-OF|NaN|OVERLAP|NON-CONSERVATION/.test(x));
    if (serious.length) { bad++; if (examples.length < 12) examples.push({w, f: serious}); }
  }
}
console.log(`total=${total} sequences, with serious findings=${bad}`);
for (const e of examples) console.log("  ", JSON.stringify(e));

// ---- Randomized extreme-weight search ----
console.log("\n================================================================");
console.log("RANDOM EXTREME SEARCH (pipeline + direct, 20000 vectors)");
let rbad = 0; const rex = [];
const scales = [0, 1, 2, 10, 1e-6, 1e-12, 1e15, 2**53, 2**53+2, 1e16, 1e18, 1e20, 1e100, 1e308, Number.MAX_VALUE, Number.MIN_VALUE];
function randWeight() {
  const r = Math.random();
  if (r < 0.35) return 0;
  const s = scales[Math.floor(Math.random()*scales.length)];
  const mul = 1 + Math.floor(Math.random()*1000);
  return s === 0 ? 0 : s * mul;
}
for (let t = 0; t < 20000; t++) {
  const n = 2 + Math.floor(Math.random()*8);
  const w = Array.from({length:n}, randWeight);
  for (const mode of ["pipe","direct"]) {
    let leaves;
    try { leaves = mode==="pipe" ? runPipeline(w) : runDirect(w); } catch(e) { if (rex.length<10) rex.push({w, mode, err:String(e)}); rbad++; continue; }
    const f = check(leaves, 1, 1).filter(x => /EMPTY|reversed|OUT-OF|NaN|OVERLAP|NON-CONSERVATION/.test(x));
    if (f.length) { rbad++; if (rex.length < 15) rex.push({w, mode, f: f.slice(0,3), leaves: leaves.map(l=>fmt(l))}); }
  }
}
console.log(`random trials with findings=${rbad}`);
for (const e of rex) console.log("  ", JSON.stringify(e));
