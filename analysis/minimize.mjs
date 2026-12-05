// Find the MINIMAL finite-weight Class-C counterexample (fewest nodes,
// smallest magnitudes) producing a real cut exit / reversed interval,
// confirmed against the real binary and the full pipeline.
import realBinary from "../src/treemap/binary.js";
import {hierarchy, treemap, treemapBinary} from "../src/index.js";

function reverseSum(w) { let s = 0; for (let i = w.length - 1; i >= 0; --i) s += w[i]; return s; }

function mirrorExit(w, P) {
  const n = w.length, sums = [0];
  for (let i = 0; i < n; ++i) sums[i+1] = sums[i] + w[i];
  let exit = null;
  (function part(i,j,value,x0,y0,x1,y1){
    if (i >= j-1 || exit) return;
    const off=sums[i], T=value/2+off; let k=i+1, hi=j-1;
    while(k<hi){const m=k+hi>>>1; if(sums[m]<T)k=m+1;else hi=m;}
    if ((T-sums[k-1]) < (sums[k]-T) && i+1<k) --k;
    const VL=sums[k]-off, VR=value-VL;
    if ((x1-x0)>(y1-y0)) {
      const xk=value?(x0*VR+x1*VL)/value:x1;
      if (Number.isFinite(xk) && (xk<x0||xk>x1)) exit={at:[i,j,k],c:"x",xk,range:[x0,x1],VL,VR,P};
      part(i,k,VL,x0,y0,xk,y1); part(k,j,VR,xk,y0,x1,y1);
    } else {
      const yk=value?(y0*VR+y1*VL)/value:y1;
      if (Number.isFinite(yk) && (yk<y0||yk>y1)) exit={at:[i,j,k],c:"y",yk,range:[y0,y1],VL,VR,P};
      part(i,k,VL,x0,y0,x1,yk); part(k,j,VR,x0,yk,x1,y1);
    }
  })(0,n,P,0,0,1,1);
  return exit;
}

function realBad(w,P) {
  const ch = w.map(v=>({value:v}));
  realBinary({value:P,children:ch},0,0,1,1);
  const bad=[];
  ch.forEach((c,i)=>{ if(c.x0>c.x1||c.y0>c.y1) bad.push(`reverse#${i}`); if(c.x0<0||c.x1>1||c.y0<0||c.y1>1) bad.push(`oob#${i}`); });
  return {bad, rects: ch.map(c=>[c.x0,c.y0,c.x1,c.y1])};
}

// candidate value pool: rounding-sensitive magnitudes + small integers
const pool = new Set();
for (const p of [1,2,3,4,5,7,8,15,16,31,32,63,64,127,128,255,256,1023,1024,4095,4096,
                 2**40, 2**48, 2**50, 2**51, 2**52, 2**53, 2**53+1, 2**53+2, 2**53+4,
                 2**54, 2**54+2, 2**55, 1e12, 1e15, 1e16, 1e16+2, 1e17, 1e18]) {
  pool.add(p); pool.add(p+1); pool.add(p-1); pool.add(p+2); pool.add(p-2);
}
const vals = [...pool].filter(v => Number.isFinite(v) && v >= 0);

const found = [];
function consider(w) {
  const P = reverseSum(w);
  if (!Number.isFinite(P)) return;
  const ex = mirrorExit(w, P);
  if (ex) {
    const rb = realBad(w, P);
    if (rb.bad.length) found.push({w, P, ex, rb});
  }
}

// exhaustive n=3 over pool (pool ~ 120 -> 1.7M combos, too many; sample smartly)
// First: all triples from a small core of rounding-sensitive values
const core = [0,1,2,3,7,8,15,16, 2**52, 2**52+1, 2**53, 2**53+1, 2**53+2, 2**53+3, 2**53+4,
              2**54, 2**54+1, 2**54+2, 2**54+4, 1e15, 1e15+1, 1e16, 1e16+1, 1e16+2, 1e16+4,
              1e17, 1e18, 10**16, 10**16+2, 10**16+4];
for (const a of core) for (const b of core) for (const c of core) consider([a,b,c]);
console.log("n=3 core triples done, found:", found.length);
for (const f of found.slice(0,5)) console.log(JSON.stringify(f));

// randomized n=3..6 over full pool + perturbations
let attempts = 0;
while (found.length < 6 && attempts < 400000) {
  attempts++;
  const n = 3 + Math.floor(Math.random()*4);
  const w = Array.from({length:n}, () => {
    const r = Math.random();
    if (r < 0.25) return 0;
    const v = vals[Math.floor(Math.random()*vals.length)];
    return Math.random() < 0.5 ? v : v * (1 + Math.floor(Math.random()*3));
  });
  consider(w);
}
console.log("random attempts:", attempts, "total found:", found.length);
// rank by n then max magnitude
found.sort((a,b) => a.w.length - b.w.length || Math.max(...a.w)-Math.max(...b.w));
for (const f of found.slice(0, 8)) {
  console.log("\nMINIMAL? w=", JSON.stringify(f.w), " n=", f.w.length, " P=", f.P);
  console.log("  exit:", JSON.stringify(f.ex));
  console.log("  realBad:", f.rb.bad);
  console.log("  rects:", JSON.stringify(f.rb.rects));
}

// Confirm the smallest via full pipeline
const best = found[0];
if (best) {
  const root = hierarchy({children: best.w.map(v=>({value:v}))}).sum(d=>d.value);
  treemap().size([1,1]).tile(treemapBinary)(root);
  console.log("\n[PIPELINE confirm] w=", JSON.stringify(best.w), " root.value=", root.value);
  root.leaves().forEach((d,i)=>console.log(`  #${i} w=${best.w[i]} [${d.x0},${d.y0} -> ${d.x1},${d.y1}]`));
}
