import { BasePage } from '@zeppos/zml/base-page'
import { createWidget, deleteWidget, widget, align, prop } from '@zos/ui'
import { push } from '@zos/router'
import { px } from '@zos/utils'

import { COLOR, PAD, SCREEN } from '../../utils/theme'
import { store, nextRoutineId } from '../../utils/store'

// Tela inicial: escolher o treino do dia. O próximo da sequência aparece em
// destaque. Ao abrir, busca os treinos atualizados da conta e envia sessões
// que ficaram pendentes.

Page(
  BasePage({
    state: { widgets: [], status: null },

    onInit() {
      this.syncFromPhone()
    },

    build() {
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

      this.add(widget.FILL_RECT, { x: 0, y: 0, w: px(SCREEN.w), h: px(SCREEN.h), color: COLOR.bg })

      this.add(widget.TEXT, {
        x: px(PAD), y: px(18), w: px(200), h: px(30),
        text: 'SINEW', text_size: px(20), color: COLOR.accent,
      })
      this.state.status = this.add(widget.TEXT, {
        x: px(190), y: px(20), w: px(180), h: px(28),
        text: '', text_size: px(16), color: COLOR.faint, align_h: align.RIGHT,
      })

      const list = this.add(widget.VIEW_CONTAINER, {
        x: 0, y: px(56), w: px(SCREEN.w), h: px(SCREEN.h - 56), scroll_enable: 1,
      })
      let y = 0

      // Treino interrompido: oferece continuar de onde parou.
      if (current && current.routineId) {
        list.createWidget(widget.BUTTON, {
          x: px(PAD), y: px(y), w: px(SCREEN.w - 2 * PAD), h: px(64), radius: px(16),
          normal_color: COLOR.surfaceAlt, press_color: COLOR.surface,
          text: 'Continuar ' + current.routineNome, text_size: px(22), color: COLOR.accent,
          click_func: () => push({ url: 'page/workout/index.page', params: JSON.stringify({ resume: true }) }),
        })
        y += 80
      }

      // Destaque: treino de hoje.
      list.createWidget(widget.TEXT, {
        x: px(PAD), y: px(y), w: px(300), h: px(26),
        text: 'TREINO DE HOJE', text_size: px(16), color: COLOR.muted,
      })
      y += 30
      const series = next.exercicios.reduce((a, e) => a + e.seriesPrep + e.seriesValidas, 0)
      list.createWidget(widget.BUTTON, {
        x: px(PAD), y: px(y), w: px(SCREEN.w - 2 * PAD), h: px(120), radius: px(24),
        normal_color: COLOR.accentFill, press_color: COLOR.accentPress,
        text: '', click_func: () => this.start(next.id),
      })
      list.createWidget(widget.TEXT, {
        x: px(PAD + 20), y: px(y + 14), w: px(300), h: px(52),
        text: next.nome, text_size: px(44), color: COLOR.onAccent,
      })
      list.createWidget(widget.TEXT, {
        x: px(PAD + 20), y: px(y + 70), w: px(310), h: px(32),
        text: next.exercicios.length + ' exercícios · ' + series + ' séries', text_size: px(20), color: COLOR.onAccent,
      })
      y += 140

      list.createWidget(widget.TEXT, {
        x: px(PAD), y: px(y), w: px(300), h: px(26),
        text: 'OUTROS', text_size: px(16), color: COLOR.muted,
      })
      y += 32
      routines
        .filter((r) => r.id !== next.id)
        .forEach((r) => {
          list.createWidget(widget.BUTTON, {
            x: px(PAD), y: px(y), w: px(SCREEN.w - 2 * PAD), h: px(72), radius: px(16),
            normal_color: COLOR.surface, press_color: COLOR.surfaceAlt,
            text: r.nome, text_size: px(26), color: COLOR.text,
            click_func: () => this.start(r.id),
          })
          y += 84
        })
      y += 40
      list.createWidget(widget.TEXT, {
        x: px(PAD), y: px(y), w: px(SCREEN.w - 2 * PAD), h: px(30),
        text: 'Edite os treinos no app do celular', text_size: px(16), color: COLOR.faint, align_h: align.CENTER_H,
      })
      list.createWidget(widget.FILL_RECT, { x: 0, y: px(y + 40), w: px(10), h: px(30), color: COLOR.bg })
    },

    start(routineId) {
      push({ url: 'page/workout/index.page', params: JSON.stringify({ routineId }) })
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
            this.setStatus('sincronizado')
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
