import { Linking, View } from 'react-native';

import { TIPO_LABEL } from '@/components/Fontes';
import { BackHeader, Card, Screen, T } from '@/components/ui';
import { EVIDENCE } from '@/data/evidence';
import { c, space } from '@/theme/tokens';

// Transparência: lista todas as fontes científicas que o app usa e
// exatamente como cada uma entra nos cálculos e nas respostas da IA.
export default function Evidencias() {
  return (
    <Screen>
      <BackHeader />
      <View style={{ gap: space.xs }}>
        <T variant="title">Como o Sinew decide</T>
        <T muted>
          Todo número do app e toda resposta do coach se apoiam nestas fontes. Estudos trazem médias de grupos: o seu
          resultado pode variar, por isso o app ajusta pelo que você registra.
        </T>
      </View>
      {EVIDENCE.map((e) => (
        <Card key={e.id} onPress={() => Linking.openURL(e.url)}>
          <T variant="label" accent>{`${TIPO_LABEL[e.tipo] ?? e.tipo} · ${e.ano}`}</T>
          <T variant="heading" style={{ fontSize: 15 }}>{e.titulo}</T>
          <T variant="small" muted>{`${e.autores} · ${e.fonte}`}</T>
          <T variant="small">{e.achado}</T>
          <T variant="small" style={{ color: c.accent }}>{`No app: ${e.usoNoApp}`}</T>
          {e.limitacoes ? <T variant="small" faint>{`Limitações: ${e.limitacoes}`}</T> : null}
        </Card>
      ))}
    </Screen>
  );
}
