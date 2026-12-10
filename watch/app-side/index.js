import { BaseSideService } from '@zeppos/zml/base-side'
import { API_BASE } from './config'

// O Side Service roda dentro do app Zepp no celular. Ele é a ponte entre o
// relógio (Bluetooth) e as Cloud Functions (internet).
//   relógio --request--> Side Service --fetch--> Cloud Functions

const TOKEN = 'deviceToken'
const STATUS = 'pairStatus'

function parse(body) {
  if (!body) return {}
  if (typeof body === 'string') {
    try {
      return JSON.parse(body)
    } catch (e) {
      return {}
    }
  }
  return body
}

AppSideService(
  BaseSideService({
    onInit() {},
    onRun() {},

    token() {
      return this.settings.getItem(TOKEN)
    },

    async api(method, path, body) {
      const res = await this.fetch({
        method,
        url: API_BASE + '/' + path,
        headers: {
          'Content-Type': 'application/json',
          ...(this.token() ? { Authorization: 'Bearer ' + this.token() } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      })
      return { status: res.status, data: parse(res.body) }
    },

    // Mensagens que chegam do relógio.
    onRequest(req, res) {
      if (req.method === 'routines.get') {
        if (!this.token()) return res(null, { paired: false })
        this.api('GET', 'watchRoutines')
          .then((r) => res(null, r.status === 200 ? { routines: r.data.routines } : { paired: r.status !== 401 }))
          .catch((e) => res(String(e)))
        return
      }
      if (req.method === 'session.save') {
        if (!this.token()) return res(null, { ok: false, paired: false })
        this.api('POST', 'watchSession', { session: req.params.session })
          .then((r) => res(null, { ok: r.status === 200, paired: r.status !== 401 }))
          .catch((e) => res(String(e)))
        return
      }
      if (req.method === 'session.delete') {
        // Treino apagado no relógio que já tinha ido para a conta.
        if (!this.token()) return res(null, { ok: false, paired: false })
        this.api('POST', 'watchSession', { apagar: req.params.localId })
          .then((r) => res(null, { ok: r.status === 200, paired: r.status !== 401 }))
          .catch((e) => res(String(e)))
        return
      }
      res('método desconhecido: ' + req.method)
    },

    // O usuário digitou o código de pareamento nas configurações do app Zepp.
    onSettingsChange({ key, newValue }) {
      if (key !== 'pairCode' || !newValue) return
      const codigo = String(newValue).replace(/\D/g, '')
      if (codigo.length !== 6) return
      this.settings.setItem(STATUS, 'Pareando…')
      this.api('POST', 'pairDevice', { codigo })
        .then((r) => {
          if (r.status === 200 && r.data.token) {
            this.settings.setItem(TOKEN, r.data.token)
            this.settings.setItem(STATUS, 'Pareado. Abra o Sinew no relógio.')
          } else {
            this.settings.setItem(STATUS, (r.data && r.data.erro) || 'Código inválido.')
          }
        })
        .catch(() => this.settings.setItem(STATUS, 'Sem internet no celular.'))
    },

    onDestroy() {},
  }),
)
