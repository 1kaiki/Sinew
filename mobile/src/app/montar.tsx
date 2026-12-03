import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Alert } from '@/lib/alert';

import { BodyPair, Legend } from '@/components/BodyMap';
import { ExercisePicker } from '@/components/ExercisePicker';
import { BackHeader, Button, Card, Input, Row, Screen, Segmented, Stage, Stepper, T } from '@/components/ui';
import { findExercise, MUSCLE_LABEL } from '@/data/exercises';
import { useAuth } from '@/lib/auth';
import { plannedWeeklySets, REGIONS, statusByVolume, statusParts, type RegionSummary } from '@/lib/body';
import {
  deleteCustomExercise,
  deleteDivision,
  saveCustomExercise,
  saveDivision,
  saveProfile,
  saveRoutines,
  useCustomExercises,
  useDivisions,
  useRoutines,
} from '@/lib/db';
import { formatDuration, slug } from '@/lib/format';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import { buildFromTemplate, divisionTemplate, TEMPLATES, type SeriesConfig, type Template, type TemplateRoutine } from '@/lib/templates';
import { body, c, radius, space, type } from '@/theme/tokens';

// Montar meu treino. Três caminhos:
//  1. escolher uma divisão pronta;
//  2. usar uma divisão que o próprio usuário criou e salvou;
//  3. criar a sua: nomear os dias e escolher os exercícios de cada um.
// Depois o usuário define as próprias séries (aquecimento, válidas, reps,
// descanso) e vê no corpo quantas séries válidas por semana cada músculo vai
// receber, com a faixa de 10 a 20 (schoenfeld2017-volume, pelland2026-volume).

const fmt = (n: number) => n.toFixed(n % 1 ? 1 : 0).replace('.', ',');
const NOVA = 'minha-nova';
type Passo = 'escolher' | 'dias' | 'series';

const diasVazios = (): TemplateRoutine[] => [
  { nome: 'A', descricao: '', exercicios: [] },
  { nome: 'B', descricao: '', exercicios: [] },
];

