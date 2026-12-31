// JSON is the common boundary for desktop files, tabs, undo and local replay.
interface Save {
  meta?: { app?: string; savedAt?: string }
  parliament?: unknown
  data?: unknown
  simulationClock?: { version: 1; cursor: number }
}
export function validateSave(s: Save) {
  const p = (s?.parliament ?? s?.data) as Record<string, unknown>
  if (
    !p ||
    !['parties', 'ideologies', 'coalitions'].every((k) => Array.isArray(p[k]))
  )
    throw Error('Invalid parliament data')
  const c = s.simulationClock
  if (
    c != null &&
    (c.version !== 1 ||
      !Number.isInteger(c.cursor) ||
      c.cursor < 0 ||
      c.cursor > 0xffffffff)
  )
    throw Error('Invalid simulation cursor')
}
export function createTimeline() {
  let cursor: number | null = null
  let recording = false
  let restoring = false
  let pending = false
  let epoch = 0
  let size = 0
  let sequence = 0
  let events: unknown[] = []
  const frames: {
    index: number
    label: string
    events: unknown[]
    json: string
  }[] = []
  let read: () => Save
  let write: (s: Save) => void
  function seed(value: number) {
    if (!Number.isInteger(value) || value < 0 || value > 0xffffffff)
      throw Error('Invalid seed')
    cursor = value
  }
  function random() {
    if (cursor === null) return Math.random()
    cursor = (cursor + 0x6d2b79f5) >>> 0
    let t = Math.imul(cursor ^ (cursor >>> 15), 1 | cursor)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  function snapshot() {
    const s = read()
    if (cursor !== null) s.simulationClock = { version: 1, cursor }
    else delete s.simulationClock
    return s
  }
  function stop() {
    recording = false
    pending = false
    events = []
    epoch++
  }
  function applySave(s: Save) {
    validateSave(s)
    if (restoring) throw Error('Nested restore')
    stop()
    restoring = true
    const previous = cursor
    try {
      const input = structuredClone(s)
      cursor = input.simulationClock?.cursor ?? null
      write(input)
      // Rendering and compatibility migrations must not advance the saved sequence.
      cursor = s.simulationClock?.cursor ?? null
    } catch (error) {
      cursor = previous
      throw error
    } finally {
      restoring = false
    }
  }
  function capture(label = 'change') {
    if (!recording || restoring) return
    pending = false
    const json = JSON.stringify(snapshot())
    frames.push({ index: sequence++, label, events, json })
    events = []
    size += json.length
    while (frames.length > 1 && (frames.length > 64 || size > 16 * 1024 * 1024))
      size -= frames.shift()!.json.length
  }
  function touch(event?: unknown) {
    if (!recording || restoring) return
    if (event !== undefined) events.push(structuredClone(event))
    if (pending) return
    pending = true
    const token = epoch
    queueMicrotask(() => {
      if (token === epoch && pending) capture()
    })
  }
  return {
    random,
    seed,
    /** 지금 난수 위치 (시드가 없으면 null). 실행 취소 기준점이 낡았는지 확인할 때 씁니다. */
    get cursor() {
      return cursor
    },
    /** 열린 게임에 시드가 없으면 새로 정합니다. 그 뒤의 게임 난수는 세이브에 남습니다. */
    ensureSeed() {
      if (cursor === null) cursor = Math.floor(Math.random() * 4294967296) >>> 0
    },
    /** 화면 표시용 계산. 같은 난수를 읽되 게임의 난수 위치는 움직이지 않습니다. */
    peek<T>(fn: () => T): T {
      const before = cursor
      try {
        return fn()
      } finally {
        cursor = before
      }
    },
    stop() {
      if (pending) capture()
      stop()
    },
    snapshot,
    restore(s: Save) {
      applySave(s)
      frames.length = 0
      size = sequence = 0
    },
    capture,
    touch,
    bind(get: () => Save, set: (s: Save) => void) {
      read = get
      write = set
    },
    start(value = cursor ?? Math.floor(Math.random() * 4294967296)) {
      if (!read || restoring) throw Error('Session not ready')
      seed(value)
      stop()
      frames.length = 0
      size = sequence = 0
      recording = true
      capture('baseline')
    },
    list() {
      return frames.map(({ index, label, events }) => ({
        index,
        label,
        events: structuredClone(events),
      }))
    },
    replay(index: number) {
      const frame = frames.find((f) => f.index === index)
      if (!frame) throw Error('Unknown checkpoint')
      const before = JSON.stringify(snapshot())
      try {
        applySave(JSON.parse(frame.json))
      } catch (error) {
        applySave(JSON.parse(before))
        throw error
      }
    },
    clear() {
      stop()
      frames.length = 0
      size = sequence = 0
    },
    get recording() {
      return recording
    },
  }
}
