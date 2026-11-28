import { localStorage } from '@zos/storage'
import { SEED_ROUTINES } from './routines'

// Tudo que o relógio precisa guardar entre aberturas do app.
const KEY = {
  routines: 'forja.routines',
  lastRoutine: 'forja.lastRoutine',
  current: 'forja.current', // treino em andamento (para retomar se o app fechar)
  queue: 'forja.queue', // sessões ainda não enviadas ao celular
  best: 'forja.best', // melhor 1RM estimado por exercício (para mostrar recordes)
}

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch (e) {
    return fallback
  }
}

function write(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch (e) {
    console.log('store write error', key, e)
  }
}

export const store = {
  getRoutines() {
    const list = read(KEY.routines, null)
    return Array.isArray(list) && list.length ? list : SEED_ROUTINES
  },
  setRoutines(list) {
    if (Array.isArray(list) && list.length) write(KEY.routines, list)
  },

  getLastRoutineId() {
    return read(KEY.lastRoutine, null)
  },
  setLastRoutineId(id) {
    write(KEY.lastRoutine, id)
  },

  getCurrent() {
    return read(KEY.current, null)
  },
  setCurrent(state) {
    write(KEY.current, state)
  },

  getQueue() {
    return read(KEY.queue, [])
  },
  enqueue(session) {
    const q = read(KEY.queue, [])
    q.push(session)
    write(KEY.queue, q.slice(-30))
  },
  dequeue(localId) {
    write(
      KEY.queue,
      read(KEY.queue, []).filter((s) => s.localId !== localId),
    )
  },

  getBest() {
    return read(KEY.best, {})
  },
  setBest(map) {
    write(KEY.best, map)
  },
}

/** Próximo treino da sequência, depois do último feito. */
export function nextRoutineId(routines) {
  const last = store.getLastRoutineId()
  const ids = routines.map((r) => r.id)
  if (!last || ids.indexOf(last) === -1) return ids[0]
  return ids[(ids.indexOf(last) + 1) % ids.length]
}
