import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Input, Row, Screen, Segmented, Stat, T } from '@/components/ui';
import { suggestMeals } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { saveDietPlan, useDietPlan } from '@/lib/db';
import { ACTIVITY_LABEL, ageFrom, computeDiet } from '@/lib/diet';
import type { ActivityLevel, DietGoal, Sex } from '@/lib/types';
import { c, space } from '@/theme/tokens';

export default function Dieta() {
  const { user, profile } = useAuth();
  const atual = useDietPlan(user?.uid);

  const [sexo, setSexo] = useState<Sex | undefined>(profile?.sexo);
  const [idade, setIdade] = useState(profile ? String(ageFrom(profile.nascimento)) : '');
  const [altura, setAltura] = useState(profile ? String(profile.alturaCm) : '');
  const [peso, setPeso] = useState(profile ? String(profile.pesoKg) : '');
  const [meta, setMeta] = useState('');
  const [objetivo, setObjetivo] = useState<DietGoal>();
  const [atividade, setAtividade] = useState<ActivityLevel>('leve');
  const [refeicoes, setRefeicoes] = useState('4');
  const [restricoes, setRestricoes] = useState('');
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState('');

  useEffect(() => {
    if (!atual) return;
    setPeso(String(atual.pesoKg));
    setMeta(String(atual.pesoMetaKg));
    setObjetivo(atual.objetivo);
    setAtividade(atual.atividade);
    setRefeicoes(String(atual.refeicoesPorDia));
    setRestricoes(atual.restricoes);
  }, [atual]);

  const n = (s: string) => Number(s.replace(',', '.'));
  const pronto = !!sexo && !!objetivo && n(idade) >= 14 && n(altura) > 100 && n(peso) > 30 && n(meta) > 30;
  const previa = useMemo(
    () =>
      pronto
        ? computeDiet({
            sexo: sexo!,
            idade: n(idade),
            alturaCm: n(altura),
            pesoKg: n(peso),
            pesoMetaKg: n(meta),
            objetivo: objetivo!,
            atividade,
            refeicoesPorDia: n(refeicoes),
            restricoes,
          })
        : null,
    [pronto, sexo, idade, altura, peso, meta, objetivo, atividade, refeicoes, restricoes],
  );

  async function salvar() {
    if (!user || !previa) return;
    setErro('');
    setLoading(true);
    try {
      const plan = { ...previa, atualizadoEm: Date.now() };
      await saveDietPlan(user.uid, plan);
      const { sugestoes } = await suggestMeals(plan);
      await saveDietPlan(user.uid, { ...plan, sugestoes });
    } catch (e) {
      setErro(`Metas salvas, mas as sugestões falharam: ${String((e as Error).message ?? e)}`);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen>
      <Ionicons name="chevron-back" size={26} color={c.text} onPress={() => router.back()} />
      <T variant="title">Dieta</T>

      <Segmented label="Sexo" value={sexo} onChange={setSexo} options={[{ value: 'masculino', label: 'Masculino' }, { value: 'feminino', label: 'Feminino' }]} />
      <Row>
        <View style={{ flex: 1 }}><Input label="Idade" value={idade} onChangeText={setIdade} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Input label="Altura (cm)" value={altura} onChangeText={setAltura} keyboardType="decimal-pad" /></View>
      </Row>
      <Row>
        <View style={{ flex: 1 }}><Input label="Peso atual (kg)" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" /></View>
        <View style={{ flex: 1 }}><Input label="Peso meta (kg)" value={meta} onChangeText={setMeta} keyboardType="decimal-pad" /></View>
      </Row>
      <Segmented label="Objetivo" value={objetivo} onChange={setObjetivo} options={[{ value: 'perder', label: 'Perder gordura' }, { value: 'manter', label: 'Manter' }, { value: 'ganhar', label: 'Ganhar massa' }]} />
      <Segmented
        label="Atividade fora da academia"
        value={atividade}
        onChange={setAtividade}
        options={(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((k) => ({ value: k, label: ACTIVITY_LABEL[k].split(' (')[0] }))}
      />
      <Segmented label="Refeições por dia" value={refeicoes} onChange={setRefeicoes} options={['3', '4', '5', '6'].map((v) => ({ value: v, label: v }))} />
      <Input label="Restrições e alimentos que não come" value={restricoes} onChangeText={setRestricoes} placeholder="Ex.: sem lactose, não gosto de peixe" />

      {previa ? (
        <Card highlight>
          <T variant="label" accent>Sua meta</T>
          <T variant="display">{`${previa.caloriasMeta} kcal`}</T>
          <Row>
            <Stat value={`${previa.proteinaG} g`} label="proteína" />
            <Stat value={`${previa.carboG} g`} label="carbo" />
            <Stat value={`${previa.gorduraG} g`} label="gordura" />
          </Row>
          <T variant="small" muted>
            {`Gasto estimado: ${previa.gastoTotalKcal} kcal/dia (basal ${previa.basalKcal}).`}
            {previa.semanasEstimadas ? ` Meta em cerca de ${previa.semanasEstimadas} semanas.` : ''}
          </T>
        </Card>
      ) : null}

      <Button title={atual ? 'Atualizar e gerar sugestões' : 'Salvar e gerar sugestões'} onPress={salvar} loading={loading} disabled={!pronto} />
      {erro ? <T variant="small" style={{ color: c.bad }}>{erro}</T> : null}

      {atual?.sugestoes ? (
        <Card>
          <T variant="label" muted>Sugestões de refeições</T>
          <T>{atual.sugestoes}</T>
        </Card>
      ) : null}

      <T variant="small" faint>
        As metas são estimativas por fórmula e não substituem acompanhamento com nutricionista. Metas abaixo de um mínimo seguro de calorias não são aceitas.
      </T>
      <View style={{ height: space.lg }} />
    </Screen>
  );
}
