import fixed from "./binary-fixed.js";
import minimal from "./binary-minimal.js";
import real from "../src/treemap/binary.js";
function show(impl, w, name) {
  const ch = w.map(v=>({value:v}));
  let P=0; for (let i=w.length-1;i>=0;--i) P+=w[i];
  impl({value:P, children:ch},0,0,1,1);
  console.log(`\n[${name}] w=${JSON.stringify(w)}`);
  ch.forEach((c,i)=>console.log(`  #${i} w=${w[i]} [${c.x0},${c.y0} -> ${c.x1},${c.y1}] area=${Math.max(0,c.x1-c.x0)*Math.max(0,c.y1-c.y0)}`));
}
show(real, [1e16,1], "real [1e16,1]");
show(minimal, [1e16,1], "minimal [1e16,1]");
show(fixed, [1e16,1], "fixed [1e16,1]");
show(real, [0,0,8,0,2**53,1,0], "real compact-sat");
show(fixed, [0,0,8,0,2**53,1,0], "fixed compact-sat");
