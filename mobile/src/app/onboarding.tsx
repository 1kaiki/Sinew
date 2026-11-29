import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps } from 'react';
import { Alert, Pressable, View } from 'react-native';
import Body, { type ExtendedBodyPart } from 'react-native-body-highlighter';

import { withBase } from '@/components/BodyMap';
import { Button, Input, Row, Screen, Segmented, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { saveProfile, seedRoutines } from '@/lib/db';
import { ageFrom } from '@/lib/diet';
import { dataISO, mascaraData } from '@/lib/format';
import { WEEKLY_SETS_REF } from '@/lib/stats';
import type { Goal, Level, Profile, Sex } from '@/lib/types';
import { body, c, radius, space } from '@/theme/tokens';

// Cadastro em 3 passos (docs/telas/18-Onboarding.png e 19-Onboarding3.png).
// Coleta o básico para o corpo, a dieta e o coach funcionarem desde o início.

/** Idade mínima para criar conta. REGRA DO APP. */
const IDADE_MINIMA = 13;

const num = (s: string) => Number(s.replace(',', '.'));

const DESTAQUE: ExtendedBodyPart[] = [
  { slug: 'chest', styles: { fill: c.accent } },
  { slug: 'deltoids', styles: { fill: c.accent } },
  { slug: 'quadriceps', styles: { fill: c.accent } },
];

function SexoCard({ sexo, ativo, onPress }: { sexo: Sex; ativo: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: ativo }}
      onPress={onPress}
      style={{
        flex: 1,
        alignItems: 'center',
        gap: space.sm,
        paddingVertical: space.lg,
        borderRadius: radius.xl,
        borderWidth: ativo ? 2 : 1,
        borderColor: ativo ? c.accent : c.border,
        backgroundColor: ativo ? c.accentSoft : c.surface,
      }}
    >
      <Body data={withBase(DESTAQUE, 'light')} side="front" gender={sexo === 'feminino' ? 'female' : 'male'} scale={0.55} border="none" defaultFill={body.light.base} />
      <T variant="heading" style={{ color: ativo ? c.accent : c.textMuted, fontSize: 18 }}>{sexo === 'masculino' ? 'Masculino' : 'Feminino'}</T>
    </Pressable>
  );
}

