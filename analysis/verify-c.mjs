// Verify the Class-C drift counterexample through BOTH direct tile and the
// full public pipeline, with EXACT reversal / bounds predicates.
import realBinary from "../src/treemap/binary.js";
import {hierarchy, treemap, treemapBinary} from "../src/index.js";

const w = [0, 10000000000000278, 161, 10000000000000782, 83, 4503599627371097, 0, 0];

function exactCheck(rects, W=1, H=1) {
  const issues = [];
  rects.forEach((r, i) => {
    const [x0,y0,x1,y1] = r;
    if (![x0,y0,x1,y1].every(Number.isFinite)) issues.push(`#${i} NONFINITE ${r}`);
    if (x0 > x1) issues.push(`#${i} REVERSED-X ${r} (x0-x1=${x0-x1})`);
    if (y0 > y1) issues.push(`#${i} REVERSED-Y ${r} (y0-y1=${y0-y1})`);
    if (x0 < 0 || x1 > W || y0 < 0 || y1 > H) issues.push(`#${i} OUT-OF-BOUNDS ${r}`);
    if (w[i] > 0 && (x0 === x1 || y0 === y1)) issues.push(`#${i} POSITIVE-W EMPTY w=${w[i]} ${r}`);
  });
  // exact pairwise positive-area overlap
  for (let a=0;a<rects.length;a++) for (let b=a+1;b<rects.length;b++) {
    const [ax0,ay0,ax1,ay1]=rects[a], [bx0,by0,bx1,by1]=rects[b];
    const ox = Math.min(ax1,bx1)-Math.max(ax0,bx0), oy = Math.min(ay1,by1)-Math.max(ay0,by0);
    if (ox > 0 && oy > 0) issues.push(`OVERLAP #${a}#${b} intersection ${ox} x ${oy}`);
  }
  return issues;
}

// 1) direct
const kids = w.map(v => ({value:v}));
const P = (() => { let s=0; for (let i=w.length-1;i>=0;--i) s+=w[i]; return s; })();
console.log("P reverse =", P, " forward =", w.reduce((a,b)=>a+b,0));
realBinary({value:P, children:kids}, 0,0,1,1);
const directRects = kids.map(c => [c.x0,c.y0,c.x1,c.y1]);
console.log("\n[direct treemapBinary]");
directRects.forEach((r,i)=>console.log(`  #${i} w=${w[i]}  [${r.join(", ")}]`));
console.log("ISSUES:", exactCheck(directRects).length ? "\n  "+exactCheck(directRects).join("\n  ") : "none");

// 2) full pipeline (includes treemap/index.js per-node clamp + padding)
const root = hierarchy({children: w.map(v => ({value:v}))}).sum(d => d.value);
console.log("\npipeline root.value =", root.value);
treemap().size([1,1]).tile(treemapBinary)(root);
const leaves = root.leaves();
const pipeRects = leaves.map(d => [d.x0,d.y0,d.x1,d.y1]);
console.log("[full treemap pipeline] leaves order:");
pipeRects.forEach((r,i)=>console.log(`  #${i} w=${leaves[i].value}  [${r.join(", ")}]`));
console.log("ISSUES:", exactCheck(pipeRects).length ? "\n  "+exactCheck(pipeRects).join("\n  ") : "none");
