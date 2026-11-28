// Gera utils/routines.js a partir de mobile/src/data/seed.ts, para o relógio
// ter os mesmos treinos iniciais do app. Rode: node scripts/sync-routines.js
const fs = require('fs');
const path = require('path');
const ts = require(path.join(__dirname, '../../functions/node_modules/typescript'));

const src = fs.readFileSync(path.join(__dirname, '../../mobile/src/data/seed.ts'), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
const mod = { exports: {} };
new Function('module', 'exports', 'require', js)(mod, mod.exports, () => ({}));
const out =
  '// GERADO por scripts/sync-routines.js a partir de mobile/src/data/seed.ts.\n' +
  '// Não edite à mão: mude o seed no app e rode o script de novo.\n' +
  '// Estes treinos são usados até o relógio ser pareado e receber os da conta.\n\n' +
  'export const SEED_ROUTINES = ' + JSON.stringify(mod.exports.SEED_ROUTINES, null, 2) + '\n';
fs.writeFileSync(path.join(__dirname, '../utils/routines.js'), out);
console.log('utils/routines.js atualizado:', mod.exports.SEED_ROUTINES.length, 'treinos');