function Ponto({ icon, titulo, texto }: { icon: ComponentProps<typeof Ionicons>['name']; titulo: string; texto: string }) {
  return (
    <Row style={{ alignItems: 'flex-start', gap: space.lg }}>
      <View style={{ width: 48, height: 48, borderRadius: radius.lg, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={24} color={c.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="heading">{titulo}</T>
        <T muted style={{ lineHeight: 21 }}>{texto}</T>
      </View>
    </Row>
  );
}

export default function Onboarding() {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [nome, setNome] = useState('');
  const [sexo, setSexo] = useState<Sex>();
  const [nascimento, setNascimento] = useState('');
  const [altura, setAltura] = useState('');
  const [peso, setPeso] = useState('');
  const [nivel, setNivel] = useState<Level>();
  const [objetivo, setObjetivo] = useState<Goal>();
  const [dias, setDias] = useState<string>('5');
  const [modelo, setModelo] = useState(true);
  const [saving, setSaving] = useState(false);

  const iso = dataISO(nascimento);
  const idade = iso ? ageFrom(iso) : 0;
  const idadeOk = !!iso && idade >= IDADE_MINIMA && idade <= 100;
  const alturaOk = num(altura) >= 120 && num(altura) <= 230;
  const pesoOk = num(peso) >= 30 && num(peso) <= 300;
  const canNext = [nome.trim().length > 1 && !!sexo && idadeOk && alturaOk && pesoOk, true, !!nivel && !!objetivo][step];

  async function finish() {
    if (!user || !sexo || !nivel || !objetivo || !iso) return;
    setSaving(true);
    const profile: Profile = {
      nome: nome.trim(),
      sexo,
      nascimento: iso,
      alturaCm: num(altura),
      pesoKg: num(peso),
      nivel,
      objetivo,
      diasPorSemana: Number(dias),
      onboardingCompleto: true,
      criadoEm: Date.now(),
    };
    try {
      if (modelo) await seedRoutines(user.uid);
      await saveProfile(user.uid, profile);
    } catch (e) {
      Alert.alert('Não deu pra salvar', `Confere a internet e tenta de novo. (${String((e as Error).message ?? e)})`);
      setSaving(false);
    }
  }

  const titulo = ['Sobre você', 'Como o Forja funciona', 'Seu treino'][step];

  return (
    <Screen
      footer={
        <>
          {step < 2 ? (
            <Button title="Continuar" onPress={() => setStep(step + 1)} disabled={!canNext} />
          ) : (
            <Button title="Começar a treinar" onPress={finish} loading={saving} disabled={!canNext} />
          )}
          {step > 0 ? <Button variant="ghost" title="Voltar" onPress={() => setStep(step - 1)} /> : null}
        </>
      }
    >
      <Row style={{ gap: space.sm, marginTop: space.lg }}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? c.accent : c.border }} />
        ))}
      </Row>
      <View style={{ gap: 2 }}>
        <T muted>{`Passo ${step + 1} de 3`}</T>
        <T variant="title" style={{ fontSize: 36 }}>{titulo}</T>
        {step === 0 ? <T muted style={{ fontSize: 16 }}>Define o corpo que aparece no app e as contas da dieta.</T> : null}
      </View>

      {step === 0 && (
        <View style={{ gap: space.lg }}>
          <Input label="Nome" value={nome} onChangeText={setNome} autoCapitalize="words" maxLength={40} />
          <View style={{ gap: space.sm }}>
            <T variant="field" muted>Sexo</T>
            <Row>
              <SexoCard sexo="masculino" ativo={sexo === 'masculino'} onPress={() => setSexo('masculino')} />
              <SexoCard sexo="feminino" ativo={sexo === 'feminino'} onPress={() => setSexo('feminino')} />
            </Row>
          </View>
          <Input label="Data de nascimento" value={nascimento} onChangeText={(t) => setNascimento(mascaraData(t))} placeholder="DD/MM/AAAA" keyboardType="number-pad" maxLength={10} />
          {nascimento.length === 10 && !idadeOk ? (
            <T variant="small" tone="bad">{iso ? `O Forja é para quem tem ${IDADE_MINIMA} anos ou mais.` : 'Essa data não existe.'}</T>
          ) : null}
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}><Input label="Altura (cm)" value={altura} onChangeText={setAltura} keyboardType="number-pad" placeholder="178" /></View>
            <View style={{ flex: 1 }}><Input label="Peso (kg)" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="76,5" /></View>
          </Row>
          {(altura && !alturaOk) || (peso && !pesoOk) ? <T variant="small" tone="bad">Confere altura (cm) e peso (kg).</T> : null}
        </View>
      )}

      {step === 1 && (
        <View style={{ gap: space.xl, marginTop: space.md }}>
          <Ponto icon="accessibility-outline" titulo="O corpo ganha cor com o treino" texto={`Cada músculo é pintado pelas séries válidas da semana. A faixa ideal é de ${WEEKLY_SETS_REF.min} a ${WEEKLY_SETS_REF.max}, segundo meta-análises.`} />
          <Ponto icon="sparkles-outline" titulo="O coach só fala com fonte" texto="As respostas da IA se apoiam em estudos e nos seus treinos, e mostram de onde veio cada recomendação. Nada muda no treino sem você aprovar." />
          <Ponto icon="watch-outline" titulo="Relógio é opcional" texto="Dá pra treinar pelo celular. Com o Amazfit pareado, os treinos vão pro pulso e voltam sozinhos." />
        </View>
      )}

      {step === 2 && (
        <View style={{ gap: space.lg }}>
          <Segmented label="Nível" value={nivel} onChange={setNivel} options={[{ value: 'iniciante', label: 'Iniciante' }, { value: 'intermediario', label: 'Intermediário' }, { value: 'avancado', label: 'Avançado' }]} />
          <Segmented label="Objetivo principal" value={objetivo} onChange={setObjetivo} options={[{ value: 'hipertrofia', label: 'Hipertrofia' }, { value: 'forca', label: 'Força' }, { value: 'emagrecimento', label: 'Emagrecer' }, { value: 'condicionamento', label: 'Condicionamento' }]} />
          <Segmented label="Treinos por semana" value={dias} onChange={setDias} options={['3', '4', '5', '6'].map((d) => ({ value: d, label: d }))} />
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: modelo }}
            onPress={() => setModelo(!modelo)}
            style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start', borderWidth: 1.5, borderColor: modelo ? c.accent : c.border, borderRadius: radius.xl, padding: space.lg, backgroundColor: c.surface }}
          >
            <View style={{ width: 28, height: 28, borderRadius: 8, backgroundColor: modelo ? c.accent : c.surface, borderWidth: modelo ? 0 : 1.5, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
              {modelo ? <Ionicons name="checkmark" size={20} color={c.onAccent} /> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <T variant="heading">Começar com uma divisão pronta</T>
              <T muted>BTO, PC, Lower 1, Upper e Lower 2. Dá pra editar tudo depois.</T>
            </View>
          </Pressable>
        </View>
      )}
    </Screen>
  );
}
