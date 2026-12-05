import traceBinary from "./binary-trace.js";

function trace(weights, parentValue, label) {
  const children = weights.map(w => ({value: w}));
  const parent = {value: parentValue ?? weights.reduce((a,b)=>a+b,0), children};
  console.log("\n########## " + label);
  console.log("weights:", JSON.stringify(weights), " parent.value:", parent.value);
  traceBinary(parent, 0, 0, 1, 1, label);
}

trace([1.41e-10, 0.000203, 0, 9010, 0, 5.87e102, 8.4e-322, 4470000000000000000], undefined, "reversed-interval random case");
trace([1e16, 1], 1e16, "extreme [1e16,1]");
trace([0,0,0], 0, "all zeros");
trace([2**53, 1,1,1], 2**53, "[2^53,1,1,1]");
