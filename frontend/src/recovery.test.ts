import { expect, it } from 'vitest'
import { frames, redact } from './recovery'

it('keeps code names and drops player data from messages', () => {
  expect(redact("Cannot read properties of undefined (reading 'seats')")).toBe(
    "Cannot read properties of undefined (reading 'seats')",
  )
  expect(redact('x.map is not a function')).toBe('x.map is not a function')
  expect(redact('save "My Nation" failed')).toBe('save “…” failed')
  expect(redact('save My Nation failed', ['My Nation'])).toBe('save … failed')
  expect(redact('홍길동 not found')).toBe('… not found')
  expect(
    redact('Unexpected token \'x\', "{"name":"Kim"" is not valid JSON'),
  ).toBe('Invalid JSON')
})
it('drops locations, addresses, mail and keys', () => {
  for (const s of [
    'open C:\\Users\\Kim\\Saves\\a.json',
    'open /home/kim/saves/a.json',
    'open "/Users/kim/a b.json"',
    'open \\\\server\\kim\\a.json',
    'fetch https://example.com/?key=abc failed',
    'mail kim@example.com',
    'key sk-proj-ABCDEFGHIJKLMNOPQRSTUVWX1234',
    'img data:image/png;base64,AAAA',
  ]) {
    const out = redact(s)
    expect(out).toContain('…')
    expect(out).not.toMatch(/kim|key=|sk-proj|base64|example/i)
  }
})
it('reports only positions inside the game', () => {
  const stack = `Error: Kim
    at draw (file:///C:/Users/Kim/Hemicycle/resources/app/js/game/undo.js:3:9)
    at async load (http://127.0.0.1:8000/main.html:12:1)
    at C:\\Users\\Kim\\other.js:1:1`
  expect(frames(stack)).toEqual([
    'draw js/game/undo.js:3:9',
    'load main.html:12:1',
  ])
})
