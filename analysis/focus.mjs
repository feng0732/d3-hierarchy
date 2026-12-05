import binary from "../src/treemap/binary.js";
import {hierarchy, treemap, treemapBinary} from "../src/index.js";

const w = [1.41e-10, 0.000203, 0, 9010, 0, 5.87e102, 8.4e-322, 4470000000000000000];

// 1) direct with explicit parent.value = reverse-order sum (what hierarchy.sum computes)
const data1 = {children: w.map(v => ({value: v}))};
const root1 = hierarchy(data1).sum(d => d.value);
console.log("hierarchy root.value =", root1.value, " forward reduce =", w.reduce((a,b)=>a+b,0));
console.log("child values:", root1.children.map(c => c.value));

// Call the REAL tile the same way treemap does, manually, on the hierarchy root
binary(root1, 0, 0, 1, 1);
console.log("\n[binary on hierarchy root] leaves in leaves() order:");
for (const d of root1.leaves()) {
  console.log(`  w=${d.value}  [${d.x0},${d.y0} -> ${d.x1},${d.y1}]`);
}

// 2) full treemap pipeline
const data2 = {children: w.map(v => ({value: v}))};
const root2 = hierarchy(data2).sum(d => d.value);
treemap().size([1,1]).tile(treemapBinary)(root2);
console.log("\n[full treemap pipeline] leaves:");
for (const d of root2.leaves()) {
  console.log(`  w=${d.value}  [${d.x0},${d.y0} -> ${d.x1},${d.y1}]`);
}

// 3) direct plain parent with parent.value = root1.value
const kids = w.map(v => ({value: v}));
const parent = {value: root1.value, children: kids};
binary(parent, 0, 0, 1, 1);
console.log("\n[direct plain parent, parent.value=root1.value] children order:");
kids.forEach((c,i) => console.log(`  #${i} w=${w[i]}  [${c.x0},${c.y0} -> ${c.x1},${c.y1}]`));
