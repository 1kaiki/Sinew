import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, align, prop, text_style } from '@zos/ui'
import { back } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, PAD, SCREEN } from '../../utils/theme'
import { store } from '../../utils/store'
import { duration, volume } from '../../utils/format'
import { esconderBarraDoSistema } from '../../utils/ui'

// Resumo do treino e envio da sessão para o celular. "Descartar" apaga o
// treino (era um teste, por exemplo): sai do relógio e da conta.

const W = SCREEN.w

Page(
  BasePage({
    state: { descartarArmado: 0 },

    onInit(params) {
      esconderBarraDoSistema()
      try {
        this.r = typeof params === 'string' ? JSON.parse(params) : params
      } catch (e) {
        this.r = null
      }
    },

    build() {
      const r = this.r || { nome: 'Treino', duracaoSeg: 0, ativoSeg: 0, series: 0, volume: 0, fcMedia: 0, recordes: [] }
      const w = (type, opts) => createWidget(type, opts)

      w(widget.FILL_RECT, { x: 0, y: 0, w: px(W), h: px(SCREEN.h), color: COLOR.bg })
      w(widget.IMG, { x: px(30), y: px(24), src: 'logo.png' })
      w(widget.TEXT, { x: px(72), y: px(27), w: px(260), h: px(26), text: 'Treino concluído', text_size: px(17), color: COLOR.good })
      w(widget.TEXT, { x: px(30), y: px(62), w: px(W - 60), h: px(54), text: r.nome, text_size: px(42), color: COLOR.text })

      const stat = (x, y, value, label) => {
        w(widget.FILL_RECT, { x: px(x), y: px(y), w: px(170), h: px(82), radius: px(18), color: COLOR.surface })
        w(widget.TEXT, { x: px(x + 16), y: px(y + 8), w: px(150), h: px(42), text: value, text_size: px(32), color: COLOR.text })
        w(widget.TEXT, { x: px(x + 16), y: px(y + 50), w: px(150), h: px(22), text: label, text_size: px(14), color: COLOR.muted })
      }
      stat(PAD, 122, duration(r.duracaoSeg), 'na academia')
      stat(200, 122, String(r.series), 'séries')
      stat(PAD, 212, volume(r.volume), 'levantados')
      stat(200, 212, r.fcMedia ? r.fcMedia + ' bpm' : '—', 'FC média')

      const recorde = r.recordes && r.recordes.length
      this.status = w(widget.TEXT, {
        x: px(PAD), y: px(302), w: px(W - 2 * PAD), h: px(32),
        text: recorde ? 'Recorde: ' + r.recordes.join(', ') : 'Enviando para o celular…',
        text_size: px(recorde ? 16 : 14), color: recorde ? COLOR.accent : COLOR.faint, align_h: align.CENTER_H, text_style: text_style.ELLIPSIS,
      })
      this.descartar = w(widget.BUTTON, {
        x: px(PAD), y: px(342), w: px(116), h: px(78), radius: px(39),
        normal_color: COLOR.badFill, press_color: 0x3a1a1d, text: 'Descartar', text_size: px(18), color: COLOR.bad,
        click_func: () => this.descartarTreino(),
      })
      w(widget.BUTTON, {
        x: px(PAD + 126), y: px(342), w: px(W - 2 * PAD - 126), h: px(78), radius: px(39),
        normal_color: COLOR.accentFill, press_color: COLOR.accentPress, text: 'FECHAR', text_size: px(26), color: COLOR.onAccent,
        click_func: () => back(),
      })

      this.send()
    },

    /** Dois toques: o primeiro pergunta, o segundo apaga e volta ao início. */
    descartarTreino() {
      const agora = Date.now()
      if (agora - this.state.descartarArmado > 3000) {
        this.state.descartarArmado = agora
        try {
          this.descartar.setProperty(prop.TEXT, 'Apagar?')
        } catch (e) {}
        this.setStatus('Toque de novo para apagar este treino')
        return
      }
      // Treino sem nenhuma série não foi salvo: só volta.
      const localId = this.r && this.r.series ? store.apagarUltimo(this.r.localId) : null
      if (localId) this.request({ method: 'session.delete', params: { localId } }).catch(() => {})
      back()
    },

    send() {
      const r = this.r
      const session = r ? store.getQueue().find((s) => s.localId === r.localId) : null
      if (!session) {
        if (!(r && r.recordes && r.recordes.length)) this.setStatus('')
        return
      }
      const recorde = r.recordes && r.recordes.length
      this.request({ method: 'session.save', params: { session } })
        .then((res) => {
          if (res && res.ok) {
            store.dequeue(session.localId)
            if (!recorde) this.setStatus('Salvo na sua conta')
          } else if (!recorde) {
            this.setStatus(res && res.paired === false ? 'Relógio não pareado: salvo aqui' : 'Salvo no relógio, envia quando conectar')
          }
        })
        .catch(() => {
          if (!recorde) this.setStatus('Salvo no relógio, envia quando conectar')
        })
    },

    setStatus(t) {
      try {
        this.status.setProperty(prop.TEXT, t)
        this.status.setProperty(prop.MORE, { color: COLOR.faint, text_size: px(14) })
      } catch (e) {}
    },
  }),
)
