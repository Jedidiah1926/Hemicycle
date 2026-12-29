const test = require('node:test')
const assert = require('node:assert/strict')
const { EventEmitter } = require('node:events')
const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')

test('설정 창을 닫으면 자신의 IPC 구독만 해제한다', () => {
  let api
  const ipcRenderer = Object.assign(new EventEmitter(), { sendSync: () => ({}) })
  const contextBridge = { exposeInMainWorld: (_, value) => { api = value } }
  runInNewContext(readFileSync(require.resolve('../electron/preload.js'), 'utf8'), {
    require: () => ({ ipcRenderer, contextBridge }),
    window: { addEventListener() {} },
    document: {},
  })
  for (const [channel, subscribe] of [
    ['display-mode:changed', api.onDisplayModeChange],
    ['update:status', api.onUpdateStatus],
  ]) {
    const before = ipcRenderer.listenerCount(channel)
    let calls = 0
    for (let i = 0; i < 50; i++) {
      const stop = subscribe(() => calls++)
      ipcRenderer.emit(channel, {}, {})
      stop()
      stop()
      assert.equal(ipcRenderer.listenerCount(channel), before)
    }
    assert.equal(calls, 50)
  }
})
