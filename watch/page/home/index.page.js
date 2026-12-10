import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, deleteWidget, widget, align, prop } from '@zos/ui'
import { push } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, PAD, SCREEN } from '../../utils/theme'
import { store, nextRoutineId } from '../../utils/store'
import { aoTocar, esconderBarraDoSistema } from '../../utils/ui'

// Tela inicial: escolher o treino do dia. O próximo da sequência aparece em
// destaque (cartão azul); os outros em lista. Embaixo, o último treino feito
// com "Apagar" (para tirar um treino de teste). Ao abrir, busca os treinos
// atualizados da conta e envia as sessões que ficaram pendentes.

const W = SCREEN.w
const CW = W - 2 * PAD // largura dos cartões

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
    },

    onResume() {
      // Voltando do resumo: o "último treino" mudou.
      this.render()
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

    render() {
      this.clear()
      const routines = store.getRoutines()
      const nextId = nextRoutineId(routines)
      const next = routines.find((r) => r.id === nextId) || routines[0]
      const current = store.getCurrent()
      const ultimo = store.ultimoTreino()

      this.add(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })

      const list = this.add(widget.VIEW_CONTAINER, {
        x: 0, y: 0, w: px(W), h: px(SCREEN.h), scroll_enable: 1,
      })
      const c = (type, opts) => list.createWidget(type, opts)

      // Cabeçalho: logo e estado da conexão.
      // Longe dos cantos: a tela do Bip 6 tem os cantos bem arredondados.
      c(widget.IMG, { x: px(42), y: px(30), src: 'marca.png' })
      this.state.status = c(widget.TEXT, {
        x: px(180), y: px(34), w: px(166), h: px(24),
        text: '', text_size: px(15), color: COLOR.faint, align_h: align.RIGHT,
      })
      let y = 78

      // Treino interrompido: oferece continuar de onde parou.
      if (current && current.routineId) {
        c(widget.BUTTON, {
          x: px(PAD), y: px(y), w: px(CW), h: px(64), radius: px(18),
          normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: 'Continuar ' + current.routineNome, text_size: px(22), color: COLOR.accent,
          click_func: () => push({ url: 'page/workout/index.page', params: JSON.stringify({ resume: true }) }),
        })
        y += 76
      }

      // Destaque: treino de hoje (o cartão inteiro é o botão).
      const series = next.exercicios.reduce((a, e) => a + e.seriesPrep + e.seriesValidas, 0)
      const cartao = [
        c(widget.FILL_RECT, { x: px(PAD), y: px(y), w: px(CW), h: px(132), radius: px(26), color: COLOR.accentFill }),
        c(widget.TEXT, { x: px(PAD + 20), y: px(y + 14), w: px(260), h: px(22), text: 'Treino de hoje', text_size: px(15), color: 0xdce3ff }),
        c(widget.TEXT, { x: px(PAD + 20), y: px(y + 34), w: px(270), h: px(58), text: next.nome, text_size: px(46), color: COLOR.onAccent }),
        c(widget.TEXT, {
          x: px(PAD + 20), y: px(y + 94), w: px(CW - 30), h: px(26),
          text: next.exercicios.length + ' exercícios · ' + series + ' séries', text_size: px(17), color: 0xe6ebff,
        }),
        c(widget.TEXT, { x: px(PAD + CW - 56), y: px(y + 40), w: px(40), h: px(40), text: '▶', text_size: px(28), color: COLOR.onAccent }),
      ]
      aoTocar(cartao, () => this.start(next.id))
      y += 148

      const outros = routines.filter((r) => r.id !== next.id)
      if (outros.length) {
        c(widget.TEXT, { x: px(PAD + 6), y: px(y), w: px(300), h: px(22), text: 'Outros treinos', text_size: px(15), color: COLOR.muted })
        y += 28
        outros.forEach((r) => {
          const linha = [
            c(widget.FILL_RECT, { x: px(PAD), y: px(y), w: px(CW), h: px(58), radius: px(18), color: COLOR.surface }),
            c(widget.TEXT, { x: px(PAD + 20), y: px(y + 14), w: px(CW - 70), h: px(30), text: r.nome, text_size: px(22), color: COLOR.text }),
            c(widget.TEXT, { x: px(PAD + CW - 40), y: px(y + 12), w: px(24), h: px(32), text: '›', text_size: px(26), color: COLOR.faint }),
          ]
          aoTocar(linha, () => this.start(r.id))
          y += 66
        })
      }

      // Último treino feito, com Apagar (dois toques, para não apagar sem querer).
      if (ultimo) {
        y += 6
        c(widget.STROKE_RECT, { x: px(PAD), y: px(y), w: px(CW), h: px(46), radius: px(14), line_width: 1, color: COLOR.border })
        c(widget.TEXT, {
          x: px(PAD + 16), y: px(y + 11), w: px(CW - 120), h: px(26),
          text: 'Último: ' + ultimo.nome + ', ' + quando(ultimo.fim), text_size: px(16), color: COLOR.muted,
        })
        const apagar = c(widget.TEXT, {
          x: px(PAD + CW - 100), y: px(y + 11), w: px(88), h: px(26), text: 'Apagar', text_size: px(16), color: COLOR.bad, align_h: align.RIGHT,
        })
        aoTocar(apagar, () => this.apagarUltimo(apagar))
        y += 58
      }

      y += 10
      c(widget.TEXT, {
        x: px(PAD), y: px(y), w: px(CW), h: px(24),
        text: 'Edite os treinos no app do celular', text_size: px(14), color: COLOR.faint, align_h: align.CENTER_H,
      })
      // Respiro no fim da rolagem (canto arredondado da tela).
      c(widget.FILL_RECT, { x: 0, y: px(y + 30), w: px(10), h: px(40), color: COLOR.bg })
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
      this.clear()
    },
  }),
)
