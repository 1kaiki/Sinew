import AsyncStorage from '@react-native-async-storage/async-storage';
import { getApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { getFunctions } from 'firebase/functions';
import { Platform } from 'react-native';

// As chaves vêm do .env (veja .env.example). Elas identificam o projeto,
// não são segredo; a proteção dos dados fica nas regras do Firestore.
const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID,
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

// Sem configuração (ou no modo demonstração) usa valores de mentira só para
// o SDK iniciar; nenhuma chamada real é feita nesse caso.
const app = getApps().length
  ? getApp()
  : initializeApp(isFirebaseConfigured ? firebaseConfig : { apiKey: 'demo-key', projectId: 'demo-sinew', appId: 'demo' });

// No celular o login precisa ficar salvo entre aberturas do app. O Firebase
// só exporta getReactNativePersistence no build de React Native, por isso o
// acesso dinâmico.
function createAuth() {
  if (Platform.OS === 'web') return FirebaseAuth.getAuth(app);
  const getRNPersistence = (FirebaseAuth as unknown as {
    getReactNativePersistence?: (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;
  }).getReactNativePersistence;
  try {
    return FirebaseAuth.initializeAuth(app, {
      persistence: getRNPersistence ? getRNPersistence(AsyncStorage) : undefined,
    });
  } catch {
    // initializeAuth falha se já foi chamado (ex.: fast refresh).
    return FirebaseAuth.getAuth(app);
  }
}

/**
 * Na web (versão "Adicionar à Tela de Início"), o Firestore guarda tudo no
 * IndexedDB do navegador: abre sem sinal e as escritas feitas offline não se
 * perdem se a aba fechar. No celular nativo o SDK web não tem esse armazenamento
 * e fica na memória (a cópia de lib/offline.ts cobre a abertura sem sinal).
 */
function createDb() {
  if (Platform.OS !== 'web' || !isFirebaseConfigured) return getFirestore(app);
  try {
    return initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  } catch {
    // Já iniciado (fast refresh) ou navegador sem IndexedDB.
    return getFirestore(app);
  }
}

export const auth = createAuth();
export const db = createDb();
export const functions = getFunctions(app, process.env.EXPO_PUBLIC_FUNCTIONS_REGION ?? 'southamerica-east1');
