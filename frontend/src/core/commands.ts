// Local session only. Revisions describe accepted commands, not DOM edits.
export type Envelope<C> = { id:string, expectedRevision:number, command:C }
export type Entry<E> = { id:string, revision:number, event:E }

export function createStream<S,C,E>(state:S, decide:(state:S, command:C)=>E,
    apply:(state:S,event:E)=>void, beforeCommit:()=>void = () => {}) {
  let revision = 0
  let busy = false
  const seen = new Set<string>()
  const listeners = new Set<(entry:Entry<E>)=>void>()

  function commit(entry:Entry<E>, live:boolean) {
    // Store and subscribers must not share mutable payloads.
    const record = structuredClone(entry)
    const payload = structuredClone(record.event)
    if (live) beforeCommit()
    apply(state,payload)
    revision = record.revision
    seen.add(record.id)
    for (const listener of [...listeners]) {
      try { listener(structuredClone(record)) }
      catch (error) { console.error('Command observer failed',error) }
    }
    return record
  }
  function check(id:string, expected:number) {
    if (busy) throw Error('reentrant')
    if (typeof id !== 'string' || !id.trim()) throw Error('invalid-id')
    if (seen.has(id)) throw Error('duplicate')
    if (expected !== revision) throw Error('stale')
  }
  return {
    get revision() { return revision },
    subscribe(fn:(entry:Entry<E>)=>void) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    dispatch({id,expectedRevision,command}:Envelope<C>) {
      check(id,expectedRevision)
      busy = true
      try { return commit({id,revision:revision+1,event:decide(state,command)},true) }
      finally { busy = false }
    },
    // The caller supplies a trusted, ordered journal from the same baseline.
    replay(entry:Entry<E>) {
      check(entry.id,entry.revision-1)
      busy = true
      try { return commit(entry,false) } finally { busy = false }
    },
    // Save switches and undo/redo replace the baseline. Never reuse old revisions.
    reset() {
      if (busy) throw Error('reentrant')
      seen.clear()
      revision++
    }
  }
}
