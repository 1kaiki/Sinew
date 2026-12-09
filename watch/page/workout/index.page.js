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
// Ao terminar a última série de um exercício entra a fase "concluido": a tela
// confirma e mostra os exercícios que faltam para escolher o próximo (igual ao
// app). As setas ‹ › passam só pelos exercícios que ainda têm série.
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
        const first = buildPlan(routine)[0] || { cargaKg: 0, reps: 0 }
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
          carga: first.cargaKg,
          reps: first.reps,
          sets: [],
          feitas: {},
          hrSamples: [],
          encerrarArmado: 0,
        }
      }
      this.plan = buildPlan(this.s.routine)
      // Treino salvo por uma versão antiga: as séries antes da atual estão feitas.
      if (!this.s.feitas) {
        this.s.feitas = {}
        for (let k = 0; k < this.s.i; k++) this.s.feitas[k] = true
      }
      if (this.s.pagina === undefined) this.s.pagina = 0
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
      ui.carga = stepper(162, () => this.adjust('carga', -this.passoKg()), () => this.adjust('carga', this.passoKg()))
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

      // Tela "Exercício concluído": título, nome e até 3 exercícios que faltam.
      ui.okTitulo = w(widget.TEXT, {
        x: px(PAD), y: px(56), w: px(W - 2 * PAD), h: px(32), text: '✓ Exercício concluído', text_size: px(24), color: COLOR.good,
      })
      ui.okNome = w(widget.TEXT, {
        x: px(PAD), y: px(88), w: px(W - 2 * PAD), h: px(66), text: '', text_size: px(26), color: COLOR.text, text_style: text_style.WRAP,
      })
      ui.okSub = w(widget.TEXT, {
        x: px(PAD), y: px(152), w: px(W - 2 * PAD), h: px(28), text: '', text_size: px(19), color: COLOR.muted,
      })
      ui.opcoes = [0, 1, 2].map((k) =>
        w(widget.BUTTON, {
          x: px(PAD), y: px(186 + k * 60), w: px(W - 2 * PAD), h: px(52), radius: px(16),
          normal_color: k === 0 ? COLOR.accentFill : COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '', text_size: px(21), color: COLOR.text,
          click_func: () => this.escolher(k),
        }),
      )
      ui.outros = w(widget.BUTTON, {
        x: px(PAD), y: px(372), w: px(W - 2 * PAD), h: px(48), radius: px(24), normal_color: COLOR.surface, press_color: COLOR.surfaceAlt,
        text: 'Outros exercícios ›', text_size: px(20), color: COLOR.muted, click_func: () => this.paginar(),
      })

      this.offKey = onSelectButton(() => (this.s.phase === 'concluido' ? this.escolher(0) : this.mainAction()))
      this.refresh()
      this.timer = setInterval(() => this.tick(), 1000)
    },

    // ---------- estado ----------
    step() {
      return this.plan[this.s.i]
    },
    /** De quanto em quanto a carga muda: 1 kg em halter e barra, 2,5 kg em máquina e polia. */
    passoKg() {
      const st = this.step()
      return (st && st.passoKg) || 1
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
      // Cada série tem a sua meta de carga e reps (editor do app).
      const st = this.step()
      this.s.carga = st.cargaKg
      this.s.reps = st.reps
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
        // Meta da série (editor do app), para o relatório.
        metaKg: st.cargaKg,
        metaReps: st.reps,
      }
      // Carga anotada de cada lado: nas contas vale o dobro.
      if (ex.cargaPorLado) serie.porLado = true
      s.sets.push(serie)
      s.feitas[s.i] = true
      const faltam = this.pendentes()
      if (!faltam.length) {
        this.finish()
        return
      }
      s.descansoFim = Date.now() + st.descansoSeg * 1000
      s.avisou = false
      s.avisouFim = false
      const mesmo = faltam.find((g) => g.exIndex === st.exIndex)
      if (mesmo) {
        s.i = mesmo.primeira
        this.loadTargets()
        s.phase = 'descanso'
      } else {
        // Acabou o exercício: tela de concluído para escolher o próximo.
        s.concluidoNome = ex.nome
        s.concluidoSeries = s.sets.filter((x) => x.exerciseId === ex.exerciseId).length
        s.pagina = 0
        s.phase = 'concluido'
        vibrate(500)
      }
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

    /** Exercícios com série por fazer, na ordem do treino: { exIndex, nome, primeira, faltam }. */
    pendentes() {
      const porEx = []
      this.plan.forEach((p, k) => {
        if (this.s.feitas[k]) return
        let g = porEx.find((x) => x.exIndex === p.exIndex)
        if (!g) {
          g = { exIndex: p.exIndex, nome: this.s.routine.exercicios[p.exIndex].nome, primeira: k, faltam: 0 }
          porEx.push(g)
        }
        g.faltam += 1
      })
      return porEx
    },

    /** Os que faltam, com o próximo da ordem (depois do que acabou) em primeiro. */
    opcoesConcluido() {
      const lista = this.pendentes()
      const atual = this.step() ? this.step().exIndex : -1
      const k = lista.findIndex((g) => g.exIndex > atual)
      return k > 0 ? lista.slice(k).concat(lista.slice(0, k)) : lista
    },

    escolher(k) {
      const s = this.s
      const g = this.opcoesConcluido()[s.pagina * 3 + k]
      if (!g) return
      s.i = g.primeira
      this.loadTargets()
      s.phase = s.descansoFim > Date.now() ? 'descanso' : 'pronto'
      this.save()
      this.refresh()
    },

    paginar() {
      const total = this.opcoesConcluido().length
      this.s.pagina = (this.s.pagina + 1) * 3 < total ? this.s.pagina + 1 : 0
      this.refresh()
    },

    jumpExercise(dir) {
      const s = this.s
      const cur = this.step()
      if (!cur) return
      // Só os exercícios que ainda têm série, sem contar o atual.
      const lista = this.pendentes().filter((g) => g.exIndex !== cur.exIndex)
      if (!lista.length) return
      const depois = lista.filter((g) => (dir > 0 ? g.exIndex > cur.exIndex : g.exIndex < cur.exIndex))
      const g = depois.length ? (dir > 0 ? depois[0] : depois[depois.length - 1]) : dir > 0 ? lista[0] : lista[lista.length - 1]
      s.i = g.primeira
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

      if (s.phase === 'concluido') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 0 && !s.avisou) {
          s.avisou = true
          vibrate(900)
        }
        const n = this.opcoesConcluido().length
        this.set(this.ui.okSub, (falta > 0 ? 'Descanso ' + duration(falta) + '. ' : '') + 'Faltam ' + n + (n === 1 ? ' exercício' : ' exercícios'))
        return
      }
      if (s.phase === 'descanso') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 10 && !s.avisou) {
          s.avisou = true
          vibrate(300)
        }
        if (falta <= 0) {
          // Tempo cumprido: vibra uma vez e segue contando o tempo a mais até
          // a pessoa apertar INICIAR SÉRIE (o descanso não acaba sozinho).
          if (!s.avisouFim) {
            s.avisouFim = true
            vibrate(900)
            this.save()
            try {
              this.ui.big.setProperty(prop.MORE, { color: COLOR.good })
            } catch (e) {}
            this.set(this.ui.sub, 'descanso cumprido')
          }
          this.set(this.ui.big, '+' + duration(-falta))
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

      const concluido = s.phase === 'concluido'
      ;[ui.okTitulo, ui.okNome, ui.okSub].forEach((x) => this.show(x, concluido))
      ;[ui.exercise, ui.info, ui.big, ui.sub, ui.main, ui.hr].forEach((x) => this.show(x, !concluido))
      if (concluido) {
        ;[ui.carga, ui.reps].forEach((g) => [g.minus, g.value, g.plus].forEach((x) => this.show(x, false)))
        ;[ui.prev, ui.next, ui.plus30].forEach((x) => this.show(x, false))
        const lista = this.opcoesConcluido()
        this.set(ui.okNome, (s.concluidoNome || '') + (s.concluidoSeries ? ', ' + s.concluidoSeries + ' séries' : ''))
        ui.opcoes.forEach((b, k) => {
          const g = lista[s.pagina * 3 + k]
          this.show(b, !!g)
          if (g) this.set(b, (k === 0 && s.pagina === 0 ? 'Próximo: ' : '') + g.nome)
        })
        this.show(ui.outros, lista.length > 3)
        this.tick()
        return
      }
      ui.opcoes.forEach((b) => this.show(b, false))
      this.show(ui.outros, false)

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
        this.set(ui.big, s.carga ? String(s.carga).replace('.', ',') + '×' + s.reps : s.reps + ' reps')
        this.set(ui.sub, ex.nota ? ex.nota : ex.cargaPorLado ? 'meta · carga de cada lado' : 'meta da série')
      } else if (s.phase === 'serie') {
        this.set(ui.sub, 'em série · meta ' + String(s.carga).replace('.', ',') + (ex.cargaPorLado ? '/lado' : '') + '×' + s.reps)
        this.set(ui.big, '0:00')
      } else if (descansando && s.avisouFim) {
        this.set(ui.sub, 'descanso cumprido, próxima ' + String(s.carga).replace('.', ',') + '×' + s.reps)
      } else if (descansando) {
        this.set(ui.sub, 'descanso · próxima ' + String(s.carga).replace('.', ',') + (ex.cargaPorLado ? '/lado' : '') + '×' + s.reps)
      }
      try {
        ui.big.setProperty(prop.MORE, { color: descansando ? (s.avisouFim ? COLOR.good : COLOR.accent) : COLOR.text })
      } catch (e) {}
      // Na última série que falta no treino, confirmar finaliza.
      const ultima = confirmando && this.pendentes().every((g) => g.faltam === 1 && g.primeira === s.i)
      this.set(ui.main, ultima ? 'FINALIZAR' : MAIN_LABEL[s.phase] || '')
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
