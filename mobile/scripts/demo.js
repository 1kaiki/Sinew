// Abre o app em modo demonstração (sem Firebase, com dados de exemplo).
// Existe porque "EXPO_PUBLIC_DEMO=1 npx expo start" não funciona no PowerShell.
// Uso: npm run demo            (celular na mesma rede Wi-Fi abre pelo IP do PC)
const { spawn } = require('node:child_process');

const filho = spawn('npx', ['expo', 'start', '--web', ...process.argv.slice(2)], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, EXPO_PUBLIC_DEMO: '1' },
});
filho.on('exit', (codigo) => process.exit(codigo ?? 0));
