import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, widget, align, prop, text_style } from '@zos/ui'
import { back } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, SCREEN } from '../../utils/theme'
import { store } from '../../utils/store'
import { duration, volume } from '../../utils/format'
import { esconderBarraDoSistema } from '../../utils/ui'

/**
 * Treino com menos de 2 minutos conta como provável teste: o resumo pergunta
 * antes de enviar (a Apple recomenda isso para sessões muito curtas).
 * REGRA DO APP.
 */
const TREINO_CURTO_SEG = 120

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
      const CX = W / 2

      // Tudo no meio (os cantos da tela são arredondados).
      w(widget.IMG, { x: px(CX - 16), y: px(20), src: 'logo.png' })
      w(widget.TEXT, { x: 0, y: px(56), w: px(W), h: px(24), text: 'Treino concluído', text_size: px(17), color: COLOR.good, align_h: align.CENTER_H })
      w(widget.TEXT, {
        x: px(40), y: px(80), w: px(W - 80), h: px(54), text: r.nome, text_size: px(r.nome.length > 8 ? 32 : 44), color: COLOR.text, align_h: align.CENTER_H, text_style: text_style.ELLIPSIS,
      })

      // Anel verde com o tempo na academia.
      const RAIO = 66
      const Y = 204
      w(widget.ARC, { x: px(CX - RAIO), y: px(Y - RAIO), w: px(2 * RAIO), h: px(2 * RAIO), line_width: px(8), start_angle: -90, end_angle: 270, color: COLOR.good })
      w(widget.TEXT, { x: 0, y: px(Y - 30), w: px(W), h: px(50), text: duration(r.duracaoSeg), text_size: px(40), color: COLOR.text, align_h: align.CENTER_H })
      w(widget.TEXT, { x: 0, y: px(Y + 18), w: px(W), h: px(22), text: 'na academia', text_size: px(14), color: COLOR.muted, align_h: align.CENTER_H })

      const partes = [r.series + (r.series === 1 ? ' série' : ' séries'), volume(r.volume)]
      if (r.fcMedia) partes.push(r.fcMedia + ' bpm')
      w(widget.TEXT, { x: px(30), y: px(280), w: px(W - 60), h: px(26), text: partes.join(' · '), text_size: px(18), color: COLOR.text, align_h: align.CENTER_H })
      // Sem frequência cardíaca: diz por quê, em vez de só deixar de mostrar.
      if (!r.fcMedia) {
        w(widget.TEXT, {
          x: px(40), y: px(304), w: px(W - 80), h: px(20), text: 'sem FC: o relógio não conseguiu medir', text_size: px(13), color: COLOR.faint, align_h: align.CENTER_H,
        })
      }

      // Treino muito curto (um teste, por exemplo): pergunta antes de mandar
      // para a conta. Se fechar, o início envia na próxima vez que abrir.
      this.curto = r.series > 0 && r.duracaoSeg < TREINO_CURTO_SEG
      const recorde = r.recordes && r.recordes.length
      this.status = w(widget.TEXT, {
        x: px(40), y: px(326), w: px(W - 80), h: px(22),
        text: this.curto ? 'Treino curto. Foi um teste? Descarte' : recorde ? 'Recorde: ' + r.recordes.join(', ') : 'Enviando para o celular…',
        text_size: px(14), color: this.curto ? COLOR.warn : recorde ? COLOR.accent : COLOR.faint, align_h: align.CENTER_H, text_style: text_style.ELLIPSIS,
      })
      this.descartar = w(widget.BUTTON, {
        x: px(34), y: px(354), w: px(122), h: px(66), radius: px(33),
        normal_color: COLOR.badFill, press_color: 0x3a1a1d, text: 'Descartar', text_size: px(17), color: COLOR.bad,
        click_func: () => this.descartarTreino(),
      })
      w(widget.BUTTON, {
        x: px(164), y: px(354), w: px(W - 198), h: px(66), radius: px(33),
        normal_color: COLOR.accentFill, press_color: COLOR.accentPress, text: 'FECHAR', text_size: px(22), color: COLOR.onAccent,
        click_func: () => back(),
      })

      if (!this.curto) this.send()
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
