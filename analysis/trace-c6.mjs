import traceBinary from "./binary-trace.js";
const w = [9007199254740996, 10000000000000002, 10000000000000004, 4094, 31, 0];
let P = 0; for (let i=w.length-1;i>=0;--i) P += w[i];
const F = w.reduce((a,b)=>a+b,0);
console.log("P(reverse)=", P, " F(forward)=", F, " delta F-P =", F-P);
const children = w.map(v => ({value:v}));
traceBinary({value:P, children}, 0,0,1,1, "C6");
