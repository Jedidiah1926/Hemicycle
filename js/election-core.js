var HemiElection = (function(exports) {
  "use strict";
  function empty(weights) {
    return Object.fromEntries(weights.map(({ id }) => [id, 0]));
  }
  function largestRemainderAlloc(weights, total) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    const sum = eligible.reduce((n, p) => n + p.w, 0);
    if (!sum || total <= 0) return result;
    let left = total;
    const order = eligible.map(({ id, w }) => {
      const quota = w / sum * total;
      result[id] = Math.floor(quota);
      left -= result[id];
      return { id, remainder: quota - result[id] };
    }).sort((a, b) => b.remainder - a.remainder);
    for (const { id } of order) {
      if (left <= 0) break;
      result[id]++;
      left--;
    }
    return result;
  }
  function computeListSeats(weights, districtWins, pool, total, compensationPct = 100) {
    const result = empty(weights);
    const eligible = weights.filter((p) => p.w > 0);
    if (!eligible.length || !Number.isSafeInteger(pool) || pool <= 0) return result;
    const parallel = largestRemainderAlloc(eligible, pool);
    const target = largestRemainderAlloc(eligible, total);
    const rate = Math.max(0, Math.min(100, compensationPct ?? 100)) / 100;
    let left = pool;
    const order = eligible.map(({ id }) => {
      const shortfall = Math.max(0, target[id] - (districtWins[id] ?? 0));
      const quota = parallel[id] + (shortfall - parallel[id]) * rate;
      result[id] = Math.floor(quota);
      left -= result[id];
      return { id, remainder: quota - result[id] };
    });
    const step = left < 0 ? -1 : 1;
    order.sort((a, b) => step * (b.remainder - a.remainder));
    while (left !== 0) {
      for (const { id } of order) {
        if (!left) break;
        if (step < 0 && result[id] === 0) continue;
        result[id] += step;
        left -= step;
      }
    }
    return result;
  }
  exports.computeListSeats = computeListSeats;
  exports.largestRemainderAlloc = largestRemainderAlloc;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});
