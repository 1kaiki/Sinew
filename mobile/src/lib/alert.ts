import { Alert as RNAlert, Platform, type AlertButton } from 'react-native';

// Alert.alert do React Native não faz nada no navegador (react-native-web), e
// os botões de confirmar ficariam mortos na versão web. Este Alert tem a mesma
// assinatura: no celular chama o nativo; na web usa confirm/alert do navegador.

function alertWeb(titulo: string, mensagem?: string, botoes?: AlertButton[]) {
  const texto = mensagem ? `${titulo}\n\n${mensagem}` : titulo;
  const acoes = (botoes ?? []).filter((b) => b.style !== 'cancel');
  const cancelar = (botoes ?? []).find((b) => b.style === 'cancel');
  if (acoes.length === 0) {
    window.alert(texto);
    cancelar?.onPress?.();
    return;
  }
  // O navegador só tem OK/Cancelar: OK = a ação principal (a última da lista).
  if (window.confirm(texto)) acoes[acoes.length - 1].onPress?.();
  else cancelar?.onPress?.();
}

export const Alert = {
  alert(titulo: string, mensagem?: string, botoes?: AlertButton[]) {
    if (Platform.OS === 'web') alertWeb(titulo, mensagem, botoes);
    else RNAlert.alert(titulo, mensagem, botoes);
  },
};
