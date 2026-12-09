import { router } from 'expo-router';
import { View } from 'react-native';

import { Button, T } from '@/components/ui';
import { c, space } from '@/theme/tokens';

// Endereço que não existe no app (ex.: /admin, link velho, id digitado à mão).
// Não há área de administração: tudo fica protegido pelas regras do Firestore.
export default function NaoEncontrado() {
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, justifyContent: 'center', padding: space.xl, gap: space.md }}>
      <T variant="title">Essa página não existe</T>
      <T muted>Confira o endereço ou volte para o início.</T>
      <Button title="Ir para o início" onPress={() => router.replace('/')} />
    </View>
  );
}
