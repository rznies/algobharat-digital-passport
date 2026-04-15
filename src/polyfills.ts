import { Buffer } from 'buffer'

declare global {
  interface Window {
    global?: typeof globalThis
    Buffer?: typeof Buffer
    process?: { env: Record<string, string> }
  }
}

if (!globalThis.window.global) {
  globalThis.window.global = globalThis
}

if (!globalThis.window.Buffer) {
  globalThis.window.Buffer = Buffer
}

if (!globalThis.window.process) {
  globalThis.window.process = { env: {} }
}
