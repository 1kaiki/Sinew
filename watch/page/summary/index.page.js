import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, align, prop, text_style } from '@zos/ui'
import { back } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, PAD, SCREEN } from '../../utils/theme'
import { store } from '../../utils/store'
import { duration, volume } from '../../utils/format'

// Resumo do treino e envio da sessão para o celular.

Page(
  BasePage({
    state: {},

    onInit(params) {
      try {
        this.r = typeof params === 'string' ? JSON.parse(params) : params
      } catch (e) {
        this.r = null
      }
    },

    build() {
      const r = this.r || { nome: 'Treino', duracaoSeg: 0, ativoSeg: 0, series: 0, volume: 0, fcMedia: 0, recordes: [] }
      const w = (type, opts) => createWidget(type, opts)
      const W = SCREEN.w

      w(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })
      w(widget.TEXT, { x: px(PAD), y: px(18), w: px(300), h: px(26), text: 'TREINO CONCLUÍDO', text_size: px(16), color: COLOR.accent })
      w(widget.TEXT, { x: px(PAD), y: px(44), w: px(W - 2 * PAD), h: px(52), text: r.nome, text_size: px(40), color: COLOR.text })

      const stat = (x, y, value, label) => {
        w(widget.TEXT, { x: px(x), y: px(y), w: px(170), h: px(40), text: value, text_size: px(32), color: COLOR.text })
        w(widget.TEXT, { x: px(x), y: px(y + 40), w: px(170), h: px(24), text: label, text_size: px(16), color: COLOR.muted })
      }
      stat(PAD, 108, duration(r.duracaoSeg), 'tempo total')
      stat(200, 108, String(r.series), 'séries')
      stat(PAD, 184, volume(r.volume), 'levantados')
      stat(200, 184, r.fcMedia ? r.fcMedia + ' bpm' : '—', 'FC média')

      const recordes = r.recordes && r.recordes.length ? 'Recorde: ' + r.recordes.join(', ') : 'Em série: ' + duration(r.ativoSeg)
      w(widget.TEXT, {
        x: px(PAD), y: px(258), w: px(W - 2 * PAD), h: px(56), text: recordes, text_size: px(18),
        color: r.recordes && r.recordes.length ? COLOR.accent : COLOR.faint, text_style: text_style.WRAP,
      })
      this.status = w(widget.TEXT, {
        x: px(PAD), y: px(316), w: px(W - 2 * PAD), h: px(28), text: 'Enviando para o celular…', text_size: px(16), color: COLOR.faint, align_h: align.CENTER_H,
      })
      w(widget.BUTTON, {
        x: px(PAD), y: px(352), w: px(W - 2 * PAD), h: px(84), radius: px(42),
        normal_color: COLOR.accentFill, press_color: COLOR.accentPress, text: 'FECHAR', text_size: px(28), color: COLOR.onAccent,
        click_func: () => back(),
      })

      this.send()
    },

    send() {
      const r = this.r
      const session = r ? store.getQueue().find((s) => s.localId === r.localId) : null
      if (!session) {
        this.setStatus('')
        return
      }
      this.request({ method: 'session.save', params: { session } })
        .then((res) => {
          if (res && res.ok) {
            store.dequeue(session.localId)
            this.setStatus('Salvo na sua conta')
          } else {
            this.setStatus(res && res.paired === false ? 'Relógio não pareado: salvo aqui' : 'Vai enviar na próxima vez')
          }
        })
        .catch(() => this.setStatus('Sem conexão: envia na próxima vez'))
    },

    setStatus(t) {
      try {
        this.status.setProperty(prop.TEXT, t)
      } catch (e) {}
    },
  }),
)
