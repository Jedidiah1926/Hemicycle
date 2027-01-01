import { createServer, type Ask } from './server'
const scope = globalThis as unknown as { postMessage(m: unknown, t?: Transferable[]): void; onmessage: ((e: MessageEvent<Ask>) => void) | null }
const server = createServer((m, move) => scope.postMessage(m, move))
scope.onmessage = (e) => server.handle(e.data)
