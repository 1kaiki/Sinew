import { event, setStatusBarVisible } from '@zos/ui'

// Ajudas de tela compartilhadas pelas páginas do relógio.

/**
 * Esconde a barra do sistema ("Sinew 00:40"): ela fica por cima do topo do
 * app e cobria o cabeçalho (logo, tempo na academia, ✕ de encerrar).
 */
export function esconderBarraDoSistema() {
  try {
    if (typeof setStatusBarVisible === 'function') setStatusBarVisible(false)
  } catch (e) {}
}

/** Toque em qualquer widget (texto, retângulo, imagem) chama fn. */
export function aoTocar(widgets, fn) {
  ;(Array.isArray(widgets) ? widgets : [widgets]).forEach((w) => {
    try {
      w.addEventListener(event.CLICK_UP, () => fn())
    } catch (e) {}
  })
}
