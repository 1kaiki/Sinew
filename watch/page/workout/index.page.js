import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, align, text_style, prop } from '@zos/ui'
import { replace } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, PAD, SCREEN } from '../../utils/theme'
import { store } from '../../utils/store'
import { buildPlan, cargaTotal, duration, estimate1RM, kg } from '../../utils/format'
import { createHeartRate, keepAwake, onSelectButton, vibrate } from '../../utils/device'

// Condução do treino. Fases:
//   pronto -> serie -> confirmar -> descanso -> pronto (próxima série) ... -> fim
// O estado é salvo a cada mudança para o treino sobreviver se o app fechar.
// Os tempos usam Date.now(), então continuam certos mesmo com a tela apagada.

const W = SCREEN.w
const MAIN_LABEL = { pronto: 'INICIAR SÉRIE', serie: 'CONCLUIR', confirmar: 'CONFIRMAR', descanso: 'INICIAR SÉRIE' }

Page(
  BasePage({
    state: {},

    onInit(params) {
      let p = {}
      try {
        p = typeof params === 'string' && params ? JSON.parse(params) : params || {}
      } catch (e) {}

      const saved = store.getCurrent()
      if (p.resume && saved) {
        this.s = saved
      } else {
        const routine = store.getRoutines().find((r) => r.id === p.routineId) || store.getRoutines()[0]
        const first = routine.exercicios[0] || { cargaAlvoKg: 0, repsAlvo: 0 }
        this.s = {
          routineId: routine.id,
          routineNome: routine.nome,
          routine,
          inicio: Date.now(),
          i: 0,
          phase: 'pronto',
          serieInicio: 0,
          descansoFim: 0,
          avisou: false,
          carga: first.cargaAlvoKg,
          reps: first.repsAlvo,
          sets: [],
          hrSamples: [],
          encerrarArmado: 0,
        }
      }
      this.plan = buildPlan(this.s.routine)
      this.hr = createHeartRate()
      this.hr.restore(this.s.hrSamples)
      this.save()
    },

    build() {
      keepAwake(true)
      const w = (type, opts) => createWidget(type, opts)
      this.ui = {}
      const ui = this.ui

      w(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })

      ui.close = w(widget.BUTTON, {
        x: px(PAD - 6), y: px(10), w: px(48), h: px(40), radius: px(20),
        normal_color: COLOR.bg, press_color: COLOR.surface, text: '✕', text_size: px(22), color: COLOR.faint,
        click_func: () => this.askFinish(),
      })
      ui.routine = w(widget.TEXT, {
        x: px(PAD + 44), y: px(16), w: px(150), h: px(30), text: this.s.routineNome, text_size: px(20), color: COLOR.muted,
      })
      ui.total = w(widget.TEXT, {
        x: px(190), y: px(14), w: px(180), h: px(32), text: '0:00', text_size: px(24), color: COLOR.accent, align_h: align.RIGHT,
      })
      ui.exercise = w(widget.TEXT, {
        x: px(PAD), y: px(52), w: px(W - 2 * PAD), h: px(72), text: '', text_size: px(30), color: COLOR.text,
        text_style: text_style.WRAP,
      })
      ui.info = w(widget.TEXT, {
        x: px(PAD), y: px(124), w: px(W - 2 * PAD), h: px(30), text: '', text_size: px(20), color: COLOR.muted,
      })
      ui.big = w(widget.TEXT, {
        x: 0, y: px(160), w: px(W), h: px(96), text: '', text_size: px(72), color: COLOR.text, align_h: align.CENTER_H,
      })
      ui.sub = w(widget.TEXT, {
        x: 0, y: px(256), w: px(W), h: px(30), text: '', text_size: px(20), color: COLOR.muted, align_h: align.CENTER_H,
      })

      // Ajuste de carga e reps (fase confirmar).
      const stepper = (y, onMinus, onPlus) => ({
        minus: w(widget.BUTTON, {
          x: px(PAD), y: px(y), w: px(80), h: px(64), radius: px(16), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '−', text_size: px(36), color: COLOR.text, click_func: onMinus,
        }),
        value: w(widget.TEXT, {
          x: px(100), y: px(y), w: px(190), h: px(64), text: '', text_size: px(34), color: COLOR.text, align_h: align.CENTER_H, align_v: align.CENTER_V,
        }),
        plus: w(widget.BUTTON, {
          x: px(290), y: px(y), w: px(80), h: px(64), radius: px(16), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '+', text_size: px(36), color: COLOR.text, click_func: onPlus,
        }),
      })
      ui.carga = stepper(162, () => this.adjust('carga', -2.5), () => this.adjust('carga', 2.5))
      ui.reps = stepper(236, () => this.adjust('reps', -1), () => this.adjust('reps', 1))

      ui.hr = w(widget.TEXT, {
        x: px(PAD), y: px(302), w: px(150), h: px(30), text: '', text_size: px(20), color: COLOR.faint,
      })
      ui.prev = w(widget.BUTTON, {
        x: px(214), y: px(294), w: px(76), h: px(46), radius: px(23), normal_color: COLOR.surface, press_color: COLOR.surfaceAlt,
        text: '‹', text_size: px(30), color: COLOR.muted, click_func: () => this.jumpExercise(-1),
      })
      ui.next = w(widget.BUTTON, {
        x: px(294), y: px(294), w: px(76), h: px(46), radius: px(23), normal_color: COLOR.surface, press_color: COLOR.surfaceAlt,
        text: '›', text_size: px(30), color: COLOR.muted, click_func: () => this.jumpExercise(1),
      })
      ui.plus30 = w(widget.BUTTON, {
        x: px(255), y: px(294), w: px(115), h: px(46), radius: px(23), normal_color: COLOR.surface, press_color: COLOR.surfaceAlt,
        text: '+30 s', text_size: px(22), color: COLOR.text, click_func: () => this.addRest(30),
      })
      ui.main = w(widget.BUTTON, {
        x: px(PAD), y: px(352), w: px(W - 2 * PAD), h: px(84), radius: px(42),
        normal_color: COLOR.accentFill, press_color: COLOR.accentPress, text: '', text_size: px(28), color: COLOR.onAccent,
        click_func: () => this.mainAction(),
      })

      this.offKey = onSelectButton(() => this.mainAction())
      this.refresh()
      this.timer = setInterval(() => this.tick(), 1000)
    },

    // ---------- estado ----------
    step() {
      return this.plan[this.s.i]
    },
    exercise() {
      const st = this.step()
      return st ? this.s.routine.exercicios[st.exIndex] : null
    },
    save() {
      this.s.hrSamples = this.hr ? this.hr.samples() : []
      store.setCurrent(this.s)
    },
    loadTargets() {
      const ex = this.exercise()
      if (!ex) return
      // Se já fez uma série deste exercício, repete a última carga e reps.
      const last = this.s.sets.filter((x) => x.exerciseId === ex.exerciseId).pop()
      this.s.carga = last ? last.cargaKg : ex.cargaAlvoKg
      this.s.reps = last ? last.reps : ex.repsAlvo
    },

    mainAction() {
      const s = this.s
      if (s.phase === 'pronto' || s.phase === 'descanso') {
        s.phase = 'serie'
        s.serieInicio = Date.now()
      } else if (s.phase === 'serie') {
        s.phase = 'confirmar'
      } else if (s.phase === 'confirmar') {
        this.confirmSet()
        return
      }
      this.save()
      this.refresh()
    },

    confirmSet() {
      const s = this.s
      const st = this.step()
      const ex = this.exercise()
      const serie = {
        exerciseId: ex.exerciseId,
        nome: ex.nome,
        grupo: ex.grupo,
        tipo: st.tipo,
        cargaKg: s.carga,
        reps: s.reps,
        inicio: s.serieInicio,
        fim: Date.now(),
        descansoSeg: st.descansoSeg,
      }
      // Carga anotada de cada lado: nas contas vale o dobro.
      if (ex.cargaPorLado) serie.porLado = true
      s.sets.push(serie)
      if (s.i + 1 >= this.plan.length) {
        this.finish()
        return
      }
      const mudouExercicio = this.plan[s.i + 1].exIndex !== st.exIndex
      s.i += 1
      if (mudouExercicio) this.loadTargets()
      s.phase = 'descanso'
      s.descansoFim = Date.now() + st.descansoSeg * 1000
      s.avisou = false
      this.save()
      this.refresh()
    },

    adjust(field, delta) {
      const v = Math.max(0, Math.round((this.s[field] + delta) * 10) / 10)
      this.s[field] = v
      this.refresh()
    },

    addRest(seg) {
      if (this.s.phase !== 'descanso') return
      this.s.descansoFim += seg * 1000
      this.s.avisou = false
      this.save()
      this.refresh()
    },

    jumpExercise(dir) {
      const s = this.s
      const cur = this.step()
      if (!cur) return
      let j = s.i
      if (dir > 0) {
        j = this.plan.findIndex((p, k) => k > s.i && p.exIndex !== cur.exIndex)
        if (j === -1) return
      } else {
        // Volta para a primeira série do exercício anterior.
        const prevEx = cur.setIndex > 0 ? cur.exIndex : cur.exIndex - 1
        if (prevEx < 0) return
        j = this.plan.findIndex((p) => p.exIndex === prevEx)
      }
      s.i = j
      s.phase = 'pronto'
      this.loadTargets()
      this.save()
      this.refresh()
    },

    askFinish() {
      const now = Date.now()
      if (now - this.s.encerrarArmado < 3000) {
        this.finish()
        return
      }
      this.s.encerrarArmado = now
      this.set(this.ui.sub, 'Toque no ✕ de novo para encerrar')
    },

    finish() {
      const s = this.s
      if (this.timer) clearInterval(this.timer)
      const fim = Date.now()
      const session = {
        localId: String(s.inicio),
        routineId: s.routineId,
        routineNome: s.routineNome,
        inicio: s.inicio,
        fim,
        origem: 'relogio',
        fcMedia: this.hr.average(),
        sets: s.sets,
      }
      // Recordes: melhor 1RM estimado por exercício neste relógio.
      const best = store.getBest()
      const recordes = []
      s.sets.forEach((x) => {
        const e = estimate1RM(cargaTotal(x), x.reps)
        if (x.tipo === 'valida' && e > (best[x.exerciseId] || 0)) {
          if (best[x.exerciseId] && recordes.indexOf(x.nome) === -1) recordes.push(x.nome)
          best[x.exerciseId] = e
        }
      })
      store.setBest(best)
      if (s.sets.length) {
        store.enqueue(session)
        store.setLastRoutineId(s.routineId)
      }
      store.setCurrent(null)
      keepAwake(false)

      const volume = s.sets.reduce((a, x) => a + cargaTotal(x) * x.reps, 0)
      const ativo = s.sets.reduce((a, x) => a + (x.fim - x.inicio), 0) / 1000
      const resumo = {
        localId: session.localId,
        nome: s.routineNome,
        duracaoSeg: (fim - s.inicio) / 1000,
        ativoSeg: ativo,
        series: s.sets.length,
        volume,
        fcMedia: session.fcMedia,
        recordes: recordes.slice(0, 3),
      }
      vibrate(700)
      replace({ url: 'page/summary/index.page', params: JSON.stringify(resumo) })
    },

    // ---------- tela ----------
    tick() {
      const s = this.s
      const now = Date.now()
      this.set(this.ui.total, duration((now - s.inicio) / 1000))
      const bpm = this.hr.current()
      this.set(this.ui.hr, bpm ? '♥ ' + bpm : '')

      if (s.phase === 'descanso') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 10 && !s.avisou) {
          s.avisou = true
          vibrate(300)
        }
        if (falta <= 0) {
          vibrate(900)
          s.phase = 'pronto'
          this.save()
          this.refresh()
          return
        }
        this.set(this.ui.big, duration(falta))
      } else if (s.phase === 'serie') {
        this.set(this.ui.big, duration((now - s.serieInicio) / 1000))
      }
    },

    set(widgetRef, text) {
      try {
        widgetRef.setProperty(prop.TEXT, String(text))
      } catch (e) {}
    },
    show(widgetRef, visible) {
      try {
        widgetRef.setProperty(prop.VISIBLE, !!visible)
      } catch (e) {}
    },

    refresh() {
      const s = this.s
      const ui = this.ui
      const st = this.step()
      const ex = this.exercise()
      if (!st || !ex) return

      this.set(ui.exercise, ex.nome)
      const confirmando = s.phase === 'confirmar'
      // Telas 21 a 23: "Série 4/5 · VÁLIDA" em azul; na confirmação, a pergunta.
      this.set(
        ui.info,
        confirmando ? 'Como foi a série?' : 'Série ' + (st.setIndex + 1) + '/' + st.total + ' · ' + (st.tipo === 'valida' ? 'VÁLIDA' : 'AQUEC.'),
      )
      try {
        ui.info.setProperty(prop.MORE, { color: !confirmando && st.tipo === 'valida' ? COLOR.accent : COLOR.muted })
      } catch (e) {}

      const descansando = s.phase === 'descanso'
      ;[ui.carga, ui.reps].forEach((g) => {
        this.show(g.minus, confirmando)
        this.show(g.value, confirmando)
        this.show(g.plus, confirmando)
      })
      this.show(ui.big, !confirmando)
      this.show(ui.sub, !confirmando)
      this.show(ui.plus30, descansando)
      this.show(ui.prev, !descansando && !confirmando)
      this.show(ui.next, !descansando && !confirmando)

      if (confirmando) {
        this.set(ui.carga.value, kg(s.carga) + (ex.cargaPorLado ? '/lado' : ''))
        this.set(ui.reps.value, s.reps + ' reps')
      } else if (s.phase === 'pronto') {
        this.set(ui.big, ex.cargaAlvoKg ? String(s.carga).replace('.', ',') + '×' + s.reps : s.reps + ' reps')
        this.set(ui.sub, ex.nota ? ex.nota : ex.cargaPorLado ? 'meta · carga de cada lado' : 'meta da série')
      } else if (s.phase === 'serie') {
        this.set(ui.sub, 'em série · meta ' + String(s.carga).replace('.', ',') + (ex.cargaPorLado ? '/lado' : '') + '×' + s.reps)
        this.set(ui.big, '0:00')
      } else if (descansando) {
        this.set(ui.sub, 'descanso · próxima ' + String(s.carga).replace('.', ',') + (ex.cargaPorLado ? '/lado' : '') + '×' + s.reps)
      }
      try {
        ui.big.setProperty(prop.MORE, { color: descansando ? COLOR.accent : COLOR.text })
      } catch (e) {}
      this.set(ui.main, MAIN_LABEL[s.phase] || '')
      this.tick()
    },

    onDestroy() {
      if (this.timer) clearInterval(this.timer)
      if (this.offKey) this.offKey()
      // Se saiu no meio (gesto de voltar), o estado fica salvo para continuar.
      if (store.getCurrent()) this.save()
      keepAwake(false)
    },
  }),
)
