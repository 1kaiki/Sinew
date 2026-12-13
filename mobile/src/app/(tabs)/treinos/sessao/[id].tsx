import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { BackHeader, Button, Card, Metric, Row, Screen, Stage, T } from '@/components/ui';
import { Alert } from '@/lib/alert';
import { useAuth } from '@/lib/auth';
import { routineParts } from '@/lib/body';
import { deleteSession, saveRoutine, useRoutines, useSessions } from '@/lib/db';
import { dataCurta, formatCarga, formatDuration, formatVolume } from '@/lib/format';
import { subirCarga } from '@/lib/routines';
import { relatorioSessao, sessionMinutes, sessionVolume, suggestLoadIncrease, type ComparacaoMeta, type RelatorioExercicio } from '@/lib/stats';
import { body, c, radius, space } from '@/theme/tokens';

// Relatório de um treino salvo (também o que abre ao terminar o treino):
// tempo de cada exercício, cada série contra a meta, comparação com a última
// vez e a sugestão de subir a carga (acsm2009-progressao). O coach recebe o
// mesmo relatório (functions/src/coach.ts, relatorioTexto).

const COR_STATUS: Record<ComparacaoMeta, string> = {
  acima: c.good,
  abaixo: '#FFB547',
  misto: c.textMuted,
  meta: c.textMuted,
  'sem-meta': c.textMuted,
};

const kgTxt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));

/** "+3 reps", "−2,5 kg", "na meta". */
function diferenca(difKg: number, difReps: number, status: ComparacaoMeta) {
  if (status === 'meta') return 'na meta';
  if (status === 'sem-meta') return '';
  const partes = [];
  if (difKg) partes.push(`${difKg > 0 ? '+' : '−'}${kgTxt(Math.abs(difKg))} kg`);
  if (difReps) partes.push(`${difReps > 0 ? '+' : '−'}${Math.abs(difReps)} ${Math.abs(difReps) === 1 ? 'rep' : 'reps'}`);
  return partes.join(', ');
}

const VS: Record<RelatorioExercicio['vsAntes'], { texto: string; cor: string; icone: 'trending-up' | 'remove' | 'trending-down' | 'sparkles-outline' }> = {
  melhorou: { texto: 'Melhorou', cor: c.good, icone: 'trending-up' },
  igual: { texto: 'Igual', cor: c.textMuted, icone: 'remove' },
  caiu: { texto: 'Caiu', cor: '#FFB547', icone: 'trending-down' },
  primeira: { texto: 'Primeira vez', cor: c.textMuted, icone: 'sparkles-outline' },
};

