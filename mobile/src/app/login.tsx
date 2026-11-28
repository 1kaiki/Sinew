import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, Input, Screen, T } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { space } from '@/theme/tokens';

function authMessage(code: string) {
  if (code.includes('invalid-credential') || code.includes('wrong-password')) return 'E-mail ou senha incorretos.';
  if (code.includes('email-already-in-use')) return 'Esse e-mail já tem conta. Entre com ele.';
  if (code.includes('weak-password')) return 'A senha precisa de pelo menos 6 caracteres.';
  if (code.includes('invalid-email')) return 'E-mail inválido.';
  return 'Não deu certo. Tenta de novo.';
}

export default function Login() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState<'entrar' | 'criar'>('entrar');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    setErro('');
    setLoading(true);
    try {
      if (mode === 'entrar') await signIn(email, senha);
      else await signUp(email, senha);
    } catch (e) {
      setErro(authMessage(String((e as { code?: string }).code ?? e)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'center', gap: space.xl }}>
        <View style={{ gap: space.sm }}>
          <T variant="display" accent>Forja</T>
          <T muted>Treino no pulso. Evolução no bolso.</T>
        </View>
        <View style={{ gap: space.md }}>
          <Input label="E-mail" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Input label="Senha" value={senha} onChangeText={setSenha} secureTextEntry autoComplete={mode === 'entrar' ? 'current-password' : 'new-password'} />
          {erro ? <T variant="small" style={{ color: '#FF4D4F' }}>{erro}</T> : null}
        </View>
        <View style={{ gap: space.sm }}>
          <Button title={mode === 'entrar' ? 'Entrar' : 'Criar conta'} onPress={submit} loading={loading} disabled={!email || senha.length < 6} />
          <Button
            variant="ghost"
            title={mode === 'entrar' ? 'Não tenho conta' : 'Já tenho conta'}
            onPress={() => setMode(mode === 'entrar' ? 'criar' : 'entrar')}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}
