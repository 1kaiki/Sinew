import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, View } from 'react-native';

import { BodyPair } from '@/components/BodyMap';
import { LineChart } from '@/components/LineChart';
import { Button, Card, Divider, Metric, Row, Screen, Stage, T, voltar } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  findRegion,
  noRegiao,
  origemDasSeries,
  pronome,
  projectE1rm,
  regionParts,
  regionProgress,
  regionWeight,
  routinesWorking,
  statusColor,
  STATUS_LABEL,
  summarizeRegions,
} from '@/lib/body';
import { useRoutines, useSessions } from '@/lib/db';
import { formatCarga, formatKg } from '@/lib/format';
import { cargaTotal, WEEKLY_SETS_REF } from '@/lib/stats';
import type { SessionSet } from '@/lib/types';
import { body, c, radius, space } from '@/theme/tokens';

// Músculo em foco (docs/telas/07-Foco.png). Linha cheia: os treinos do
// usuário. Pontilhada: continuação pelo ritmo dele (projectE1rm, regra do
// app), só aparece quando há dados suficientes e a carga está subindo.

export default function Foco() {
  const { regiao } = useLocalSearchParams<{ regiao: string }>();
  const { user, profile } = useAuth();
  const { items: sessions } = useSessions(user?.uid, 200);
  const { items: routines } = useRoutines(user?.uid);
  const region = findRegion(regiao ?? '');

  const resumo = useMemo(() => (region ? summarizeRegions(sessions).find((r) => r.region.id === region.id) : undefined), [sessions, region]);
  const progresso = useMemo(() => (region ? regionProgress(sessions, region) : []), [sessions, region]);

  if (!region || !resumo) {
    return (
      <Screen abas>
        <T muted>Músculo não encontrado.</T>
      </Screen>
    );
  }

  const cor = statusColor(resumo.status, body.stage);
  const trabalham = routinesWorking(routines, region);
  const principal = progresso[0];
  const proj = principal ? projectE1rm(principal.pontos) : null;
  const nome = region.nome.toLowerCase();
  const para = `para ${region.artigo} ${nome}`;

  // Exercícios dos treinos atuais que trabalham este músculo: primeiro os
  // diretos, depois os de apoio (contam meia série, pelland2026-volume).
  const porId = new Map<string, { nome: string; treinos: string[]; apoio: boolean }>();
  for (const r of trabalham) {
    for (const e of r.exercicios) {
      const w = regionWeight(e, region);
      if (w === 0) continue;
      const cur = porId.get(e.exerciseId) ?? { nome: e.nome, treinos: [], apoio: w < 1 };
      if (!cur.treinos.includes(r.nome)) cur.treinos.push(r.nome);
      porId.set(e.exerciseId, cur);
    }
  }
  const exercicios = [...porId.entries()].sort((a, b) => Number(a[1].apoio) - Number(b[1].apoio));
  const ultimaSerie = (exerciseId: string) => {
    for (const s of sessions) {
      const validas = s.sets.filter((x) => x.exerciseId === exerciseId && x.tipo === 'valida');
      if (validas.length) return validas.reduce((a: SessionSet, x) => (cargaTotal(x) > cargaTotal(a) ? x : a));
    }
    return undefined;
  };

  return (
    <Screen abas>
      <Stage style={{ padding: space.xl, marginTop: space.sm }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => voltar('/corpo')}
            style={{ width: 44, height: 44, marginLeft: -10, marginVertical: -6, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name="chevron-back" size={30} color={c.stageText} />
          </Pressable>
          <View style={{ backgroundColor: resumo.status === 'sem-dados' ? '#26304A' : `${cor}29`, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 5 }}>
            <T variant="small" style={{ color: resumo.status === 'sem-dados' ? c.stageMuted : cor, fontWeight: '700' }}>{STATUS_LABEL[resumo.status]}</T>
          </View>
        </Row>
        <Row style={{ alignItems: 'center', gap: 0 }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <T tone="stageMuted">Músculo em foco</T>
            <T variant="display" tone="stage" numberOfLines={2} style={{ fontSize: region.nome.length > 8 ? 30 : 42 }}>{region.nome}</T>
            <T variant="big" style={{ color: resumo.status === 'sem-dados' ? c.stageText : cor }}>
              {`${resumo.seriesPorSemana.toFixed(resumo.seriesPorSemana % 1 ? 1 : 0).replace('.', ',')} séries`}
            </T>
            <T tone="stageMuted">{`por semana (ideal ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max})`}</T>
            {origemDasSeries(resumo) ? <T variant="small" tone="stageMuted">{origemDasSeries(resumo)}</T> : null}
            <Metric stage value={`${trabalham.length} de ${routines.length}`} label={`treinos trabalham ${pronome(region)}`} style={{ marginTop: space.sm }} />
          </View>
          <BodyPair
            sexo={profile?.sexo}
            scale={0.34}
            gap={0}
            front={regionParts(region, 'front', resumo.status === 'sem-dados' ? body.stage.foco : cor)}
            back={regionParts(region, 'back', resumo.status === 'sem-dados' ? body.stage.foco : cor)}
          />
        </Row>
      </Stage>

      <Card style={{ gap: space.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading" style={{ fontSize: 20 }}>{`Força ${noRegiao(region)}`}</T>
          <T muted>1RM estimado, kg</T>
        </Row>
        {principal && principal.pontos.length > 1 ? (
          <>
            <LineChart values={principal.pontos.map((p) => p.e1rm)} projecao={proj?.futuro} />
            <Divider />
            <T muted>
              {`${principal.nome}. Cheia: seus treinos.`}
              {proj ? ` Pontilhada: onde chega em 4 semanas no seu ritmo atual (+${proj.porSemana.toFixed(1).replace('.', ',')} kg/sem). É uma continuação da sua linha, não uma promessa.` : ''}
            </T>
          </>
        ) : (
          <T muted>Precisa de pelo menos dois treinos com séries válidas de até 10 repetições para desenhar a curva.</T>
        )}
      </Card>

      <Card style={{ gap: 0 }}>
        <T variant="heading" style={{ fontSize: 20, marginBottom: space.md }}>Exercícios que você faz</T>
        {exercicios.length === 0 ? <T muted>Nenhum exercício dos seus treinos trabalha este músculo.</T> : null}
        {exercicios.map(([id, e]) => {
          const u = ultimaSerie(id);
          return (
            <View key={id}>
              <Divider />
              <Row style={{ justifyContent: 'space-between', paddingVertical: space.md }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="heading">{e.nome}</T>
                  <T muted>{`${e.apoio ? 'Apoio, conta meia série. ' : ''}Em ${e.treinos.join(', ')}`}</T>
                </View>
                <T muted style={{ fontSize: 17 }}>{u ? `${formatCarga(u.cargaKg, u.porLado)} × ${u.reps}` : '—'}</T>
              </Row>
            </View>
          );
        })}
      </Card>

      <Button
        title={`Montar plano ${para}`}
        onPress={() => router.push({ pathname: '/coach', params: { pergunta: `Quero desenvolver mais ${region.artigo === 'o' ? 'meu' : region.artigo === 'a' ? 'minha' : region.artigo === 'os' ? 'meus' : 'minhas'} ${nome}` } })}
      />
    </Screen>
  );
}