export default function SessionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useAuth();
  const { items, loading } = useSessions(user?.uid, 200);
  const { items: routines } = useRoutines(user?.uid);
  const [aplicados, setAplicados] = useState<string[]>([]);
  const s = items.find((x) => x.id === id);
  const relatorio = useMemo(() => (s ? relatorioSessao(s, items) : []), [s, items]);

  if (!s) return <Screen abas><BackHeader /><T muted>{loading ? 'Carregando…' : 'Treino não encontrado.'}</T></Screen>;

  const series = relatorio.flatMap((r) => r.series).filter((x) => x.tipo === 'valida');
  const acima = series.filter((x) => x.status === 'acima').length;
  const abaixo = series.filter((x) => x.status === 'abaixo').length;
  const melhoraram = relatorio.filter((r) => r.vsAntes === 'melhorou').length;
  const temMeta = series.some((x) => x.status !== 'sem-meta');
  const rotina = routines.find((r) => r.id === s.routineId);

  function aplicar(exerciseId: string) {
    if (!user || !rotina) return;
    const novo = { ...rotina, exercicios: rotina.exercicios.map((e) => (e.exerciseId === exerciseId ? subirCarga(e) : e)) };
    saveRoutine(user.uid, novo)
      .then(() => setAplicados((a) => [...a, exerciseId]))
      .catch((e) => Alert.alert('Não deu pra salvar', String((e as Error).message ?? e)));
  }

  return (
    <Screen abas>
      <BackHeader
        right={
          <Ionicons
            name="trash-outline"
            size={24}
            color={c.bad}
            accessibilityLabel="Apagar treino do histórico"
            onPress={() =>
              Alert.alert('Apagar este treino?', 'Some do histórico e das contas do corpo. Não dá pra desfazer.', [
                { text: 'Cancelar', style: 'cancel' },
                {
                  text: 'Apagar',
                  style: 'destructive',
                  onPress: () => {
                    if (user) deleteSession(user.uid, s.id).catch(() => {});
                    router.back();
                  },
                },
              ])
            }
          />
        }
      />
      <Stage style={{ gap: space.md }}>
        <Row>
          <View style={{ flex: 1, gap: 2 }}>
            <T tone="stageMuted">{`${dataCurta(s.inicio)}, ${s.origem === 'relogio' ? 'pelo relógio' : 'pelo celular'}`}</T>
            <T variant="display" tone="stage" style={{ fontSize: 34 }} numberOfLines={1}>{s.routineNome}</T>
          </View>
          <BodyPair sexo={profile?.sexo} scale={0.22} gap={0} front={routineParts(s.sets, 'front', body.stage)} back={routineParts(s.sets, 'back', body.stage)} />
        </Row>
        <Row style={{ gap: space.lg, flexWrap: 'wrap' }}>
          <Metric stage size="heading" value={`${sessionMinutes(s)} min`} label="total" />
          <Metric stage size="heading" value={String(s.sets.length)} label="séries" />
          <Metric stage size="heading" value={formatVolume(sessionVolume(s))} label="levantado" />
          {s.fcMedia ? <Metric stage size="heading" value={String(s.fcMedia)} label="bpm médio" /> : null}
        </Row>
        {temMeta || melhoraram ? (
          <Row style={{ gap: space.sm, flexWrap: 'wrap' }}>
            {temMeta ? <Resumo n={acima} texto={acima === 1 ? 'série acima da meta' : 'séries acima da meta'} cor="#5FD39A" /> : null}
            {temMeta ? <Resumo n={abaixo} texto={abaixo === 1 ? 'abaixo da meta' : 'abaixo da meta'} cor="#F5C26B" /> : null}
            <Resumo n={melhoraram} texto={melhoraram === 1 ? 'exercício melhorou' : 'exercícios melhoraram'} cor="#8FA6FF" />
          </Row>
        ) : null}
      </Stage>

      {relatorio.map((r) => {
        const v = VS[r.vsAntes];
        const rex = rotina?.exercicios.find((e) => e.exerciseId === r.exerciseId);
        const sugestao = rex ? suggestLoadIncrease(rex, [s]) : null;
        const ja = aplicados.includes(r.exerciseId);
        return (
          <Card key={r.exerciseId} style={{ gap: space.sm }}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="heading" style={{ fontSize: 18 }}>{r.nome}</T>
                <T variant="small" muted>{`${formatDuration(r.segundos)} no exercício${r.melhorAntes ? `, última vez ${formatCarga(r.melhorAntes.cargaKg, r.melhorAntes.porLado)} × ${r.melhorAntes.reps}` : ''}`}</T>
              </View>
              <Row style={{ gap: 4 }}>
                <Ionicons name={v.icone} size={16} color={v.cor} />
                <T variant="small" style={{ color: v.cor, fontWeight: '700' }}>{v.texto}</T>
              </Row>
            </Row>
            {r.series.map((x, k) => (
              <Row key={k} style={{ gap: space.sm, minHeight: 30 }}>
                <T variant="small" muted style={{ width: 92 }}>{x.tipo === 'prep' ? 'Aquecimento' : 'Válida'}</T>
                <View style={{ flex: 1 }}>
                  <T variant="heading" style={{ fontSize: 15 }}>{`${formatCarga(x.cargaKg, x.porLado)} × ${x.reps}`}</T>
                  {x.metaKg !== undefined ? <T variant="small" muted>{`meta ${formatCarga(x.metaKg, x.porLado)} × ${x.metaReps}`}</T> : null}
                </View>
                <T variant="small" style={{ color: COR_STATUS[x.status], fontWeight: '700', textAlign: 'right' }}>{diferenca(x.difKg, x.difReps, x.status)}</T>
              </Row>
            ))}
            {sugestao && rotina ? (
              <View style={{ backgroundColor: c.accentSoft, borderRadius: radius.md, padding: space.md, gap: space.sm }}>
                <T style={{ fontSize: 15 }}>
                  <T variant="heading" style={{ fontSize: 15 }}>{'Passou a meta em 2 reps ou mais. '}</T>
                  {`Suba a carga das válidas em ${kgTxt(sugestao.para - sugestao.de)} kg na próxima.`}
                </T>
                {ja ? (
                  <T variant="small" style={{ color: c.good, fontWeight: '700' }}>{`Meta atualizada no ${rotina.nome}.`}</T>
                ) : (
                  <Button small title={`Atualizar a meta no ${rotina.nome}`} onPress={() => aplicar(r.exerciseId)} />
                )}
              </View>
            ) : null}
          </Card>
        );
      })}

      <Button
        variant="secondary"
        title="Perguntar ao coach sobre este treino"
        onPress={() => router.push({ pathname: '/coach', params: { pergunta: `Como foi meu treino ${s.routineNome} de ${dataCurta(s.inicio)}? O que eu ajusto?` } })}
      />
    </Screen>
  );
}

function Resumo({ n, texto, cor }: { n: number; texto: string; cor: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, backgroundColor: c.stage2, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 6 }}>
      <T variant="heading" style={{ color: cor }}>{String(n)}</T>
      <T variant="small" tone="stageMuted">{texto}</T>
    </View>
  );
}
