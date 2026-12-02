// Roda antes do deploy da versão web: para tudo se o mobile/.env não estiver
// preenchido, para não publicar um app que abre sem conseguir falar com o Firebase.
// Não mostra os valores, só o nome do que falta.
const fs = require('node:fs');
const path = require('node:path');

const arquivo = path.join(__dirname, '..', '.env');
const obrigatorias = ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'STORAGE_BUCKET', 'MESSAGING_SENDER_ID', 'APP_ID'].map(
  (n) => `EXPO_PUBLIC_FIREBASE_${n}`,
);
const texto = fs.existsSync(arquivo) ? fs.readFileSync(arquivo, 'utf8') : '';
const valores = Object.fromEntries(
  texto
    .split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
);
const faltando = obrigatorias.filter((k) => !valores[k] && !process.env[k]);
if (faltando.length) {
  console.error('mobile/.env incompleto. Falta preencher:\n  ' + faltando.join('\n  '));
  process.exit(1);
}
console.log('mobile/.env ok');