export default function Montar() {
  const { user, profile } = useAuth();
  const { items: atuais } = useRoutines(user?.uid);
  const { items: minhas } = useDivisions(user?.uid);
  const { items: proprios } = useCustomExercises(user?.uid);
  const [passo, setPasso] = useState<Passo>('escolher');
  const [modelo, setModelo] = useState<string>('upper-lower');
  const [dias, setDias] = useState(String(profile?.diasPorSemana ?? 4));
  const [cfg, setCfg] = useState<SeriesConfig>({
    seriesPrep: profile?.seriesPrepPadrao ?? 1,
    seriesValidas: profile?.seriesValidasPadrao ?? 3,
    repsAlvo: profile?.repsPadrao ?? 10,
    descansoPrepSeg: profile?.descansoPrepSeg ?? 60,
    descansoValidaSeg: profile?.descansoValidaSeg ?? 120,
  });
  const [substituir, setSubstituir] = useState(true);
  const [salvando, setSalvando] = useState(false);

  // Divisão sendo criada ou editada pelo usuário.
  const [nomeDivisao, setNomeDivisao] = useState('Minha divisão');
  const [meusDias, setMeusDias] = useState<TemplateRoutine[]>(diasVazios);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [guardar, setGuardar] = useState(true);
  const [pickerDia, setPickerDia] = useState<number | null>(null);

  const salvas: Template[] = minhas.map(divisionTemplate);
  const tpl: Template | undefined =
    modelo === NOVA
      ? { id: NOVA, nome: nomeDivisao, resumo: '', dias: [], treinos: meusDias.filter((d) => d.nome.trim()) }
      : [...salvas, ...TEMPLATES].find((t) => t.id === modelo);

  // Sugere os dias por semana que combinam com o modelo pronto escolhido.
  useEffect(() => {
    const t = TEMPLATES.find((x) => x.id === modelo);
    if (t && !t.dias.includes(Number(dias))) setDias(String(t.dias[t.dias.length - 1]));
    if (modelo.startsWith('minha-') && modelo !== NOVA) {
      const d = minhas.find((x) => `minha-${x.id}` === modelo);
      if (d) setDias(String(Math.min(6, Math.max(2, d.treinos.length))));
    }
    // só quando troca o modelo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo]);

  const existentes = substituir ? [] : atuais.map((r) => r.id);
  const ordem = substituir ? 0 : atuais.length;
  const treinos = useMemo(
    () => (tpl ? buildFromTemplate(tpl, cfg, { existentes, ordemInicial: ordem, customizados: proprios }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modelo, meusDias, nomeDivisao, minhas, proprios, cfg, substituir, atuais.length],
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
  const diasValidos = meusDias.filter((d) => d.nome.trim());

  // ---------- divisão do usuário ----------

  function editarDivisao(t: Template, id: string | null) {
    setNomeDivisao(id || t.id === NOVA ? t.nome : `${t.nome} (minha)`);
    setMeusDias(t.treinos.map((x) => ({ ...x, exercicios: [...x.exercicios] })));
    setEditandoId(id);
    setGuardar(true);
    setModelo(NOVA);
    setPasso('dias');
  }

  const mudarDia = (i: number, patch: Partial<TemplateRoutine>) => setMeusDias(meusDias.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const moverEx = (i: number, k: number, dir: number) => {
    const ex = [...meusDias[i].exercicios];
    const j = k + dir;
    if (j < 0 || j >= ex.length) return;
    [ex[k], ex[j]] = [ex[j], ex[k]];
    mudarDia(i, { exercicios: ex });
  };
  const nomeEx = (id: string) => findExercise(id)?.nome ?? proprios.find((p) => p.id === id)?.nome ?? id;
  const grupoEx = (id: string) => findExercise(id)?.grupo ?? proprios.find((p) => p.id === id)?.grupo;

  // ---------- criar ----------

  async function criar() {
    if (!user) return;
    const criarDeVez = async () => {
      setSalvando(true);
      try {
        if (modelo === NOVA && guardar) {
          const id = editandoId ?? `${slug(nomeDivisao) || 'divisao'}-${Date.now().toString(36)}`;
          await saveDivision(user.uid, { id, nome: nomeDivisao.trim() || 'Minha divisão', treinos: diasValidos, criadoEm: Date.now() });
        }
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

  const footer =
    passo === 'escolher' ? (
      <Button title="Continuar" onPress={() => (modelo === NOVA ? setPasso('dias') : setPasso('series'))} />
    ) : passo === 'dias' ? (
      <>
        <Button
          title="Continuar para as séries"
          onPress={() => setPasso('series')}
          disabled={diasValidos.length === 0 || diasValidos.every((d) => d.exercicios.length === 0)}
        />
        <Button variant="ghost" title="Voltar" onPress={() => setPasso('escolher')} />
      </>
    ) : (
      <>
        <Button title={`Criar ${treinos.length} ${treinos.length === 1 ? 'treino' : 'treinos'}`} onPress={criar} loading={salvando} disabled={treinos.length === 0} />
        <Button variant="ghost" title="Voltar" onPress={() => setPasso(modelo === NOVA ? 'dias' : 'escolher')} />
      </>
    );

  const CardModelo = ({ t, minha }: { t: Template; minha?: string }) => {
    const ativo = modelo === t.id;
    return (
      <Card highlight={ativo} onPress={() => setModelo(t.id)} style={ativo ? { backgroundColor: c.accentSoft } : undefined}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T variant="heading" style={{ fontSize: 19, flex: 1 }}>{t.nome}</T>
          {t.dias.length ? <T variant="small" muted>{`${t.dias.join(' ou ')} dias`}</T> : null}
        </Row>
        <T muted>{t.resumo}</T>
        <T variant="small" accent={ativo} faint={!ativo}>{t.treinos.map((x) => x.nome).join(' · ')}</T>
        {ativo ? (
          <Row style={{ gap: space.lg, marginTop: 4 }}>
            <Pressable accessibilityRole="button" onPress={() => editarDivisao(t, minha ?? null)}>
              <T variant="heading" accent>{minha ? 'Editar dias' : 'Personalizar os dias'}</T>
            </Pressable>
            {minha ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  Alert.alert('Apagar divisão?', `"${t.nome}" sai das suas divisões. Os treinos já criados continuam.`, [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Apagar',
                      style: 'destructive',
                      onPress: () => {
                        if (user) deleteDivision(user.uid, minha).catch(() => {});
                        setModelo('upper-lower');
                      },
                    },
                  ])
                }
              >
                <T variant="heading" tone="bad">Apagar</T>
              </Pressable>
            ) : null}
          </Row>
        ) : null}
      </Card>
    );
  };

  return (
    <Screen footer={footer}>
      <BackHeader title="Montar meu treino" />

      {passo === 'escolher' ? (
        <>
          <View style={{ gap: space.xs }}>
            <T variant="title" style={{ fontSize: 32 }}>Escolha a divisão</T>
            <T muted style={{ fontSize: 16 }}>Use uma pronta, personalize os dias dela ou crie a sua. As séries você escolhe depois.</T>
          </View>

          <Card highlight={modelo === NOVA} onPress={() => editarDivisao({ id: NOVA, nome: 'Minha divisão', resumo: '', dias: [], treinos: diasVazios() }, null)} style={{ backgroundColor: modelo === NOVA ? c.accentSoft : c.surface }}>
            <Row>
              <View style={{ width: 48, height: 48, borderRadius: radius.lg, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="add" size={28} color={c.onAccent} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="heading" style={{ fontSize: 19 }}>Criar a minha</T>
                <T muted>Você dá nome aos dias e escolhe os exercícios de cada um.</T>
              </View>
            </Row>
          </Card>

          {salvas.length ? <T variant="label" muted>Suas divisões</T> : null}
          {salvas.map((t, i) => (
            <CardModelo key={t.id} t={t} minha={minhas[i].id} />
          ))}

          <T variant="label" muted>Prontas</T>
          {TEMPLATES.map((t) => (
            <CardModelo key={t.id} t={t} />
          ))}
        </>
      ) : null}

      {passo === 'dias' ? (
        <>
          <View style={{ gap: space.xs }}>
            <T variant="title" style={{ fontSize: 32 }}>Seus dias</T>
            <T muted style={{ fontSize: 16 }}>Dê nome a cada dia e escolha os exercícios. A ordem aqui é a ordem do treino.</T>
          </View>
          <Input label="Nome da divisão" value={nomeDivisao} onChangeText={setNomeDivisao} maxLength={30} />

          {meusDias.map((d, i) => (
            <Card key={i} style={{ gap: space.sm }}>
              <Row>
                <TextInput
                  value={d.nome}
                  onChangeText={(nome) => mudarDia(i, { nome })}
                  placeholder="Nome do dia"
                  placeholderTextColor={c.textFaint}
                  maxLength={12}
                  accessibilityLabel="Nome do dia"
                  style={[type.heading, { fontSize: 22, fontWeight: '800', color: c.text, flex: 1, paddingVertical: 4 }]}
                />
                <Ionicons
                  name="trash-outline"
                  size={22}
                  color={c.bad}
                  accessibilityLabel="Remover dia"
                  onPress={() => setMeusDias(meusDias.filter((_, j) => j !== i))}
                />
              </Row>
              <TextInput
                value={d.descricao}
                onChangeText={(descricao) => mudarDia(i, { descricao })}
                placeholder="Descrição (ex.: peito e tríceps)"
                placeholderTextColor={c.textFaint}
                maxLength={40}
                style={[type.body, { color: c.textMuted, paddingVertical: 2 }]}
              />
              {d.exercicios.map((id, k) => (
                <Row key={`${id}-${k}`} style={{ gap: space.sm, borderTopWidth: 1, borderTopColor: c.border, paddingTop: space.sm }}>
                  <T muted style={{ width: 22 }}>{String(k + 1)}</T>
                  <View style={{ flex: 1 }}>
                    <T numberOfLines={1}>{nomeEx(id)}</T>
                    {grupoEx(id) ? <T variant="small" faint>{MUSCLE_LABEL[grupoEx(id)!]}</T> : null}
                  </View>
                  <Ionicons name="arrow-up" size={20} color={k === 0 ? c.border : c.textMuted} accessibilityLabel="Subir" onPress={() => moverEx(i, k, -1)} />
                  <Ionicons name="arrow-down" size={20} color={k === d.exercicios.length - 1 ? c.border : c.textMuted} accessibilityLabel="Descer" onPress={() => moverEx(i, k, 1)} />
                  <Ionicons name="close" size={22} color={c.bad} accessibilityLabel="Remover exercício" onPress={() => mudarDia(i, { exercicios: d.exercicios.filter((_, j) => j !== k) })} />
                </Row>
              ))}
              <Pressable accessibilityRole="button" onPress={() => setPickerDia(i)} style={{ paddingTop: space.xs }}>
                <T variant="heading" accent>+ Exercício</T>
              </Pressable>
            </Card>
          ))}

          {meusDias.length < 7 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setMeusDias([...meusDias, { nome: String.fromCharCode(65 + meusDias.length), descricao: '', exercicios: [] }])}
              style={({ pressed }) => ({ borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.border, borderRadius: radius.card, height: 60, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface, opacity: pressed ? 0.7 : 1 })}
            >
              <T variant="heading" accent>+ Adicionar dia</T>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: guardar }}
            onPress={() => setGuardar(!guardar)}
            style={{ flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: space.sm }}
          >
            <Ionicons name={guardar ? 'checkbox' : 'square-outline'} size={26} color={guardar ? c.accent : c.textMuted} />
            <T style={{ flex: 1 }}>{editandoId ? 'Salvar as mudanças nesta divisão' : 'Guardar esta divisão para usar de novo'}</T>
          </Pressable>

          <ExercisePicker
            visible={pickerDia !== null}
            proprios={proprios}
            jaNoTreino={pickerDia !== null ? meusDias[pickerDia]?.exercicios ?? [] : []}
            onCriar={(ex) => user && saveCustomExercise(user.uid, ex).catch(() => {})}
            onApagar={(id) => user && deleteCustomExercise(user.uid, id).catch(() => {})}
            onClose={() => setPickerDia(null)}
            onPick={(ex) => {
              if (pickerDia !== null) mudarDia(pickerDia, { exercicios: [...meusDias[pickerDia].exercicios, ex.id] });
              setPickerDia(null);
            }}
          />
        </>
      ) : null}

      {passo === 'series' ? (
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
            {fora.length && fora.length < REGIONS.length ? <T variant="small" tone="stageMuted">{`Sem treino: ${fora.map((f) => f.region.nome).join(', ')}.`}</T> : null}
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
      ) : null}
    </Screen>
  );
}
