import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, align, text_style, prop } from '@zos/ui'
import { back, replace } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, SCREEN } from '../../utils/theme'
import { store } from '../../utils/store'
import { buildPlan, cargaTotal, duration, estimate1RM, kg } from '../../utils/format'
import { createHeartRate, keepAwake, onSelectButton, vibrate } from '../../utils/device'
import { esconderBarraDoSistema } from '../../utils/ui'

// Condução do treino (visual "anel no centro"): o topo mostra o treino e o
// tempo na academia, o anel no meio mostra a carga ou o tempo, as bolinhas
// numeradas mostram as séries do exercício e o botão fica no meio, embaixo,
// longe dos cantos arredondados do Bip 6. Fases:
//   pronto -> serie -> confirmar -> descanso -> pronto (próxima série) ... -> fim
// Ao terminar a última série de um exercício entra a fase "concluido": a tela
// confirma e mostra os exercícios que faltam para escolher o próximo (igual ao
// app). As setas ‹ › passam só pelos exercícios que ainda têm série.
// O estado é salvo a cada mudança para o treino sobreviver se o app fechar.
// Os tempos usam Date.now(), então continuam certos mesmo com a tela apagada.

const W = SCREEN.w
const MAIN_LABEL = { pronto: 'INICIAR', serie: 'CONCLUIR', descanso: 'INICIAR' }
/** Bolinhas de série que cabem na linha (34 px cada, 8 entre elas). */
const MAX_DOTS = 8
const DOT = 34
const DOT_GAP = 8
/** Anel no centro da tela: centro (vertical) e raio. */
const ANEL_Y = 196
const RAIO = 82
/** Linha das bolinhas e altura do botão principal. */
const DOTS_Y = 296
const BOTAO_Y = 346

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
      const CX = W / 2

      w(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })

      // Topo, no meio (os cantos da tela são arredondados): "BTO · 18:42".
      ui.routine = w(widget.TEXT, {
        x: px(40), y: px(20), w: px(CX - 44), h: px(28), text: this.s.routineNome + ' ·', text_size: px(19), color: COLOR.muted, align_h: align.RIGHT, text_style: text_style.ELLIPSIS,
      })
      ui.total = w(widget.TEXT, { x: px(CX + 4), y: px(20), w: px(120), h: px(28), text: '0:00', text_size: px(19), color: COLOR.accent })

      // Nome do exercício (ou o título da fase), no meio.
      ui.exercise = w(widget.TEXT, {
        x: px(40), y: px(52), w: px(W - 80), h: px(32), text: '', text_size: px(22), color: COLOR.text, align_h: align.CENTER_H, text_style: text_style.ELLIPSIS,
      })
      ui.info = w(widget.TEXT, { x: px(40), y: px(86), w: px(W - 80), h: px(24), text: '', text_size: px(15), color: COLOR.muted, align_h: align.CENTER_H })

      // ✕ à esquerda do anel: abre "Sair do treino?" (imagem: a fonte não tem o ✕).
      ui.close = w(widget.BUTTON, {
        x: px(26), y: px(100), w: px(46), h: px(46), normal_src: 'fechar.png', press_src: 'fechar-press.png',
        click_func: () => this.abrirSair(),
      })

      // Anel no centro: tempo da série (branco), descanso (laranja, verde quando
      // cumpriu) e, antes da série, quanto do exercício já foi.
      const ring = { x: px(CX - RAIO), y: px(ANEL_Y - RAIO), w: px(2 * RAIO), h: px(2 * RAIO), line_width: px(10) }
      ui.trilho = w(widget.ARC, { ...ring, start_angle: -90, end_angle: 270, color: COLOR.ring })
      ui.arco = w(widget.ARC, { ...ring, start_angle: -90, end_angle: -89, color: COLOR.text })
      ui.anelTopo = w(widget.TEXT, { x: 0, y: px(ANEL_Y - 58), w: px(W), h: px(22), text: '', text_size: px(15), color: COLOR.muted, align_h: align.CENTER_H })
      ui.tempo = w(widget.TEXT, { x: 0, y: px(ANEL_Y - 36), w: px(W), h: px(70), text: '', text_size: px(58), color: COLOR.text, align_h: align.CENTER_H })
      ui.tempoSub = w(widget.TEXT, { x: 0, y: px(ANEL_Y + 34), w: px(W), h: px(32), text: '', text_size: px(17), color: COLOR.muted, align_h: align.CENTER_H })

      // Trocar de exercício (antes da série): ‹ › dos lados do anel.
      ui.prev = w(widget.BUTTON, {
        x: px(22), y: px(ANEL_Y - 10), w: px(56), h: px(64), radius: px(28), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: '‹', text_size: px(30), color: COLOR.muted, click_func: () => this.jumpExercise(-1),
      })
      ui.next = w(widget.BUTTON, {
        x: px(W - 78), y: px(ANEL_Y - 10), w: px(56), h: px(64), radius: px(28), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: '›', text_size: px(30), color: COLOR.muted, click_func: () => this.jumpExercise(1),
      })

      // Séries do exercício em bolinhas numeradas (A = aquecimento): feita
      // (azul válida, cinza aquecimento), atual (branca) e por fazer (escura).
      ui.dots = []
      for (let k = 0; k < MAX_DOTS; k++) {
        ui.dots.push({
          fundo: w(widget.FILL_RECT, { x: px(CX), y: px(DOTS_Y), w: px(DOT), h: px(DOT), radius: px(DOT / 2), color: COLOR.dotTodo }),
          texto: w(widget.TEXT, { x: px(CX), y: px(DOTS_Y), w: px(DOT), h: px(DOT), text: '', text_size: px(15), color: COLOR.muted, align_h: align.CENTER_H, align_v: align.CENTER_V }),
        })
      }

      // Como foi a série: carga e reps em pílulas, − e + redondos.
      const stepper = (y, onMinus, onPlus) => ({
        minus: w(widget.BUTTON, {
          x: px(26), y: px(y), w: px(72), h: px(72), radius: px(36), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '−', text_size: px(36), color: COLOR.text, click_func: onMinus,
        }),
        fundo: w(widget.FILL_RECT, { x: px(106), y: px(y), w: px(178), h: px(72), radius: px(36), color: COLOR.surface }),
        value: w(widget.TEXT, {
          x: px(106), y: px(y), w: px(178), h: px(72), text: '', text_size: px(36), color: COLOR.text, align_h: align.CENTER_H, align_v: align.CENTER_V,
        }),
        plus: w(widget.BUTTON, {
          x: px(W - 98), y: px(y), w: px(72), h: px(72), radius: px(36), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: '+', text_size: px(36), color: COLOR.text, click_func: onPlus,
        }),
      })
      ui.cargaStep = stepper(114, () => this.adjust('carga', -this.passoKg()), () => this.adjust('carga', this.passoKg()))
      ui.repsStep = stepper(196, () => this.adjust('reps', -1), () => this.adjust('reps', 1))
      ui.dica = w(widget.TEXT, { x: px(30), y: px(276), w: px(W - 60), h: px(24), text: '', text_size: px(14), color: COLOR.faint, align_h: align.CENTER_H })
      ui.ok = w(widget.BUTTON, {
        x: px(CX - 45), y: px(310), w: px(90), h: px(90), normal_src: 'ok.png', press_src: 'ok-press.png',
        click_func: () => this.mainAction(),
      })

      // Botão principal no meio (longe dos cantos de baixo): azul para iniciar,
      // branco em série. No descanso fica entre o −15 e o +15.
      const principal = (x, largura, cor, press, corTexto) =>
        w(widget.BUTTON, {
          x: px(x), y: px(BOTAO_Y), w: px(largura), h: px(76), radius: px(38),
          normal_color: cor, press_color: press, text: '', text_size: px(24), color: corTexto,
          click_func: () => this.mainAction(),
        })
      ui.main = principal(CX - 110, 220, COLOR.accentFill, COLOR.accentPress, COLOR.onAccent)
      ui.mainBranco = principal(CX - 110, 220, COLOR.text, 0xc9c9c6, PRETO)
      ui.mainCurto = principal(112, W - 224, COLOR.accentFill, COLOR.accentPress, COLOR.onAccent)
      const ajuste = (x, texto, seg) =>
        w(widget.BUTTON, {
          x: px(x), y: px(BOTAO_Y), w: px(72), h: px(76), radius: px(36), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: texto, text_size: px(19), color: COLOR.text, click_func: () => this.addRest(seg),
        })
      ui.menos15 = ajuste(32, '−15', -15)
      ui.mais15 = ajuste(W - 104, '+15', 15)

      // Exercício concluído: os que faltam, o primeiro em azul (o próximo da ordem).
      ui.opcoes = [0, 1, 2].map((k) =>
        w(widget.BUTTON, {
          x: px(34), y: px(152 + k * 62), w: px(W - 68), h: px(54), radius: px(27),
          normal_color: k === 0 ? COLOR.accentFill : COLOR.surface, press_color: k === 0 ? COLOR.accentPress : COLOR.surfaceAlt,
          text: '', text_size: px(19), color: COLOR.text,
          click_func: () => this.escolher(k),
        }),
      )
      ui.outros = w(widget.BUTTON, {
        x: px(CX - 130), y: px(BOTAO_Y), w: px(260), h: px(64), radius: px(32), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
        text: 'Outros exercícios ›', text_size: px(19), color: COLOR.muted, click_func: () => this.paginar(),
      })

      // Sair do treino: salvar e encerrar, descartar (nada fica salvo) ou continuar.
      const opcaoSair = (x, y, largura, h, texto, cor, press, corTexto, fn) =>
        w(widget.BUTTON, {
          x: px(x), y: px(y), w: px(largura), h: px(h), radius: px(h / 2),
          normal_color: cor, press_color: press, text: texto, text_size: px(21), color: corTexto, click_func: fn,
        })
      ui.sairSalvar = opcaoSair(34, 130, W - 68, 66, 'Salvar e encerrar', COLOR.accentFill, COLOR.accentPress, COLOR.onAccent, () => this.finish())
      ui.sairDescartar = opcaoSair(34, 210, W - 68, 66, 'Descartar treino', COLOR.badFill, 0x3a1a1d, COLOR.bad, () => this.descartarTreino())
      ui.sairVoltar = opcaoSair(CX - 120, BOTAO_Y, 240, 76, 'Continuar treino', COLOR.surfaceAlt, COLOR.surface, COLOR.text, () => this.fecharSair())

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

    /** −15 / +15 no descanso. Voltar a ter tempo pela frente desfaz o "Pode ir". */
    addRest(seg) {
      const s = this.s
      if (s.phase !== 'descanso') return
      s.descansoFim = Math.max(Date.now(), s.descansoFim) + seg * 1000
      if (seg < 0) s.descansoFim = Math.max(Date.now(), s.descansoFim)
      s.descansoTotal = Math.max(0, (s.descansoTotal || 0) + seg)
      s.avisou = false
      if (s.descansoFim > Date.now()) s.avisouFim = false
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
    /** Texto grande no meio do anel: fonte menor quando é comprido ("+1:12", "22,5 kg"). */
    tempo(texto, cor) {
      const t = String(texto)
      this.set(this.ui.tempo, t)
      const tam = t.length >= 7 ? 38 : t.length >= 5 ? 46 : 58
      if (this.tamTempo !== tam || this.corTempo !== cor) {
        this.tamTempo = tam
        this.corTempo = cor
        try {
          this.ui.tempo.setProperty(prop.MORE, { x: 0, y: px(ANEL_Y - 36 + (58 - tam) / 2), w: px(W), h: px(70), text_size: px(tam), color: cor || COLOR.text })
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
      if (s.phase === 'sair') return

      if (s.phase === 'concluido') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 0 && !s.avisou) {
          s.avisou = true
          vibrate(900)
        }
        const n = this.opcoesConcluido().length
        this.set(this.ui.info, (falta > 0 ? 'descanso ' + duration(falta) + ' · ' : '') + 'faltam ' + n)
        return
      }
      if (s.phase === 'descanso') {
        const falta = (s.descansoFim - now) / 1000
        if (falta <= 10 && !s.avisou) {
          s.avisou = true
          vibrate(300)
        }
        if (falta <= 0) {
          // Tempo cumprido: vibra uma vez, o anel fica verde e segue contando o
          // tempo a mais até a pessoa apertar INICIAR (não acaba sozinho).
          if (!s.avisouFim) {
            s.avisouFim = true
            vibrate(900)
            this.save()
            this.set(this.ui.exercise, 'Pode ir')
            this.cor(this.ui.exercise, COLOR.good)
            this.set(this.ui.anelTopo, 'cumprido')
          }
          this.tempo('+' + duration(-falta), COLOR.good)
          this.anel(1, COLOR.good)
          return
        }
        this.tempo(duration(falta), COLOR.text)
        this.anel(falta / Math.max(1, s.descansoTotal || 60), COLOR.warn)
      } else if (s.phase === 'serie') {
        const seg = (now - s.serieInicio) / 1000
        this.tempo(duration(seg), COLOR.text)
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

    /** Bolinhas numeradas das séries do exercício atual, centralizadas. */
    pintarBolinhas(visivel) {
      const s = this.s
      const st = this.step()
      const doEx = []
      this.plan.forEach((p, k) => {
        if (st && p.exIndex === st.exIndex) doEx.push({ k, tipo: p.tipo })
      })
      const lista = doEx.slice(0, MAX_DOTS)
      const preps = lista.filter((p) => p.tipo !== 'valida').length
      const total = lista.length * DOT + Math.max(0, lista.length - 1) * DOT_GAP
      const x0 = W / 2 - total / 2
      let nPrep = 0
      let nVal = 0
      this.ui.dots.forEach((d, j) => {
        const p = lista[j]
        const mostra = visivel && !!p
        this.show(d.fundo, mostra)
        this.show(d.texto, mostra)
        if (!mostra) return
        const rotulo = p.tipo === 'valida' ? String(++nVal) : preps > 1 ? 'A' + ++nPrep : 'A'
        const atual = p.k === s.i
        const feita = !!s.feitas[p.k]
        const fundo = atual ? COLOR.text : feita ? (p.tipo === 'valida' ? COLOR.accentFill : COLOR.dotPrep) : COLOR.dotTodo
        const corTexto = atual ? 0x000000 : feita ? COLOR.onAccent : COLOR.muted
        const x = Math.round(x0 + j * (DOT + DOT_GAP))
        try {
          d.fundo.setProperty(prop.MORE, { x: px(x), y: px(DOTS_Y), w: px(DOT), h: px(DOT), radius: px(DOT / 2), color: fundo })
          d.texto.setProperty(prop.MORE, { x: px(x), y: px(DOTS_Y), w: px(DOT), h: px(DOT), color: corTexto, text_size: px(rotulo.length > 1 ? 13 : 15) })
        } catch (e) {}
        this.set(d.texto, rotulo)
      })
    },

    refresh() {
      const s = this.s
      const ui = this.ui
      const st = this.step()
      const ex = this.exercise()
      if (!st || !ex) return

      const fase = s.phase
      const sair = fase === 'sair'
      const concluido = fase === 'concluido'
      const confirmando = fase === 'confirmar'
      const descansando = fase === 'descanso'
      const emSerie = fase === 'serie'
      const pronto = fase === 'pronto'
      const comAnel = pronto || emSerie || descansando
      const porLado = ex.cargaPorLado ? '/lado' : ''
      const meta = kg(s.carga).replace(' kg', '') + porLado + ' × ' + s.reps

      // O que aparece em cada fase.
      ;[ui.sairSalvar, ui.sairDescartar, ui.sairVoltar].forEach((x) => this.show(x, sair))
      this.show(ui.close, !sair && !confirmando)
      ;[ui.trilho, ui.arco, ui.anelTopo, ui.tempo, ui.tempoSub].forEach((x) => this.show(x, comAnel))
      ;[ui.cargaStep, ui.repsStep].forEach((g) => [g.minus, g.fundo, g.value, g.plus].forEach((x) => this.show(x, confirmando)))
      this.show(ui.dica, confirmando)
      this.show(ui.ok, confirmando)
      this.show(ui.prev, pronto)
      this.show(ui.next, pronto)
      this.show(ui.main, pronto)
      this.show(ui.mainBranco, emSerie)
      ;[ui.mainCurto, ui.menos15, ui.mais15].forEach((x) => this.show(x, descansando))
      ui.opcoes.forEach((b) => this.show(b, false))
      this.show(ui.outros, false)
      this.pintarBolinhas(pronto || emSerie || descansando)

      const titulo = (texto, cor) => {
        this.set(ui.exercise, texto)
        this.cor(ui.exercise, cor || COLOR.text, { text_size: px(texto.length > 22 ? 19 : 22) })
      }

      if (sair) {
        titulo('Sair do treino?')
        const n = s.sets.length
        this.set(ui.info, n ? n + (n === 1 ? ' série feita' : ' séries feitas') : 'Nenhuma série feita ainda')
        this.set(ui.sairDescartar, 'Descartar treino')
        this.tick()
        return
      }

      if (concluido) {
        titulo('Exercício concluído', COLOR.good)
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

      if (confirmando) {
        titulo('Como foi a série?')
        this.set(ui.info, ex.nome)
        this.set(ui.cargaStep.value, kg(s.carga) + porLado)
        this.set(ui.repsStep.value, s.reps + ' reps')
        const ultima = this.pendentes().every((g) => g.faltam === 1 && g.primeira === s.i)
        this.set(ui.dica, (ultima ? 'última série: o check finaliza · ' : '') + 'meta ' + kg(st.cargaKg).replace(' kg', '') + porLado + ' × ' + st.reps)
        this.tick()
        return
      }

      const serieTxt = (st.tipo === 'valida' ? 'série ' + (st.setIndex - (ex.seriesPrep || 0) + 1) + ' de ' + (ex.seriesValidas || st.total) : 'aquecimento')
      if (descansando) {
        titulo(s.avisouFim ? 'Pode ir' : 'Descanso', s.avisouFim ? COLOR.good : COLOR.warn)
        this.set(ui.info, 'próxima: ' + meta)
        this.set(ui.anelTopo, s.avisouFim ? 'cumprido' : 'de ' + duration(s.descansoTotal || st.descansoSeg))
        this.set(ui.tempoSub, serieTxt)
      } else if (emSerie) {
        titulo(ex.nome)
        this.set(ui.info, '')
        this.set(ui.anelTopo, serieTxt)
        this.tempo('0:00', COLOR.text)
        this.set(ui.tempoSub, 'meta ' + meta)
      } else {
        // Pronto: a carga grande no meio do anel, as reps embaixo.
        titulo(ex.nome)
        this.set(ui.info, '')
        this.set(ui.anelTopo, serieTxt)
        this.tempo(s.carga ? kg(s.carga) + porLado : s.reps + ' reps', COLOR.text)
        this.set(ui.tempoSub, s.carga ? '× ' + s.reps : ex.nota || '')
        this.cor(ui.tempoSub, COLOR.accent, { text_size: px(s.carga ? 26 : 15) })
        const doEx = this.plan.filter((p) => p.exIndex === st.exIndex)
        const feitas = this.plan.filter((p, k) => p.exIndex === st.exIndex && s.feitas[k]).length
        this.anel(doEx.length ? feitas / doEx.length : 0, COLOR.dotPrep)
      }
      if (!pronto) this.cor(ui.tempoSub, COLOR.muted, { text_size: px(17) })

      const rotulo = MAIN_LABEL[fase] || ''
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
