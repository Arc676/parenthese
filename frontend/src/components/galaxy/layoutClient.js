import { runLayoutJob } from './viewLayout'

let worker = null
let busy = null
let seq = 0

const spawn = () => {
  const w = new Worker(new URL('./layoutWorker.js', import.meta.url), { type: 'module' })
  w.onmessage = ({ data }) => {
    if (!busy || busy.id !== data.id) return
    const { resolve, reject } = busy
    busy = null
    if (data.error) reject(new Error(data.error))
    else resolve(data.value)
  }
  return w
}

export function layoutInBackground(job) {
  if (typeof Worker === 'undefined') return Promise.resolve().then(() => runLayoutJob(job))
  if (busy) {
    worker?.terminate()
    worker = null
    busy.reject(new DOMException('remplacé', 'AbortError'))
    busy = null
  }
  worker ??= spawn()
  const id = ++seq
  return new Promise((resolve, reject) => {
    busy = { id, resolve, reject }
    worker.postMessage({ id, job })
  })
}
