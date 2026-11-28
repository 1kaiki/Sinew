import { useState } from 'react';
import { View } from 'react-native';

import { Button, Input, Screen, Segmented, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { saveProfile, seedRoutines } from '@/lib/db';
import type { Goal, Level, Profile, Sex } from '@/lib/types';
import { space } from '@/theme/tokens';

// Coleta o básico para a IA e a dieta funcionarem desde o primeiro uso.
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
  const [modelo, setModelo] = useState<'sim' | 'nao'>('sim');
  const [saving, setSaving] = useState(false);

  const num = (s: string) => Number(s.replace(',', '.'));
  const dataOk = /^\d{4}-\d{2}-\d{2}$/.test(nascimento);
  const canNext = [
    nome.trim().length > 1 && !!sexo && dataOk,
    num(altura) > 100 && num(peso) > 30,
    !!nivel && !!objetivo,
  ][step];

  async function finish() {
    if (!user || !sexo || !nivel || !objetivo) return;
    setSaving(true);
    const profile: Profile = {
      nome: nome.trim(),
      sexo,
      nascimento,
      alturaCm: num(altura),
      pesoKg: num(peso),
      nivel,
      objetivo,
      diasPorSemana: Number(dias),
      onboardingCompleto: true,
      criadoEm: Date.now(),
    };
    if (modelo === 'sim') await seedRoutines(user.uid);
    await saveProfile(user.uid, profile);
    setSaving(false);
  }

  return (
    <Screen>
      <View style={{ gap: space.xs, marginTop: space.xl }}>
        <T variant="label" muted>{`Passo ${step + 1} de 3`}</T>
        <T variant="title">{['Sobre você', 'Seu corpo hoje', 'Seu treino'][step]}</T>
      </View>

      {step === 0 && (
        <View style={{ gap: space.lg }}>
          <Input label="Nome" value={nome} onChangeText={setNome} />
          <Segmented label="Sexo" value={sexo} onChange={setSexo} options={[{ value: 'masculino', label: 'Masculino' }, { value: 'feminino', label: 'Feminino' }]} />
          <Input label="Data de nascimento (AAAA-MM-DD)" value={nascimento} onChangeText={setNascimento} placeholder="2008-03-15" keyboardType="numbers-and-punctuation" />
        </View>
      )}

      {step === 1 && (
        <View style={{ gap: space.lg }}>
          <Input label="Altura (cm)" value={altura} onChangeText={setAltura} keyboardType="decimal-pad" placeholder="178" />
          <Input label="Peso atual (kg)" value={peso} onChangeText={setPeso} keyboardType="decimal-pad" placeholder="75" />
          <T variant="small" muted>Usamos isso para calcular a dieta e comparar sua evolução.</T>
        </View>
      )}

      {step === 2 && (
        <View style={{ gap: space.lg }}>
          <Segmented label="Nível" value={nivel} onChange={setNivel} options={[{ value: 'iniciante', label: 'Iniciante' }, { value: 'intermediario', label: 'Intermediário' }, { value: 'avancado', label: 'Avançado' }]} />
          <Segmented label="Objetivo principal" value={objetivo} onChange={setObjetivo} options={[{ value: 'hipertrofia', label: 'Hipertrofia' }, { value: 'forca', label: 'Força' }, { value: 'emagrecimento', label: 'Emagrecer' }, { value: 'condicionamento', label: 'Condicionamento' }]} />
          <Segmented label="Dias de treino por semana" value={dias} onChange={setDias} options={['3', '4', '5', '6'].map((d) => ({ value: d, label: d }))} />
          <Segmented label="Começar com a divisão modelo (BTO, PC, Lower 1, Upper, Lower 2)?" value={modelo} onChange={setModelo} options={[{ value: 'sim', label: 'Sim' }, { value: 'nao', label: 'Vou montar a minha' }]} />
        </View>
      )}

      <View style={{ gap: space.sm, marginTop: space.lg }}>
        {step < 2 ? (
          <Button title="Continuar" onPress={() => setStep(step + 1)} disabled={!canNext} />
        ) : (
          <Button title="Começar" onPress={finish} loading={saving} disabled={!canNext} />
        )}
        {step > 0 && <Button variant="ghost" title="Voltar" onPress={() => setStep(step - 1)} />}
      </View>
    </Screen>
  );
}
