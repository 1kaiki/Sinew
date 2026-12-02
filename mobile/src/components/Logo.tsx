import Svg, { G, Path, Rect } from 'react-native-svg';

import marca from '../../assets/marca/logo.json';

// Logo do Sinew em vetor (sai nítida em qualquer tamanho e não depende de
// fonte instalada). As formas vêm de assets/marca/logo.json, o mesmo arquivo
// que gera os ícones (scripts/gerar-icones.js).

const AZUL = '#2F5BFF';

type Barra = { cx: number; cy: number; comp: number; esp: number; ang: number };

function BarraAzul({ b, cor }: { b: Barra; cor: string }) {
  return (
    <Rect
      x={b.cx - b.comp / 2}
      y={b.cy - b.esp / 2}
      width={b.comp}
      height={b.esp}
      rx={b.esp / 2}
      fill={cor}
      transform={`rotate(${b.ang} ${b.cx} ${b.cy})`}
    />
  );
}

/** Palavra "sinew". `clara` = letras brancas, para fundo escuro. */
export function Logo({ altura = 40, clara = false }: { altura?: number; clara?: boolean }) {
  const p = marca.palavra;
  const m = 6;
  const topo = p.barra.cy - p.barra.esp - m;
  const w = p.largura + 2 * m;
  const h = p.base - topo + m;
  return (
    <Svg width={(altura * w) / h} height={altura} viewBox={`${-m} ${topo} ${w} ${h}`} accessibilityRole="image" accessibilityLabel="Sinew">
      <Path d={p.d} fill={clara ? '#FFFFFF' : '#121418'} />
      <BarraAzul b={p.barra} cor={AZUL} />
    </Svg>
  );
}

/** Ícone: "s" branco com a barra, sobre o quadrado azul arredondado. */
export function LogoIcone({ tamanho = 48 }: { tamanho?: number }) {
  const s = marca.s;
  const o = marca.icone;
  const k = o.alt / (s.y2 - s.y1);
  const tx = o.sx - ((s.x2 - s.x1) * k) / 2 - s.x1 * k;
  const ty = o.sy - ((s.y2 - s.y1) * k) / 2 - s.y1 * k;
  return (
    <Svg width={tamanho} height={tamanho} viewBox="0 0 100 100" accessibilityRole="image" accessibilityLabel="Sinew">
      <Rect width={100} height={100} rx={22} fill={AZUL} />
      <G transform={`translate(${tx} ${ty}) scale(${k})`}>
        <Path d={s.d} fill="#FFFFFF" />
      </G>
      <BarraAzul b={{ cx: o.bx, cy: o.by, comp: o.bc, esp: o.be, ang: o.ang }} cor="#FFFFFF" />
    </Svg>
  );
}
