// Defaults shared by the live loader and the read-only migration adapter.
// Preserve extensions and old vote snapshots, including omitted total/required.
export function restoreBills<T extends object>(current: T[] | undefined, legacy: T[] | undefined) {
  const source = Array.isArray(current) ? current : Array.isArray(legacy) ? legacy : []
  return source.map(b => ({
    tags: [], threshold: 0.5, numer: null, denom: null, thirdStatus: 'pending',
    thirdVote: null, voteDate: '', version: 1, parentBillId: null, isAmendment: false,
    voteHistory: [], vetoStatus: 'pending', tabledTo: 'parliament', ...b
  }))
}
