import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, align, text_style, prop } from '@zos/ui'
import { back, replace } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, FAIXA, FAIXA_H, PAD, SCREEN } from '../../utils/theme'
import { store } from '../../utils/store'
import { buildPlan, cargaTotal, duration, estimate1RM, kg } from '../../utils/format'
import { createHeartRate, keepAwake, onSelectButton, vibrate } from '../../utils/device'
import { esconderBarraDoSistema } from '../../utils/ui'

// Condução do treino. Fases:
//   pronto -> serie -> confirmar -> descanso -> pronto (próxima série) ... -> fim
// Ao terminar a última série de um exercício entra a fase "concluido": a tela
// confirma e mostra os exercícios que faltam para escolher o próximo (igual ao
// app). As setas ‹ › passam só pelos exercícios que ainda têm série.
// O estado é salvo a cada mudança para o treino sobreviver se o app fechar.
// Os tempos usam Date.now(), então continuam certos mesmo com a tela apagada.

const W = SCREEN.w
const MAIN_LABEL = { pronto: 'INICIAR SÉRIE', serie: 'CONCLUIR SÉRIE', confirmar: 'CONFIRMAR', descanso: 'INICIAR SÉRIE' }
/** Bolinhas de série que cabem na linha. */
const MAX_DOTS = 10
/** Raio do anel do tempo (série e descanso). */
const RAIO = 68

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
      esconderBarraDoSistema()
      const w = (type, opts) => createWidget(type, opts)
      this.ui = {}
      const ui = this.ui
      const PRETO = 0x000000

      w(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })

      // Faixa do topo: a cor diz a fase (FAIXA em theme.js). Leva o nome do
      // treino, o ✕ de encerrar e o tempo na academia.
      ui.faixa = w(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(FAIXA_H), color: FAIXA.pronto.cor })
      ui.fase = w(widget.TEXT, { x: px(54), y: px(22), w: px(112), h: px(22), text: '', text_size: px(15), color: PRETO, text_style: text_style.ELLIPSIS })
      ui.routine = w(widget.TEXT, {
        x: px(54), y: px(46), w: px(112), h: px(28), text: this.s.routineNome, text_size: px(19), color: 0x26272b, text_style: text_style.ELLIPSIS,
      })
      // ✕: bolinha preta (aparece em qualquer cor de faixa); abre "Sair do treino?".
      // (imagem desenhada: a fonte do relógio não tem o caractere ✕).
      ui.close = w(widget.BUTTON, {
        x: px(172), y: px(24), w: px(46), h: px(46), normal_src: 'fechar.png', press_src: 'fechar-press.png',
        click_func: () => this.abrirSair(),
      })
      w(widget.TEXT, { x: px(224), y: px(22), w: px(114), h: px(18), text: 'na academia', text_size: px(13), color: 0x3a3b40, align_h: align.RIGHT })
      ui.total = w(widget.TEXT, { x: px(214), y: px(40), w: px(124), h: px(36), text: '0:00', text_size: px(28), color: PRETO, align_h: align.RIGHT })

      // Nome do exercício (ou "Próxima: 70 × 8" no descanso) e a linha de baixo.
      ui.exercise = w(widget.TEXT, {
        x: px(26), y: px(94), w: px(W - 52), h: px(36), text: '', text_size: px(26), color: COLOR.text, text_style: text_style.ELLIPSIS,
      })
      // Bolinhas das séries do exercício: feita (azul válida, cinza aquecimento),
      // atual (branca) e por fazer (escura).
      ui.dots = []
      for (let k = 0; k < MAX_DOTS; k++) {
        ui.dots.push(w(widget.FILL_RECT, { x: px(26 + k * 26), y: px(136), w: px(18), h: px(18), radius: px(9), color: COLOR.dotTodo }))
      }
      ui.info = w(widget.TEXT, { x: px(26), y: px(132), w: px(W - 52), h: px(26), text: '', text_size: px(15), color: COLOR.muted })

      // Pronto: a carga grande e as reps.
      ui.carga = w(widget.TEXT, { x: 0, y: px(166), w: px(W), h: px(88), text: '', text_size: px(70), color: COLOR.text, align_h: align.CENTER_H })
      ui.repsTxt = w(widget.TEXT, { x: 0, y: px(254), w: px(W), h: px(40), text: '', text_size: px(30), color: COLOR.accent, align_h: align.CENTER_H })

      // Em série e descanso: anel com o tempo no meio.
      const ring = { x: px(195 - RAIO), y: px(240 - RAIO), w: px(2 * RAIO), h: px(2 * RAIO), line_width: px(10) }
      ui.trilho = w(widget.ARC, { ...ring, start_angle: -90, end_angle: 270, color: COLOR.ring })
      ui.arco = w(widget.ARC, { ...ring, start_angle: -90, end_angle: -89, color: COLOR.text })
      ui.tempo = w(widget.TEXT, { x: 0, y: px(210), w: px(W), h: px(56), text: '', text_size: px(46), color: COLOR.text, align_h: align.CENTER_H })
      ui.tempoSub = w(widget.TEXT, { x: 0, y: px(264), w: px(W), h: px(22), text: '', text_size: px(15), color: COLOR.muted, align_h: align.CENTER_H })

      // Confirmar: ajuste de carga e reps.
      const stepper = (y, onMinus, onPlus) => ({
        minus: w(widget.BUTTON, {
          x: px(PAD), y: px(y), w: px(78), h: px(68), radius: px(20), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '−', text_size: px(40), color: COLOR.text, click_func: onMinus,
        }),
        value: w(widget.TEXT, {
          x: px(98), y: px(y), w: px(194), h: px(68), text: '', text_size: px(42), color: COLOR.text, align_h: align.CENTER_H, align_v: align.CENTER_V,
        }),
        plus: w(widget.BUTTON, {
          x: px(292), y: px(y), w: px(78), h: px(68), radius: px(20), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '+', text_size: px(40), color: COLOR.text, click_func: onPlus,
        }),
      })
      ui.cargaStep = stepper(166, () => this.adjust('carga', -this.passoKg()), () => this.adjust('carga', this.passoKg()))
      ui.repsStep = stepper(244, () => this.adjust('reps', -1), () => this.adjust('reps', 1))
      ui.dica = w(widget.TEXT, { x: 0, y: px(318), w: px(W), h: px(24), text: '', text_size: px(15), color: COLOR.faint, align_h: align.CENTER_H })

      ui.hr = w(widget.TEXT, { x: px(110), y: px(316), w: px(170), h: px(26), text: '', text_size: px(16), color: COLOR.faint, align_h: align.CENTER_H })
      ui.prev = w(widget.BUTTON, {
        x: px(26), y: px(306), w: px(70), h: px(40), radius: px(20), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: '‹', text_size: px(26), color: COLOR.muted, click_func: () => this.jumpExercise(-1),
      })
      ui.next = w(widget.BUTTON, {
        x: px(294), y: px(306), w: px(70), h: px(40), radius: px(20), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: '›', text_size: px(26), color: COLOR.muted, click_func: () => this.jumpExercise(1),
      })

      // Botão principal: azul (iniciar, confirmar), branco em série e mais
      // curto no descanso, com o +30s ao lado.
      const principal = (largura, cor, press, corTexto) =>
        w(widget.BUTTON, {
          x: px(PAD), y: px(356), w: px(largura), h: px(78), radius: px(39),
          normal_color: cor, press_color: press, text: '', text_size: px(26), color: corTexto,
          click_func: () => this.mainAction(),
        })
      ui.main = principal(W - 2 * PAD, COLOR.accentFill, COLOR.accentPress, COLOR.onAccent)
      ui.mainBranco = principal(W - 2 * PAD, COLOR.text, 0xc9c9c6, PRETO)
      ui.mainCurto = principal(250, COLOR.accentFill, COLOR.accentPress, COLOR.onAccent)
      ui.plus30 = w(widget.BUTTON, {
        x: px(280), y: px(356), w: px(90), h: px(78), radius: px(39), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: '+30s', text_size: px(20), color: COLOR.text, click_func: () => this.addRest(30),
      })

      // Exercício concluído: os que faltam, o primeiro em azul (o próximo da ordem).
      ui.opcoes = [0, 1, 2].map((k) =>
        w(widget.BUTTON, {
          x: px(PAD), y: px(166 + k * 60), w: px(W - 2 * PAD), h: px(52), radius: px(18),
          normal_color: k === 0 ? COLOR.accentFill : COLOR.surface, press_color: k === 0 ? COLOR.accentPress : COLOR.surfaceAlt,
          text: '', text_size: px(20), color: COLOR.text,
          click_func: () => this.escolher(k),
        }),
      )
      ui.outros = w(widget.BUTTON, {
        x: px(PAD), y: px(356), w: px(W - 2 * PAD), h: px(64), radius: px(32), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: 'Outros exercícios ›', text_size: px(19), color: COLOR.muted, click_func: () => this.paginar(),
      })

      // Sair do treino: salvar e encerrar, descartar (nada fica salvo) ou continuar.
      const opcaoSair = (y, h, texto, cor, press, corTexto, fn) =>
        w(widget.BUTTON, {
          x: px(PAD), y: px(y), w: px(W - 2 * PAD), h: px(h), radius: px(h / 2),
          normal_color: cor, press_color: press, text: texto, text_size: px(22), color: corTexto, click_func: fn,
        })
      ui.sairSalvar = opcaoSair(170, 66, 'Salvar e encerrar', COLOR.accentFill, COLOR.accentPress, COLOR.onAccent, () => this.finish())
      ui.sairDescartar = opcaoSair(248, 66, 'Descartar treino', COLOR.badFill, 0x3a1a1d, COLOR.bad, () => this.descartarTreino())
      ui.sairVoltar = opcaoSair(356, 78, 'Continuar treino', COLOR.surfaceAlt, COLOR.surface, COLOR.text, () => this.fecharSair())

      this.offKey = onSelectButton(() => (this.s.phase === 'sair' ? this.fecharSair() : this.s.phase === 'concluido' ? this.escolher(0) : this.mainAction()))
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
      s.descansoTotal = st.descansoSeg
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
      this.s.descansoTotal = (this.s.descansoTotal || 0) + seg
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

    abrirSair() {
      const s = this.s
      if (s.phase === 'sair') return
      s.faseAntes = s.phase
      s.phase = 'sair'
      this.descartarArmado = 0
      this.save()
      this.refresh()
    },

    fecharSair() {
      this.s.phase = this.s.faseAntes || 'pronto'
      this.save()
      this.refresh()
    },

    /** Dois toques: apaga o treino em andamento sem salvar nada e volta ao início. */
    descartarTreino() {
      const agora = Date.now()
      if (agora - (this.descartarArmado || 0) > 3000) {
        this.descartarArmado = agora
        this.set(this.ui.sairDescartar, 'Toque de novo para descartar')
        vibrate(150)
        return
      }
      if (this.timer) clearInterval(this.timer)
      store.setCurrent(null)
      keepAwake(false)
      back()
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
      const bestAntes = store.getBest()
      store.setBest(best)
      if (s.sets.length) {
        // Guarda o que precisa para "Apagar"/"Descartar" desfazer este treino.
        store.setLastSession({
          localId: session.localId,
          nome: s.routineNome,
          fim,
          ultimoAntes: store.getLastRoutineId(),
          bestAntes,
        })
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
    /** Qual faixa mostrar agora (FAIXA em theme.js). */
    faseDaFaixa() {
      const s = this.s
      if (s.phase === 'descanso') return s.avisouFim ? 'podeIr' : 'descanso'
      return FAIXA[s.phase] ? s.phase : 'pronto'
    },

    pintarFaixa() {
      const f = FAIXA[this.faseDaFaixa()]
      try {
        this.ui.faixa.setProperty(prop.MORE, { x: 0, y: 0, w: px(W), h: px(FAIXA_H), color: f.cor })
      } catch (e) {}
      this.set(this.ui.fase, f.texto)
    },

    /** Tempo no meio do anel: fonte menor quando o texto é comprido ("+1:12", "12:05"). */
    tempo(texto) {
      const t = String(texto)
      this.set(this.ui.tempo, t)
      const tam = t.length >= 5 ? 36 : 46
      if (this.tamTempo !== tam) {
        this.tamTempo = tam
        try {
          this.ui.tempo.setProperty(prop.MORE, { x: 0, y: px(tam === 46 ? 210 : 216), w: px(W), h: px(56), text_size: px(tam) })
        } catch (e) {}
      }
    },

    /** Anel: fração de 0 a 1, na cor dada. */
    anel(frac, cor) {
      const f = Math.max(0.004, Math.min(1, frac))
      try {
        this.ui.arco.setProperty(prop.MORE, { start_angle: -90, end_angle: Math.round(-90 + 360 * f), color: cor })
      } catch (e) {}
    },

    tick() {
      const s = this.s
      const now = Date.now()
      this.set(this.ui.total, duration((now - s.inicio) / 1000))
      const bpm = this.hr.current()
      this.set(this.ui.hr, bpm ? '♥ ' + bpm : '')
      if (s.phase === 'sair') return

      if (s.phase === 'concluido') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 0 && !s.avisou) {
          s.avisou = true
          vibrate(900)
        }
        const n = this.opcoesConcluido().length
        const series = s.concluidoSeries ? s.concluidoSeries + ' séries · ' : ''
        this.set(this.ui.info, series + (falta > 0 ? 'descanso ' + duration(falta) + ' · ' : '') + 'faltam ' + n)
        return
      }
      if (s.phase === 'descanso') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 10 && !s.avisou) {
          s.avisou = true
          vibrate(300)
        }
        if (falta <= 0) {
          // Tempo cumprido: vibra uma vez, a faixa fica verde e segue contando
          // o tempo a mais até a pessoa apertar INICIAR SÉRIE (não acaba sozinho).
          if (!s.avisouFim) {
            s.avisouFim = true
            vibrate(900)
            this.save()
            this.pintarFaixa()
            this.set(this.ui.tempoSub, 'a mais')
            try {
              this.ui.tempo.setProperty(prop.MORE, { color: COLOR.good })
            } catch (e) {}
          }
          this.tempo('+' + duration(-falta))
          this.anel(1, COLOR.good)
          return
        }
        this.tempo(duration(falta))
        this.anel(falta / Math.max(1, s.descansoTotal || 60), COLOR.warn)
      } else if (s.phase === 'serie') {
        const seg = (now - s.serieInicio) / 1000
        this.tempo(duration(seg))
        // Volta inteira a cada minuto, como um ponteiro.
        this.anel((seg % 60) / 60, COLOR.text)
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
    cor(widgetRef, color, extra) {
      try {
        widgetRef.setProperty(prop.MORE, { color, ...(extra || {}) })
      } catch (e) {}
    },

    /** Bolinhas das séries do exercício atual; devolve quantas aparecem. */
    pintarBolinhas(visivel) {
      const s = this.s
      const st = this.step()
      const doEx = []
      this.plan.forEach((p, k) => {
        if (st && p.exIndex === st.exIndex) doEx.push({ k, tipo: p.tipo })
      })
      this.ui.dots.forEach((d, j) => {
        const p = doEx[j]
        this.show(d, visivel && !!p)
        if (!visivel || !p) return
        const cor = p.k === s.i ? COLOR.text : s.feitas[p.k] ? (p.tipo === 'valida' ? COLOR.accentFill : COLOR.dotPrep) : COLOR.dotTodo
        try {
          d.setProperty(prop.MORE, { x: px(26 + j * 26), y: px(136), w: px(18), h: px(18), radius: px(9), color: cor })
        } catch (e) {}
      })
      return Math.min(doEx.length, MAX_DOTS)
    },

    refresh() {
      const s = this.s
      const ui = this.ui
      const st = this.step()
      const ex = this.exercise()
      if (!st || !ex) return
      this.pintarFaixa()

      // Menu "Sair do treino?": só ele na tela.
      const sair = s.phase === 'sair'
      ;[ui.sairSalvar, ui.sairDescartar, ui.sairVoltar].forEach((x) => this.show(x, sair))
      this.show(ui.close, !sair)
      if (sair) {
        ;[ui.carga, ui.repsTxt, ui.trilho, ui.arco, ui.tempo, ui.tempoSub, ui.dica, ui.prev, ui.next, ui.hr, ui.main, ui.mainBranco, ui.mainCurto, ui.plus30, ui.outros]
          .concat(ui.opcoes)
          .forEach((x) => this.show(x, false))
        ;[ui.cargaStep, ui.repsStep].forEach((g) => [g.minus, g.value, g.plus].forEach((x) => this.show(x, false)))
        this.pintarBolinhas(false)
        this.set(ui.sairDescartar, 'Descartar treino')
        this.set(ui.exercise, 'Sair do treino?')
        this.cor(ui.exercise, COLOR.text, { text_size: px(26) })
        const n = s.sets.length
        this.set(ui.info, n ? n + (n === 1 ? ' série feita' : ' séries feitas') : 'Nenhuma série feita ainda')
        this.cor(ui.info, COLOR.muted, { x: px(26), y: px(132), w: px(W - 52), h: px(26) })
        this.tick()
        return
      }

      const fase = s.phase
      const concluido = fase === 'concluido'
      const confirmando = fase === 'confirmar'
      const descansando = fase === 'descanso'
      const emSerie = fase === 'serie'
      const pronto = fase === 'pronto'
      const porLado = ex.cargaPorLado ? '/lado' : ''
      const meta = kg(s.carga).replace(' kg', '') + porLado + ' × ' + s.reps

      // O que aparece em cada fase.
      this.show(ui.carga, pronto)
      this.show(ui.repsTxt, pronto)
      ;[ui.trilho, ui.arco, ui.tempo, ui.tempoSub].forEach((x) => this.show(x, emSerie || descansando))
      ;[ui.cargaStep, ui.repsStep].forEach((g) => [g.minus, g.value, g.plus].forEach((x) => this.show(x, confirmando)))
      this.show(ui.dica, confirmando)
      this.show(ui.prev, pronto)
      this.show(ui.next, pronto)
      this.show(ui.hr, pronto || emSerie)
      this.show(ui.main, pronto || confirmando)
      this.show(ui.mainBranco, emSerie)
      this.show(ui.mainCurto, descansando)
      this.show(ui.plus30, descansando)
      ui.opcoes.forEach((b) => this.show(b, false))
      this.show(ui.outros, false)

      // Nome do exercício: fonte menor quando o nome é comprido.
      const titulo = concluido ? '✓ ' + (s.concluidoNome || ex.nome) : descansando ? 'Próxima: ' + meta : ex.nome
      this.set(ui.exercise, titulo)
      this.cor(ui.exercise, COLOR.text, { text_size: px(titulo.length > 20 ? 22 : 26) })

      if (concluido) {
        this.pintarBolinhas(false)
        this.cor(ui.info, COLOR.muted, { x: px(26), y: px(132), w: px(W - 52), h: px(26) })
        const lista = this.opcoesConcluido()
        ui.opcoes.forEach((b, k) => {
          const g = lista[s.pagina * 3 + k]
          this.show(b, !!g)
          if (g) this.set(b, (k === 0 && s.pagina === 0 ? 'Próximo: ' : '') + g.nome)
        })
        this.show(ui.outros, lista.length > 3)
        this.tick()
        return
      }

      if (descansando) {
        this.pintarBolinhas(false)
        this.set(ui.info, 'série ' + (st.setIndex + 1) + ' de ' + st.total + ' · ' + ex.nome)
        this.cor(ui.info, COLOR.muted, { x: px(26), y: px(132), w: px(W - 52), h: px(26) })
        this.cor(ui.tempo, s.avisouFim ? COLOR.good : COLOR.warn)
        this.set(ui.tempoSub, s.avisouFim ? 'a mais' : 'de ' + duration(s.descansoTotal || st.descansoSeg))
      } else if (confirmando) {
        this.pintarBolinhas(false)
        this.set(ui.info, 'Como foi a série?')
        this.cor(ui.info, COLOR.muted, { x: px(26), y: px(132), w: px(W - 52), h: px(26) })
        this.set(ui.cargaStep.value, kg(s.carga) + porLado)
        this.set(ui.repsStep.value, s.reps + ' reps')
        this.set(ui.dica, 'meta ' + kg(st.cargaKg).replace(' kg', '') + porLado + ' × ' + st.reps + ' · passo de ' + kg(this.passoKg()))
      } else {
        // Pronto e em série: bolinhas e "2 de 5 · válida" ao lado.
        const n = this.pintarBolinhas(true)
        this.set(ui.info, st.setIndex + 1 + ' de ' + st.total + ' · ' + (st.tipo === 'valida' ? 'válida' : 'aquecimento'))
        this.cor(ui.info, st.tipo === 'valida' ? COLOR.accent : COLOR.muted, { x: px(26 + n * 26 + 8), y: px(132), w: px(W - 52 - n * 26 - 8), h: px(26) })
        if (pronto) {
          this.set(ui.carga, s.carga ? kg(s.carga) + porLado : s.reps + ' reps')
          this.set(ui.repsTxt, s.carga ? '× ' + s.reps + ' reps' : ex.nota || '')
        } else {
          this.cor(ui.tempo, COLOR.text)
          this.tempo('0:00')
          this.set(ui.tempoSub, 'meta ' + meta)
        }
      }

      // Na última série que falta no treino, confirmar finaliza.
      const ultima = confirmando && this.pendentes().every((g) => g.faltam === 1 && g.primeira === s.i)
      const rotulo = ultima ? 'FINALIZAR' : MAIN_LABEL[fase] || ''
      ;[ui.main, ui.mainBranco, ui.mainCurto].forEach((b) => this.set(b, rotulo))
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
