import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { clearIndexedDbPersistence, doc, onSnapshot, terminate, waitForPendingWrites } from 'firebase/firestore';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { DEMO, demoStore } from './demo';
import { auth, db } from './firebase';
import { gravarCache, lerCache, limparCache } from './offline';
import { clearPending } from './pending';
import type { Profile } from './types';

interface AuthState {
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  signIn: (email: string, senha: string) => Promise<void>;
  signUp: (email: string, senha: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

// Mantém o usuário logado e o perfil dele sempre atualizados para todas as
// telas. O roteamento (login, onboarding ou app) decide com base nisso.
export function AuthProvider({ children }: { children: ReactNode }) {
  if (DEMO) return <DemoAuth>{children}</DemoAuth>;
  return <FirebaseAuthProvider>{children}</FirebaseAuthProvider>;
}

/** Modo demonstração: usuário fixo, sem login (lib/demo.ts). */
function DemoAuth({ children }: { children: ReactNode }) {
  const [logado, setLogado] = useState(true);
  const [novo, setNovo] = useState(false);
  const [perfil, setPerfil] = useState(demoStore.profile());
  useEffect(() => demoStore.subscribe(() => {
    setPerfil(demoStore.profile());
    setNovo(false);
  }), []);
  const value: AuthState = {
    user: logado ? ({ uid: 'demo', email: 'demo@sinew.app' } as User) : null,
    // "Criar conta" no modo demonstração abre o cadastro (sem salvar nada).
    profile: logado && !novo ? perfil : null,
    loading: false,
    signIn: async () => {
      setNovo(false);
      setLogado(true);
    },
    signUp: async () => {
      setNovo(true);
      setLogado(true);
    },
    logout: async () => setLogado(false),
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function FirebaseAuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    if (!u) {
      setProfile(null);
      setLoading(false);
    }
  }), []);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    let vivo = true;
    let doServidor = false;
    // Sem sinal, o Firestore do celular não tem o perfil na memória e diria
    // "não existe", mandando a pessoa para o cadastro. A cópia salva no
    // aparelho (lib/offline.ts) segura até o servidor responder.
    lerCache<Profile>(user.uid, 'perfil').then((p) => {
      if (!vivo || doServidor || !p) return;
      setProfile(p);
      setLoading(false);
    });
    const parar = onSnapshot(
      doc(db, 'users', user.uid),
      (snap) => {
        if (snap.metadata.fromCache && !snap.exists() && !doServidor) {
          // Offline e sem nada na memória: espera a cópia local ou o servidor.
          lerCache<Profile>(user.uid, 'perfil').then((p) => {
            if (vivo && !doServidor) {
              setProfile(p);
              setLoading(false);
            }
          });
          return;
        }
        if (!snap.metadata.fromCache) doServidor = true;
        const p = snap.exists() ? (snap.data() as Profile) : null;
        setProfile(p);
        setLoading(false);
        if (!snap.metadata.fromCache) void gravarCache(user.uid, 'perfil', p);
      },
      () => setLoading(false),
    );
    return () => {
      vivo = false;
      parar();
    };
  }, [user]);

  const value: AuthState = {
    user,
    profile,
    loading,
    signIn: async (email, senha) => {
      await signInWithEmailAndPassword(auth, email.trim(), senha);
    },
    signUp: async (email, senha) => {
      await createUserWithEmailAndPassword(auth, email.trim(), senha);
    },
    logout: sair,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Sair da conta sem deixar dados no aparelho (o próximo a usar não vê nada):
 * apaga as cópias locais e o treino em andamento e, na web, o banco que o
 * Firestore guarda no navegador (IndexedDB). Antes, espera até 3 s para subir
 * o que foi anotado sem sinal.
 */
async function sair() {
  await Promise.race([waitForPendingWrites(db).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))]);
  await limparCache();
  await clearPending();
  await signOut(auth);
  if (Platform.OS === 'web') {
    try {
      await terminate(db);
      await clearIndexedDbPersistence(db);
    } catch {
      // Navegador sem IndexedDB: não havia nada guardado.
    }
    // O Firestore encerrado não volta; recarregar cria um novo, já vazio.
    window.location.reload();
  }
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth precisa estar dentro de <AuthProvider>');
  return ctx;
}
