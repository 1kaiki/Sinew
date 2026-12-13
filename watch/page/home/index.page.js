import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, deleteWidget, widget, align, prop, text_style } from '@zos/ui'
import { push } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, SCREEN } from '../../utils/theme'
import { onSelectButton } from '../../utils/device'
import { store, nextRoutineId } from '../../utils/store'
import { esconderBarraDoSistema } from '../../utils/ui'

// Tela inicial (visual "anel no centro"): um treino por vez no meio da tela,
// começando pelo de hoje (ou pelo que está em andamento); ‹ › trocam o treino.
// Embaixo, o último treino feito com "Apagar" (para tirar um treino de teste)
// e o botão de começar. Ao abrir, busca os treinos atualizados da conta e
// envia as sessões que ficaram pendentes.

const W = SCREEN.w

/** "hoje 00:53", "ontem 19:10" ou "08/12". */
function quando(ts) {
  const d = new Date(ts)
  const hoje = new Date()
  const hm = d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0')
  const dia = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
  const dif = Math.round((dia(hoje) - dia(d)) / 86400000)
  if (dif === 0) return 'hoje ' + hm
  if (dif === 1) return 'ontem ' + hm
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0')
}

Page(
  BasePage({
    state: { widgets: [], status: null, apagarArmado: 0 },

    onInit() {
      esconderBarraDoSistema()
      this.syncFromPhone()
    },

    build() {
      this.render()
      this.ligarBotao()
    },

    /** Botão de cima do relógio: começa (ou continua) o treino mostrado. */
    ligarBotao() {
      // O onKey é um só para o app: a tela de treino troca e, ao fechar, desliga.
      this.offKey = onSelectButton(() => this.atual && this.abrir(this.atual.id, this.atual.emAndamento))
    },

    onResume() {
      // Voltando do resumo: o "último treino" mudou.
      this.state.idx = 0
      this.render()
      this.ligarBotao()
    },

    clear() {
      this.state.widgets.forEach((w) => {
        try {
          deleteWidget(w)
        } catch (e) {}
      })
      this.state.widgets = []
    },

    add(type, opts) {
      const w = createWidget(type, opts)
      this.state.widgets.push(w)
      return w
    },

    /** Treinos na ordem de navegação: o em andamento (se houver) e o de hoje primeiro. */
    lista() {
      const routines = store.getRoutines()
      const current = store.getCurrent()
      const nextId = nextRoutineId(routines)
      const primeiro = current && current.routineId ? current.routineId : nextId
      const k = Math.max(0, routines.findIndex((r) => r.id === primeiro))
      return { routines: routines.slice(k).concat(routines.slice(0, k)), current, nextId }
    },

    render() {
      this.clear()
      const { routines, current, nextId } = this.lista()
      const ultimo = store.ultimoTreino()
      const n = routines.length
      const idx = ((this.state.idx || 0) % n + n) % n
      const r = routines[idx]
      const emAndamento = !!(current && current.routineId === r.id)
      const CX = W / 2
      const ANEL_Y = 190

      this.add(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })

      // Topo, no meio (longe dos cantos): logo e estado da conexão.
      this.add(widget.IMG, { x: px(CX - 48), y: px(22), src: 'marca.png' })
      this.state.status = this.add(widget.TEXT, {
        x: px(60), y: px(58), w: px(W - 120), h: px(22), text: '', text_size: px(14), color: COLOR.faint, align_h: align.CENTER_H,
      })

      // Anel: em que treino da lista você está (1 de 5, 2 de 5...).
      const RAIO = 104
      const ring = { x: px(CX - RAIO), y: px(ANEL_Y - RAIO), w: px(2 * RAIO), h: px(2 * RAIO), line_width: px(8) }
      this.add(widget.ARC, { ...ring, start_angle: -90, end_angle: 270, color: COLOR.ring })
      this.add(widget.ARC, { ...ring, start_angle: -90, end_angle: Math.round(-90 + (360 * (idx + 1)) / n), color: emAndamento ? COLOR.warn : COLOR.accentFill })

      const rotulo = emAndamento ? 'Em andamento' : r.id === nextId ? 'Treino de hoje' : 'Treino ' + (idx + 1) + ' de ' + n
      this.add(widget.TEXT, { x: 0, y: px(ANEL_Y - 62), w: px(W), h: px(22), text: rotulo, text_size: px(15), color: emAndamento ? COLOR.warn : COLOR.muted, align_h: align.CENTER_H })
      const tam = r.nome.length <= 4 ? 58 : r.nome.length <= 7 ? 42 : 30
      this.add(widget.TEXT, {
        x: px(CX - 100), y: px(ANEL_Y - 38 + (58 - tam) / 2), w: px(200), h: px(72), text: r.nome, text_size: px(tam), color: COLOR.text, align_h: align.CENTER_H, text_style: text_style.ELLIPSIS,
      })
      const series = r.exercicios.reduce((a, e) => a + e.seriesPrep + e.seriesValidas, 0)
      this.add(widget.TEXT, {
        x: 0, y: px(ANEL_Y + 36), w: px(W), h: px(22), text: r.exercicios.length + ' exerc. · ' + series + ' séries', text_size: px(15), color: COLOR.muted, align_h: align.CENTER_H,
      })

      // ‹ › trocam o treino mostrado.
      if (n > 1) {
        const seta = (x, texto, d) =>
          this.add(widget.BUTTON, {
            x: px(x), y: px(ANEL_Y - 32), w: px(52), h: px(64), radius: px(26), normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
            text: texto, text_size: px(30), color: COLOR.muted, click_func: () => this.mudar(d),
          })
        seta(14, '‹', -1)
        seta(W - 66, '›', 1)
      }

      // Último treino feito, com Apagar (dois toques, para não apagar sem querer).
      if (ultimo) {
        this.add(widget.TEXT, {
          x: px(40), y: px(ANEL_Y + 116), w: px(220), h: px(24), text: 'Último: ' + ultimo.nome + ', ' + quando(ultimo.fim), text_size: px(14), color: COLOR.faint, align_h: align.RIGHT, text_style: text_style.ELLIPSIS,
        })
        const apagar = this.add(widget.BUTTON, {
          x: px(268), y: px(ANEL_Y + 110), w: px(86), h: px(36), radius: px(18), normal_color: COLOR.badFill, press_color: 0x3a1a1d,
          text: 'Apagar', text_size: px(15), color: COLOR.bad, click_func: () => this.apagarUltimo(apagar),
        })
      }

      // Botão no meio, embaixo (os cantos de baixo também são arredondados).
      this.add(widget.BUTTON, {
        x: px(CX - 110), y: px(346), w: px(220), h: px(76), radius: px(38),
        normal_color: emAndamento ? COLOR.surfaceAlt : COLOR.accentFill, press_color: emAndamento ? COLOR.surface : COLOR.accentPress,
        text: emAndamento ? 'CONTINUAR' : 'COMEÇAR', text_size: px(24), color: emAndamento ? COLOR.accent : COLOR.onAccent,
        click_func: () => this.abrir(r.id, emAndamento),
      })
      this.atual = { id: r.id, emAndamento }
    },

    mudar(d) {
      this.state.idx = (this.state.idx || 0) + d
      this.render()
    },

    abrir(routineId, emAndamento) {
      if (emAndamento) push({ url: 'page/workout/index.page', params: JSON.stringify({ resume: true }) })
      else this.start(routineId)
    },

    start(routineId) {
      push({ url: 'page/workout/index.page', params: JSON.stringify({ routineId }) })
    },

    apagarUltimo(botao) {
      const agora = Date.now()
      if (agora - this.state.apagarArmado > 3000) {
        this.state.apagarArmado = agora
        try {
          botao.setProperty(prop.TEXT, 'Confirmar?')
        } catch (e) {}
        return
      }
      this.state.apagarArmado = 0
      const localId = store.apagarUltimo()
      // Se já tinha ido para a conta, apaga lá também (sem conexão, fica só aqui).
      if (localId) this.request({ method: 'session.delete', params: { localId } }).catch(() => {})
      this.render()
      this.setStatus('treino apagado')
    },

    setStatus(text) {
      try {
        if (this.state.status) this.state.status.setProperty(prop.TEXT, text)
      } catch (e) {}
    },

    // Pede ao Side Service (no celular) os treinos da conta e envia a fila.
    syncFromPhone() {
      this.request({ method: 'routines.get', params: {} })
        .then((res) => {
          if (res && Array.isArray(res.routines) && res.routines.length) {
            store.setRoutines(res.routines)
            this.render()
            this.setStatus('● sincronizado')
            try {
              this.state.status.setProperty(prop.MORE, { color: COLOR.good })
            } catch (e) {}
          } else if (res && res.paired === false) {
            this.setStatus('não pareado')
          }
        })
        .catch(() => this.setStatus('offline'))

      store.getQueue().forEach((session) => {
        this.request({ method: 'session.save', params: { session } })
          .then((res) => {
            if (res && res.ok) store.dequeue(session.localId)
          })
          .catch(() => {})
      })
    },

    onDestroy() {
      if (this.offKey) this.offKey()
      this.clear()
    },
  }),
)
