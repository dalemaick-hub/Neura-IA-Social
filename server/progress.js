import { EventEmitter } from 'node:events'

const jobs = new Map()

function jobFor(id) {
  if (!jobs.has(id)) {
    const emitter = new EventEmitter()
    emitter.setMaxListeners(50)
    jobs.set(id, { emitter, last: null })
  }
  return jobs.get(id)
}

export function publishProgress(id, payload) {
  const job = jobFor(id)
  job.last = { ...payload, at: new Date().toISOString() }
  job.emitter.emit('progress', job.last)
}

export function getProgress(id) {
  return jobFor(id).last
}

export function subscribeProgress(id, handler) {
  const job = jobFor(id)
  job.emitter.on('progress', handler)
  if (job.last) handler(job.last)
  return () => job.emitter.off('progress', handler)
}
