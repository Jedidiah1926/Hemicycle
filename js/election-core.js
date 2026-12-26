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
  const chambers = ["house", "senate", "third"];
  function thresholdFor(bill, ch) {
    const c = bill?.chamberThresholds?.[ch];
    if (c?.numer && c.denom) return { threshold: c.numer / c.denom, numer: c.numer, denom: c.denom };
    return { threshold: bill?.threshold || 0.5, numer: bill?.numer, denom: bill?.denom };
  }
  function requiredSeats(total, threshold) {
    return threshold >= 1 ? total : Math.floor(total * threshold) + 1;
  }
  function status(b, active, veto) {
    if (b.committeeStatus === "fail" && (b.tabledTo || "parliament") === "parliament") return "failed";
    if (active.some((c) => b[`${c}Status`] === "fail" || c !== "house" && b[`${c}Status`] === "skip")) return "failed";
    if (!active.every((c) => b[`${c}Status`] === "pass")) return "pending";
    if (veto !== "none" && !(b.isNoConfidence && veto === "pm")) {
      if (b.vetoStatus === "vetoed") return "vetoed";
      if (b.vetoStatus !== "signed") return "awaiting_veto";
    }
    return "passed";
  }
  function blocked(b, ch, active) {
    const i = active.indexOf(ch);
    if (i < 0) return "inactive";
    const prior = active.slice(0, i).map((c) => b[`${c}Status`]);
    if (prior.includes("fail") || prior.includes("skip")) return "failed";
    if (prior.includes("pending")) return "waiting";
    const current = b[`${ch}Status`];
    return current && current !== "pending" ? "recorded" : null;
  }
  function vacant(d) {
    return d.partyId == null && d.partyName === "Vacant";
  }
  function tally(rows, eligible, vote) {
    const counts = { yea: 0, nay: 0, abs: 0, total: 0 };
    rows.forEach((d, i) => {
      if (!eligible(d)) return;
      counts.total++;
      const v = vote(d, i);
      if (v === "yea" || v === "nay" || v === "abs") counts[v]++;
    });
    return counts;
  }
  function chamberCount(seats, votes, cast) {
    return tally(
      seats,
      (d) => !vacant(d) && d.partyStatus !== "banned",
      (_, i) => !cast || cast.has(i) ? votes[i] : void 0
    );
  }
  function council(rows, votes, threshold) {
    const counts = tally(rows, (d) => !d.vacant, (d) => votes[d.voteKey]);
    const required = requiredSeats(counts.total, threshold);
    return { ...counts, required, result: counts.yea >= required ? "pass" : "fail" };
  }
  function resolve(b, ch, active, counts, at) {
    const error = blocked(b, ch, active);
    if (error) throw Error(error);
    const rule = thresholdFor(b, ch);
    const required = requiredSeats(counts.total, rule.threshold);
    const result = counts.yea >= required ? "pass" : "fail";
    const vote = { ...counts, required };
    const patch = {};
    patch[`${ch}Status`] = result;
    patch[`${ch}Vote`] = vote;
    const skipped = result === "fail" ? active.slice(active.indexOf(ch) + 1) : [];
    for (const c of skipped) {
      patch[`${c}Status`] = "skip";
      patch[`${c}Vote`] = null;
    }
    return { patch, history: [
      { chamber: ch, result, date: b.voteDate || "", ...vote, ...rule, at },
      ...skipped.map((chamber) => ({ chamber, result: "skip", date: "", at }))
    ] };
  }
  function committeeTally(seats) {
    return tally(seats, () => true, (seat) => seat.v);
  }
  function committee(seats, composition) {
    const { yea, nay, abs } = committeeTally(seats);
    const stances = Object.fromEntries(composition.map((p) => {
      const t = committeeTally(seats.filter((s) => String(s.pid) === String(p.id)));
      const options = ["yea", "nay", "abs"];
      return [p.id, options.reduce((a, k) => t[k] > t[a] ? k : a)];
    }));
    const total = composition.reduce((sum, p) => sum + p.n, 0);
    const required = requiredSeats(total, 0.5);
    return { yea, nay, abs, total, required, stances, result: yea >= required ? "pass" : "fail" };
  }
  function suggest(tags, committees) {
    const keys = tags.map((t) => t.trim());
    return committees.find((c) => c.tags?.some((t) => keys.includes(t))) ?? null;
  }
  function propose(draft, parent, councilMode, committees) {
    const selected = councilMode ? null : suggest(draft.tags, committees);
    return {
      ...draft,
      version: parent ? (parent.version || 1) + 1 : 1,
      parentBillId: parent?.id ?? null,
      isAmendment: !!parent,
      voteHistory: [],
      houseStatus: "pending",
      senateStatus: "pending",
      thirdStatus: "pending",
      houseVote: null,
      senateVote: null,
      thirdVote: null,
      tabledTo: councilMode ? "council" : "parliament",
      committeeId: selected?.id ?? null,
      committeeStatus: selected ? "pending" : null,
      committeeVote: null
    };
  }
  function reviewBlock(b, hasCommittee) {
    if (!hasCommittee || (b.tabledTo || "parliament") !== "parliament" || b.committeeStatus === "pass") return null;
    return b.committeeStatus === "fail" ? "failed" : "waiting";
  }
  const legislation = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
    __proto__: null,
    blocked,
    chamberCount,
    chambers,
    committee,
    committeeTally,
    council,
    propose,
    requiredSeats,
    resolve,
    reviewBlock,
    status,
    suggest,
    tally,
    thresholdFor,
    vacant
  }, Symbol.toStringTag, { value: "Module" }));
  function restoreBills(current, legacy) {
    const source = Array.isArray(current) ? current : Array.isArray(legacy) ? legacy : [];
    return source.map((b) => ({
      tags: [],
      threshold: 0.5,
      numer: null,
      denom: null,
      thirdStatus: "pending",
      thirdVote: null,
      voteDate: "",
      version: 1,
      parentBillId: null,
      isAmendment: false,
      voteHistory: [],
      vetoStatus: "pending",
      tabledTo: "parliament",
      ...b
    }));
  }
  exports.computeListSeats = computeListSeats;
  exports.largestRemainderAlloc = largestRemainderAlloc;
  exports.legislation = legislation;
  exports.restoreBills = restoreBills;
  Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
  return exports;
})({});
