import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { T } from '@/components/ui';
import { fraseMontagem, montagem, type Montagem } from '@/lib/anilhas';
import { space } from '@/theme/tokens';

// Desenho de como montar a carga, no palco escuro do treino. Anilhas em tom
// de aço (a maior mais clara), sem cores de brinquedo: o número e a frase
// embaixo dizem o que pôr.

const ACO = { barra: '#5B6680', luva: '#7A859C', grande: '#C3CAD8', media: '#A4ADBF', pequena: '#858FA3', vazio: '#26304A' };

/** Altura e largura de cada anilha no desenho, pelo peso. */
function forma(kg: number) {
  if (kg >= 20) return { h: 92, w: 14, cor: ACO.grande };
  if (kg >= 15) return { h: 82, w: 12, cor: ACO.grande };
  if (kg >= 10) return { h: 70, w: 11, cor: ACO.media };
  if (kg >= 5) return { h: 54, w: 9, cor: ACO.media };
  return { h: 42, w: 7, cor: ACO.pequena };
}

function Barra({ lado }: { lado: number[] }) {
  const W = 300;
  const H = 100;
  const meio = H / 2;
  // Luvas a partir de x=95 (esquerda) e x=205 (direita); anilhas vão para fora.
  const larguras = lado.map((kg) => forma(kg).w + 2);
  const total = larguras.reduce((a, w) => a + w, 0);
  const escala = total > 88 ? 88 / total : 1;
  let xe = 92;
  let xd = 208;
  return (
    <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <Rect x={0} y={meio - 3} width={W} height={6} rx={3} fill={ACO.barra} />
      <Rect x={92} y={meio - 9} width={8} height={18} rx={2} fill={ACO.luva} />
      <Rect x={200} y={meio - 9} width={8} height={18} rx={2} fill={ACO.luva} />
      {lado.map((kg, k) => {
        const f = forma(kg);
        const w = f.w * escala;
        xe -= w + 2 * escala;
        const esq = <Rect key={`e${k}`} x={xe} y={meio - f.h / 2} width={w} height={f.h} rx={3} fill={f.cor} />;
        const dir = <Rect key={`d${k}`} x={xd} y={meio - f.h / 2} width={w} height={f.h} rx={3} fill={f.cor} />;
        xd += w + 2 * escala;
        return [esq, dir];
      })}
    </Svg>
  );
}

function Halter() {
  return (
    <Svg width={220} height={80} viewBox="0 0 220 80">
      <Rect x={22} y={10} width={30} height={60} rx={6} fill={ACO.grande} />
      <Rect x={52} y={33} width={116} height={14} rx={7} fill={ACO.barra} />
      <Rect x={168} y={10} width={30} height={60} rx={6} fill={ACO.grande} />
      <Rect x={90} y={30} width={40} height={20} rx={5} fill={ACO.luva} />
    </Svg>
  );
}

function Pilha() {
  // Pilha de placas com o pino: ilustrativo (cada máquina tem a sua escala).
  return (
    <Svg width={160} height={96} viewBox="0 0 160 96">
      {Array.from({ length: 10 }, (_, k) => (
        <Rect key={k} x={20} y={4 + k * 9} width={88} height={6} rx={2} fill={k < 6 ? ACO.media : ACO.vazio} />
      ))}
      <Rect x={112} y={53} width={22} height={4} rx={2} fill={ACO.grande} />
      <Circle cx={138} cy={55} r={5} fill={ACO.grande} />
    </Svg>
  );
}

function Corpo({ comCarga }: { comCarga: boolean }) {
  return (
    <Svg width={200} height={96} viewBox="0 0 200 96">
      <Rect x={20} y={6} width={160} height={6} rx={3} fill={ACO.barra} />
      <Path d="M88 44 L70 12 M112 44 L130 12" stroke={ACO.luva} strokeWidth={8} strokeLinecap="round" />
      <Circle cx={100} cy={30} r={9} fill={ACO.luva} />
      <Rect x={86} y={41} width={28} height={30} rx={9} fill={ACO.luva} />
      {comCarga ? <Rect x={82} y={74} width={36} height={16} rx={6} fill={ACO.media} /> : null}
    </Svg>
  );
}

function Desenho({ m }: { m: Montagem }) {
  switch (m.tipo) {
    case 'barra':
      return <Barra lado={m.lado} />;
    case 'halter':
      return <Halter />;
    case 'maquina':
      return <Pilha />;
    case 'corpo':
      return <Corpo comCarga={m.extraKg > 0} />;
    default:
      return null;
  }
}

/** O desenho e a frase ("Cada lado: 1 de 20 e 1 de 10"). Nada para equipamento sem desenho. */
export function CargaVisual({ exerciseId, cargaKg, porLado }: { exerciseId: string; cargaKg: number; porLado?: boolean }) {
  const m = montagem(exerciseId, cargaKg, porLado);
  const frase = fraseMontagem(m);
  if (m.tipo === 'simples') return null;
  return (
    <View style={{ alignItems: 'center', gap: space.xs }} accessible accessibilityLabel={frase}>
      <Desenho m={m} />
      {frase ? (
        <T tone="stage" center style={{ fontSize: 15, fontWeight: '600' }}>
          {frase}
        </T>
      ) : null}
    </View>
  );
}
