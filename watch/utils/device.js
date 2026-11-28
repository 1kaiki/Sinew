import { HeartRate, Vibrator } from '@zos/sensor'
import { pauseDropWristScreenOff, resetDropWristScreenOff, setPageBrightTime, resetPageBrightTime, setWakeUpRelaunch } from '@zos/display'
import { onKey, offKey, KEY_SELECT, KEY_EVENT_CLICK } from '@zos/interaction'

// Acesso ao hardware do relógio. Tudo dentro de try/catch: se alguma API
// não existir no firmware, o treino continua funcionando sem ela.

let vibrator = null
export function vibrate(ms = 500) {
  try {
    if (!vibrator) vibrator = new Vibrator()
    vibrator.stop()
    vibrator.start()
    setTimeout(() => {
      try {
        vibrator.stop()
      } catch (e) {}
    }, ms)
  } catch (e) {
    console.log('vibrate indisponível', e)
  }
}

/** Mantém a tela acesa e reabre o app no treino quando o pulso levanta. */
export function keepAwake(on) {
  try {
    if (on) {
      setPageBrightTime({ brightTime: 60 * 60 * 1000 })
      pauseDropWristScreenOff({ duration: 0 })
      setWakeUpRelaunch({ relaunch: true })
    } else {
      resetPageBrightTime()
      resetDropWristScreenOff()
      setWakeUpRelaunch({ relaunch: false })
    }
  } catch (e) {
    console.log('keepAwake indisponível', e)
  }
}

/** Botão físico de cima (select) chama `cb`. Retorna função para desligar. */
export function onSelectButton(cb) {
  try {
    onKey({
      callback: (key, keyEvent) => {
        if (key === KEY_SELECT && keyEvent === KEY_EVENT_CLICK) {
          cb()
          return true
        }
        return false
      },
    })
    return () => {
      try {
        offKey()
      } catch (e) {}
    }
  } catch (e) {
    console.log('onKey indisponível', e)
    return () => {}
  }
}

/** Lê a frequência cardíaca atual e guarda amostras para a média. */
export function createHeartRate() {
  let hr = null
  const samples = []
  try {
    hr = new HeartRate()
  } catch (e) {
    console.log('HeartRate indisponível', e)
  }
  return {
    current() {
      try {
        const v = hr ? hr.getCurrent() : 0
        if (v > 30 && v < 230) samples.push(v)
        return v
      } catch (e) {
        return 0
      }
    },
    average() {
      if (!samples.length) return 0
      return Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
    },
    restore(list) {
      if (Array.isArray(list)) list.forEach((v) => samples.push(v))
    },
    samples() {
      return samples.slice(-600)
    },
  }
}
