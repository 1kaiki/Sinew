import { localStorage } from '@zos/storage'
import { SEED_ROUTINES } from './routines'

// Tudo que o relógio precisa guardar entre aberturas do app.
const KEY = {
  routines: 'sinew.routines',
  lastRoutine: 'sinew.lastRoutine',
  current: 'sinew.current', // treino em andamento (para retomar se o app fechar)
  queue: 'sinew.queue', // sessões ainda não enviadas ao celular
  best: 'sinew.best', // melhor 1RM estimado por exercício (para mostrar recordes)
  last: 'sinew.lastSession', // último treino feito, com o que precisa para desfazer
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

  /** Último treino feito: { localId, nome, fim, ultimoAntes, bestAntes }. */
  getLastSession() {
    return read(KEY.last, null)
  },
  setLastSession(info) {
    write(KEY.last, info)
  },
  /**
   * O último treino feito, para o "Apagar" da tela inicial. Treinos feitos
   * numa versão antiga não têm registro: usa o último da fila de envio.
   */
  ultimoTreino() {
    const last = read(KEY.last, null)
    if (last) return last
    const q = read(KEY.queue, [])
    const s = q[q.length - 1]
    return s ? { localId: s.localId, nome: s.routineNome, fim: s.fim, routineId: s.routineId, semRegistro: true } : null
  },
  /**
   * Apaga o último treino como se não tivesse acontecido: sai da fila de
   * envio, a sequência volta ao treino de antes e os recordes também.
   * Devolve o localId (para apagar na conta, se já foi enviado) ou null.
   * Com localId, só apaga se o último for esse treino (o Descartar do resumo
   * nunca apaga o treino de antes).
   */
  apagarUltimo(localId) {
    const last = this.ultimoTreino()
    if (!last || (localId && last.localId !== localId)) return null
    this.dequeue(last.localId)
    if (last.semRegistro) {
      // Treino de uma versão antiga (sem registro para desfazer): a sequência
      // volta para o treino anterior a ele na lista.
      const ids = this.getRoutines().map((r) => r.id)
      const k = ids.indexOf(last.routineId)
      write(KEY.lastRoutine, k > 0 ? ids[k - 1] : k === 0 ? ids[ids.length - 1] : null)
    } else {
      write(KEY.lastRoutine, last.ultimoAntes || null)
    }
    if (last.bestAntes) write(KEY.best, last.bestAntes)
    write(KEY.last, null)
    return last.localId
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
