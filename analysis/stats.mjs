// Categorized failure census for the REAL binary over randomized inputs,
// plus a moderate-scale cohort (no overflow) to isolate drift/reversal from
// NaN overflow. Prints counts used by hierarchy-binary-split.md.
import realBinary from "../src/treemap/binary.js";

function reverseSum(w) { let s = 0; for (let i=w.length-1;i>=0;--i) s+=w[i]; return s; }

function census(w, label) {
  const P = reverseSum(w);
  const ch = w.map(v => ({value:v}));
  let threw = null;
  try { realBinary({value:P, children:ch}, 0,0,1,1); } catch(e) { threw = String(e); }
  let nonFinite=0, reversed=0, oob=0, overlap=0, posEmpty=0, zeroPosArea=0;
  const rects = ch.map(c => [c.x0,c.y0,c.x1,c.y1]);
  rects.forEach((r,i) => {
    const [x0,y0,x1,y1]=r;
    if (![x0,y0,x1,y1].every(Number.isFinite)) { nonFinite++; return; }
    if (x0>x1 || y0>y1) reversed++;
    if (x0<0||x1>1||y0<0||y1>1) oob++;
    if (w[i] > 0 && (x0===x1 || y0===y1)) posEmpty++;
    if (w[i] === 0 && (x1-x0)*(y1-y0) > 0) zeroPosArea++;
  });
  for (let a=0;a<rects.length;a++) for (let b=a+1;b<rects.length;b++) {
    const A=rects[a],B=rects[b];
    if ([...A,...B].every(Number.isFinite)) {
      const ox=Math.min(A[2],B[2])-Math.max(A[0],B[0]), oy=Math.min(A[3],B[3])-Math.max(A[1],B[1]);
      if (ox>0&&oy>0) overlap++;
    }
  }
  return {label, n:w.length, threw, nonFinite, reversed, oob, overlap, posEmpty, zeroPosArea,
          finiteTotal: Number.isFinite(P)};
}

// cohort 1: extreme pool (as validate-fix)
const scales = [0,1,2,3,10,100,1e-6,1e-12,1e-100,1e-200,Number.MIN_VALUE,
                1e15,2**53,2**53+1,2**53+2,2**54,1e16,1e17,1e18,1e20,1e100,1e200,1e308,Number.MAX_VALUE];
function rwExtreme() {
  const r=Math.random();
  if (r<0.3) return 0;
  const s=scales[Math.floor(Math.random()*scales.length)];
  if (s===0) return 0;
  const v=s*(1+Math.floor(Math.random()*10000));
  return Number.isFinite(v)?v:(Math.random()<0.5?Number.MAX_VALUE:1e308);
}
// cohort 2: moderate rounding-sensitive integers (total stays < 2^55, no overflow)
const medPool = [0,1,2,3,7,8,15,16,31,32,63,64,127,128,255,256,1024,4096,
                 2**40,2**48,2**50,2**51,2**52,2**52+1,2**53,2**53+1,2**53+2,2**53+4,
                 2**54,2**54+2, 1e12, 1e15, 1e15+1, 1e16, 1e16+2, 1e16+4];
function rwModerate() {
  if (Math.random()<0.3) return 0;
  const v = medPool[Math.floor(Math.random()*medPool.length)];
  return Math.random()<0.5 ? v : v*(1+Math.floor(Math.random()*3));
}

function runCohort(gen, N, name) {
  const tot = {vectors:N, withNonFinite:0, withReversed:0, withOob:0, withOverlap:0, withPosEmpty:0, withZeroPosArea:0, threw:0};
  const examples = {reversed:[], posEmpty:[]};
  for (let t=0;t<N;t++) {
    const n=2+Math.floor(Math.random()*10);
    const w=Array.from({length:n}, gen);
    const c = census(w, name);
    if (c.threw) tot.threw++;
    if (c.nonFinite) tot.withNonFinite++;
    if (c.reversed) { tot.withReversed++; if (examples.reversed.length<3) examples.reversed.push({w, c}); }
    if (c.oob) tot.withOob++;
    if (c.overlap) tot.withOverlap++;
    if (c.posEmpty) { tot.withPosEmpty++; if (examples.posEmpty.length<3) examples.posEmpty.push({w, c}); }
    if (c.zeroPosArea) tot.withZeroPosArea++;
  }
  console.log(`\n=== ${name} (N=${N}) ===`);
  console.log(JSON.stringify(tot, null, 2));
  for (const [k,exs] of Object.entries(examples)) for (const e of exs) console.log(`  example ${k}:`, JSON.stringify(e).slice(0,600));
}

runCohort(rwExtreme, 50000, "extreme");
runCohort(rwModerate, 50000, "moderate-rounding");
