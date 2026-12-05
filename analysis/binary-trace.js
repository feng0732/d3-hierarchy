// Instrumented verbatim copy of src/treemap/binary.js with split tracing.
// Used ONLY to explain decisions; all leaf geometry in probe.mjs comes from
// the real src/treemap/binary.js.
export default function traceBinary(parent, x0, y0, x1, y1, label = "root") {
  var nodes = parent.children,
      i, n = nodes.length,
      sum, sums = new Array(n + 1);

  for (sums[0] = sum = i = 0; i < n; ++i) {
    sums[i + 1] = sum += nodes[i].value;
  }

  console.log(`[trace ${label}] sums=${sums.map(s => Number.isFinite(s) ? s.toExponential(6) : String(s))}`);

  partition(0, n, parent.value, x0, y0, x1, y1, 0);

  function partition(i, j, value, x0, y0, x1, y1, depth) {
    var pad = "  ".repeat(depth);
    if (i >= j - 1) {
      var node = nodes[i];
      node.x0 = x0, node.y0 = y0;
      node.x1 = x1, node.y1 = y1;
      console.log(`${pad}LEAF #${i} w=${nodes[i].value} rect=[${x0},${y0} -> ${x1},${y1}]`);
      return;
    }

    var valueOffset = sums[i],
        valueTarget = (value / 2) + valueOffset,
        k = i + 1,
        hi = j - 1;

    while (k < hi) {
      var mid = k + hi >>> 1;
      if (sums[mid] < valueTarget) k = mid + 1;
      else hi = mid;
    }

    var beforeAdjustK = k;
    var closerLeft = (valueTarget - sums[k - 1]) < (sums[k] - valueTarget);
    if (closerLeft && i + 1 < k) --k;

    var valueLeft = sums[k] - valueOffset,
        valueRight = value - valueLeft;

    var axis = (x1 - x0) > (y1 - y0) ? "vertical(x-cut)" : "horizontal(y-cut)";
    var cut;
    if ((x1 - x0) > (y1 - y0)) {
      var xk = value ? (x0 * valueRight + x1 * valueLeft) / value : x1;
      cut = `xk=${xk}`;
      if (!(xk >= x0 && xk <= x1)) console.log(`${pad}  !! CUT OUT OF INTERVAL xk=${xk} outside [${x0},${x1}] (VL=${valueLeft}, VR=${valueRight}, V=${value})`);
      console.log(`${pad}SPLIT [${i},${j}) V=${fmtV(value)} rect=[${x0},${y0}->${x1},${y1}] w=${x1-x0} h=${y1-y0} axis=${axis} T=${fmtV(valueTarget)} searchK=${beforeAdjustK} closerLeft=${closerLeft} finalK=${k} VL=${fmtV(valueLeft)} VR=${fmtV(valueRight)} ${cut}`);
      partition(i, k, valueLeft, x0, y0, xk, y1, depth+1);
      partition(k, j, valueRight, xk, y0, x1, y1, depth+1);
    } else {
      var yk = value ? (y0 * valueRight + y1 * valueLeft) / value : y1;
      cut = `yk=${yk}`;
      if (!(yk >= y0 && yk <= y1)) console.log(`${pad}  !! CUT OUT OF INTERVAL yk=${yk} outside [${y0},${y1}] (VL=${valueLeft}, VR=${valueRight}, V=${value})`);
      console.log(`${pad}SPLIT [${i},${j}) V=${fmtV(value)} rect=[${x0},${y0}->${x1},${y1}] w=${x1-x0} h=${y1-y0} axis=${axis} T=${fmtV(valueTarget)} searchK=${beforeAdjustK} closerLeft=${closerLeft} finalK=${k} VL=${fmtV(valueLeft)} VR=${fmtV(valueRight)} ${cut}`);
      partition(i, k, valueLeft, x0, y0, x1, yk, depth+1);
      partition(k, j, valueRight, x0, yk, x1, y1, depth+1);
    }
  }
}

function fmtV(v) {
  if (v === 0) return "0";
  if (!Number.isFinite(v)) return String(v);
  if (Math.abs(v) >= 1e-4 || Math.abs(v) < 1e-6) return v.toExponential(4);
  return String(Math.round(v*1e6)/1e6);
}
