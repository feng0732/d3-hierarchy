import {hierarchy, treemap, treemapBinary} from "../src/index.js";
import realBinary from "../src/treemap/binary.js";
const w = [9007199254740996, 10000000000000002, 10000000000000004, 4094, 31, 0];
// exact float sums
const S=[0]; for (const x of w) S.push(S[S.length-1]+x);
let P=0; for (let i=w.length-1;i>=0;--i) P+=w[i];
console.log("weights:", w.map(String));
console.log("forward sums S:", S.map(String));
console.log("P reverse =", String(P), " F forward =", String(S[6]), " F-P =", S[6]-P);
console.log("ULP at P:", Math.pow(2, Math.floor(Math.log2(P))-52));

// pipeline
const root = hierarchy({children: w.map(v=>({value:v}))}).sum(d=>d.value);
treemap().size([1,1]).tile(treemapBinary)(root);
console.log("\n[pipeline C6] root.value =", root.value);
root.leaves().forEach((d,i)=>console.log(`  #${i} w=${w[i]} [${d.x0}, ${d.y0} -> ${d.x1}, ${d.y1}]`));

// fixed prototype later; also show direct raw
const ch = w.map(v=>({value:v}));
realBinary({value:P, children:ch},0,0,1,1);
console.log("\n[direct C6 with parent.value=P]");
ch.forEach((c,i)=>console.log(`  #${i} w=${w[i]} [${c.x0}, ${c.y0} -> ${c.x1}, ${c.y1}]`));
