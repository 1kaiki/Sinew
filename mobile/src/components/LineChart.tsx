import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { c } from '@/theme/tokens';

// Gráfico de linha simples, sem eixos: a forma da curva é o que importa.
// `projecao` desenha uma continuação pontilhada a partir do último ponto.

export function LineChart({
  values,
  projecao,
  height = 120,
  dark,
  baseline,
}: {
  values: number[];
  projecao?: number | null;
  height?: number;
  dark?: boolean;
  /** Linha tracejada horizontal de referência (ex.: meta de peso). */
  baseline?: number;
}) {
  const [w, setW] = useState(0);
  const cor = dark ? '#6E8BFF' : c.accent;
  const all = [...values, ...(projecao != null ? [projecao] : []), ...(baseline != null ? [baseline] : [])];
  const min = Math.min(...all);
  const max = Math.max(...all);
  const pad = 8;
  const total = values.length + (projecao != null ? Math.max(2, Math.round(values.length / 2)) : 0);
  const x = (i: number) => pad + (i / Math.max(1, total - 1)) * (w - pad * 2);
  const y = (v: number) => height - pad - ((v - min) / (max - min || 1)) * (height - pad * 2);
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  const last = pts[pts.length - 1];

  return (
    <View style={{ height }} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w > 0 && values.length > 0 ? (
        <Svg width={w} height={height}>
          {baseline != null ? (
            <Line x1={pad} x2={w - pad} y1={y(baseline)} y2={y(baseline)} stroke={dark ? '#3A4566' : c.border} strokeWidth={1.5} strokeDasharray="4 6" />
          ) : null}
          {values.length > 1 ? (
            <Polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke={cor} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          ) : null}
          {projecao != null && last ? (
            <Line x1={last[0]} y1={last[1]} x2={x(total - 1)} y2={y(projecao)} stroke={cor} strokeWidth={3} strokeDasharray="6 8" strokeLinecap="round" />
          ) : null}
          {last ? <Circle cx={last[0]} cy={last[1]} r={6} fill={cor} /> : null}
        </Svg>
      ) : null}
    </View>
  );
}
