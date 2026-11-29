import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { BodyPair, Legend } from '@/components/BodyMap';
import { BackHeader, Button, Card, Input, Row, Screen, Segmented, Stage, Stepper, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { plannedWeeklySets, REGIONS, statusByVolume, statusParts, type RegionSummary } from '@/lib/body';
import { saveProfile, saveRoutines, useRoutines } from '@/lib/db';
import { formatDuration } from '@/lib/format';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import { buildFromTemplate, emptyRoutines, TEMPLATES, type SeriesConfig } from '@/lib/templates';
import { body, c, radius, space } from '@/theme/tokens';

// Montar meu treino: o usuário escolhe a divisão e define as próprias séries
// (aquecimento, válidas, repetições, descanso). Antes de criar, o app mostra
// no corpo quantas séries válidas por semana cada músculo vai receber, com a
// faixa de 10 a 20 (schoenfeld2017-volume, pelland2026-volume). Depois tudo
// pode ser editado no editor de cada treino.

const fmt = (n: number) => n.toFixed(n % 1 ? 1 : 0).replace('.', ',');

export default function Montar() {
  const { user, profile } = useAuth();
  const { items: atuais } = useRoutines(user?.uid);
  const [passo, setPasso] = useState(0);
  const [modelo, setModelo] = useState<string>('upper-lower');
  const [dias, setDias] = useState(String(profile?.diasPorSemana ?? 4));
  const [nomesZero, setNomesZero] = useState('A, B, C');
  const [cfg, setCfg] = useState<SeriesConfig>({
    seriesPrep: profile?.seriesPrepPadrao ?? 1,
    seriesValidas: profile?.seriesValidasPadrao ?? 3,
    repsAlvo: profile?.repsPadrao ?? 10,
    descansoPrepSeg: profile?.descansoPrepSeg ?? 60,
    descansoValidaSeg: profile?.descansoValidaSeg ?? 120,
  });
  const [substituir, setSubstituir] = useState(true);
  const [salvando, setSalvando] = useState(false);

  // Sugere os dias que combinam com o modelo escolhido.
  const tpl = TEMPLATES.find((t) => t.id === modelo);
  useEffect(() => {
    if (tpl && !tpl.dias.includes(Number(dias))) setDias(String(tpl.dias[tpl.dias.length - 1]));
    // só quando troca o modelo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo]);

  const nomes = nomesZero.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 7);
  const existentes = substituir ? [] : atuais.map((r) => r.id);
  const ordem = substituir ? 0 : atuais.length;
  const treinos = useMemo(
    () => (tpl ? buildFromTemplate(tpl, cfg, { existentes, ordemInicial: ordem }) : emptyRoutines(nomes, existentes, ordem)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tpl, cfg, nomesZero, substituir, atuais.length],
  );

  // Volume semanal planejado de cada músculo, com os treinos novos.
  const plano: RegionSummary[] = useMemo(() => {
    const todos = substituir ? treinos : [...atuais, ...treinos];
    return REGIONS.map((region) => {
      const s = plannedWeeklySets(todos, Number(dias), region);
      return { region, seriesPorSemana: s, tendenciaCarga: 0, status: statusByVolume(s) };
    });
  }, [treinos, atuais, substituir, dias]);
  const abaixo = plano.filter((p) => p.seriesPorSemana > 0 && p.seriesPorSemana < WEEKLY_SETS_REF.min);
  const acima = plano.filter((p) => p.seriesPorSemana > WEEKLY_SETS_REF.max);
  const fora = plano.filter((p) => p.seriesPorSemana === 0);
  const vezes = treinos.length ? Number(dias) / treinos.length : 0;

  async function criar() {
    if (!user) return;
    const criarDeVez = async () => {
      setSalvando(true);
      try {
        await saveRoutines(user.uid, treinos, substituir ? atuais.map((r) => r.id) : []);
        if (profile) {
          await saveProfile(user.uid, {
            ...profile,
            diasPorSemana: Number(dias),
            seriesPrepPadrao: cfg.seriesPrep,
            seriesValidasPadrao: cfg.seriesValidas,
            repsPadrao: cfg.repsAlvo,
            descansoPrepSeg: cfg.descansoPrepSeg,
            descansoValidaSeg: cfg.descansoValidaSeg,
          });
        }
        router.replace('/treinos');
      } catch (e) {
        setSalvando(false);
        Alert.alert('Não deu pra salvar', String((e as Error).message ?? e));
      }
    };
    if (substituir && atuais.length) {
      Alert.alert('Substituir seus treinos?', `Os ${atuais.length} treinos atuais saem da divisão. O histórico continua salvo.`, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Substituir', style: 'destructive', onPress: criarDeVez },
      ]);
    } else criarDeVez();
  }

  const set = (patch: Partial<SeriesConfig>) => setCfg({ ...cfg, ...patch });

  return (
    <Screen
      footer={
        passo === 0 ? (
          <Button title="Continuar" onPress={() => setPasso(1)} disabled={!tpl && nomes.length === 0} />
        ) : (
          <>
            <Button title={`Criar ${treinos.length} ${treinos.length === 1 ? 'treino' : 'treinos'}`} onPress={criar} loading={salvando} disabled={treinos.length === 0} />
            <Button variant="ghost" title="Voltar" onPress={() => setPasso(0)} />
          </>
        )
      }
    >
      <BackHeader title="Montar meu treino" />

      {passo === 0 ? (
        <>
          <View style={{ gap: space.xs }}>
            <T variant="title" style={{ fontSize: 32 }}>Escolha a divisão</T>
            <T muted style={{ fontSize: 16 }}>Só define quais exercícios entram em cada dia. As séries você escolhe no próximo passo.</T>
          </View>
          {TEMPLATES.map((t) => {
            const ativo = modelo === t.id;
            return (
              <Card key={t.id} highlight={ativo} onPress={() => setModelo(t.id)} style={ativo ? { backgroundColor: c.accentSoft } : undefined}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T variant="heading" style={{ fontSize: 19, flex: 1 }}>{t.nome}</T>
                  <T variant="small" muted>{`${t.dias.join(' ou ')} dias`}</T>
                </Row>
                <T muted>{t.resumo}</T>
                <T variant="small" accent={ativo} faint={!ativo}>{t.treinos.map((x) => x.nome).join(' · ')}</T>
              </Card>
            );
          })}
          <Card highlight={modelo === 'zero'} onPress={() => setModelo('zero')} style={modelo === 'zero' ? { backgroundColor: c.accentSoft } : undefined}>
            <T variant="heading" style={{ fontSize: 19 }}>Do zero</T>
            <T muted>Cria os dias vazios e você escolhe cada exercício.</T>
            {modelo === 'zero' ? <Input label="Nomes dos treinos, separados por vírgula" value={nomesZero} onChangeText={setNomesZero} /> : null}
          </Card>
        </>
      ) : (
        <>
          <View style={{ gap: space.xs }}>
            <T variant="title" style={{ fontSize: 32 }}>Suas séries</T>
            <T muted style={{ fontSize: 16 }}>Vale para todos os exercícios agora. Depois dá pra mudar exercício por exercício.</T>
          </View>

          <Segmented label="Treinos por semana" value={dias} onChange={setDias} options={['2', '3', '4', '5', '6'].map((d) => ({ value: d, label: d }))} />

          <Card style={{ gap: space.md }}>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: space.xs }}>
                <T variant="field" muted>Aquecimento</T>
                <Stepper value={String(cfg.seriesPrep)} onMinus={() => set({ seriesPrep: Math.max(0, cfg.seriesPrep - 1) })} onPlus={() => set({ seriesPrep: Math.min(5, cfg.seriesPrep + 1) })} />
              </View>
              <View style={{ flex: 1, gap: space.xs }}>
                <T variant="field" muted>Válidas</T>
                <Stepper value={String(cfg.seriesValidas)} onMinus={() => set({ seriesValidas: Math.max(1, cfg.seriesValidas - 1) })} onPlus={() => set({ seriesValidas: Math.min(8, cfg.seriesValidas + 1) })} />
              </View>
            </Row>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: space.xs }}>
                <T variant="field" muted>Repetições</T>
                <Stepper value={String(cfg.repsAlvo)} onMinus={() => set({ repsAlvo: Math.max(1, cfg.repsAlvo - 1) })} onPlus={() => set({ repsAlvo: Math.min(30, cfg.repsAlvo + 1) })} />
              </View>
              <View style={{ flex: 1, gap: space.xs }}>
                <T variant="field" muted>Descanso válida</T>
                <Stepper value={formatDuration(cfg.descansoValidaSeg)} onMinus={() => set({ descansoValidaSeg: Math.max(30, cfg.descansoValidaSeg - 15) })} onPlus={() => set({ descansoValidaSeg: cfg.descansoValidaSeg + 15 })} />
              </View>
            </Row>
            <T variant="small" muted>Válida é a série feita perto da falha, a que conta para o volume. Aquecimento prepara e não conta.</T>
          </Card>

          <Stage style={{ gap: space.md }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T variant="label" tone="stageMuted" style={{ fontSize: 13 }}>Seu plano por semana</T>
              <T variant="small" tone="stageMuted">{vezes >= 1 ? `cada treino ${fmt(vezes)}x` : 'treinos em rodízio'}</T>
            </Row>
            <BodyPair sexo={profile?.sexo} scale={0.62} gap={space.lg} labels front={statusParts(plano, 'front', body.stage)} back={statusParts(plano, 'back', body.stage)} />
            <Legend />
            {abaixo.length ? (
              <T tone="stage" style={{ lineHeight: 22 }}>
                <T variant="heading" style={{ color: body.stage.abaixo }}>{`Abaixo de ${WEEKLY_SETS_REF.min}: `}</T>
                {abaixo.map((a) => `${a.region.nome} ${fmt(a.seriesPorSemana)}`).join(' · ')}
              </T>
            ) : null}
            {acima.length ? (
              <T tone="stage" style={{ lineHeight: 22 }}>
                <T variant="heading" style={{ color: '#8FA6FF' }}>{`Acima de ${WEEKLY_SETS_REF.max}: `}</T>
                {acima.map((a) => `${a.region.nome} ${fmt(a.seriesPorSemana)}`).join(' · ')}
              </T>
            ) : null}
            {fora.length && fora.length < REGIONS.length ? (
              <T variant="small" tone="stageMuted">{`Sem treino: ${fora.map((f) => f.region.nome).join(', ')}.`}</T>
            ) : null}
            <T variant="small" tone="stageMuted">
              {`Faixa de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max} séries válidas por músculo por semana, pelas meta-análises de volume. Músculo secundário conta meia série.`}
            </T>
          </Stage>

          {atuais.length ? (
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: substituir }}
              onPress={() => setSubstituir(!substituir)}
              style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', padding: space.lg, borderRadius: radius.card, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface }}
            >
              <Ionicons name={substituir ? 'checkbox' : 'square-outline'} size={26} color={substituir ? c.accent : c.textMuted} />
              <View style={{ flex: 1 }}>
                <T variant="heading">{`Substituir meus ${atuais.length} treinos`}</T>
                <T muted variant="small">{substituir ? 'A divisão nova toma o lugar da atual.' : 'Os treinos novos entram junto com os atuais.'}</T>
              </View>
            </Pressable>
          ) : null}

          {treinos.map((r) => (
            <Card key={r.id} style={{ gap: 4 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T variant="heading" style={{ fontSize: 18 }}>{r.nome}</T>
                <T muted variant="small">{`${r.exercicios.length} exercícios · ${r.exercicios.reduce((a, e) => a + e.seriesPrep + e.seriesValidas, 0)} séries`}</T>
              </Row>
              <T muted variant="small">{r.exercicios.length ? r.exercicios.map((e) => e.nome).join(' · ') : 'Vazio: adicione os exercícios no editor.'}</T>
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
