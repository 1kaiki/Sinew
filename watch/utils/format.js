export function pad2(n) {
  return n < 10 ? '0' + n : String(n)
}

/** 75 -> "1:15", 3725 -> "1:02:05" */
export function duration(totalSeg) {
  const s = Math.max(0, Math.floor(totalSeg))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  return h ? h + ':' + pad2(m) + ':' + pad2(sec) : m + ':' + pad2(sec)
}

/** Carga total da série: anotada de cada lado vale o dobro. */
export function cargaTotal(serie) {
  return serie.porLado ? serie.cargaKg * 2 : serie.cargaKg
}

export function kg(v) {
  if (!v) return '— kg'
  return (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ',')) + ' kg'
}

export function volume(v) {
  return v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + ' t' : Math.round(v) + ' kg'
}

export function estimate1RM(carga, reps) {
  if (!carga || !reps) return 0
  return reps === 1 ? carga : carga * (1 + reps / 30)
}

/** Lista plana de séries a partir dos exercícios do treino. */
export function buildPlan(routine) {
  const steps = []
  routine.exercicios.forEach((ex, exIndex) => {
    const total = ex.seriesPrep + ex.seriesValidas
    for (let i = 0; i < total; i++) {
      const tipo = i < ex.seriesPrep ? 'prep' : 'valida'
      steps.push({
        exIndex,
        setIndex: i,
        total,
        tipo,
        descansoSeg: tipo === 'prep' ? ex.descansoPrepSeg : ex.descansoValidaSeg,
      })
    }
  })
  return steps
}
