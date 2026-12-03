import { View } from 'react-native';

import { T } from '@/components/ui';
import { c, radius, space } from '@/theme/tokens';

// As fontes de cada número ficam no código (data/evidence.ts) e não aparecem
// na tela. Só este aviso aparece: resposta do coach sem base nos estudos.
export function SemEvidencia() {
  return (
    <View style={{ backgroundColor: c.accentSoft, borderRadius: radius.sm, padding: space.sm }}>
      <T variant="small">
        Essa resposta não tem fonte na base de evidências do app. Trate como orientação geral e confirme com um profissional.
      </T>
    </View>
  );
}
