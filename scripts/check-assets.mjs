// scripts/check-assets.mjs — assert de build do Relaxe Hoje (roda no `prebuild`).
//
// 1. NUNCA pode existir arquivo `media-generation-thalyson-pose-*` em public/
//    (a v9 que não era ele — homem de cabelo escuro, com velas) nem o recorte
//    detalhe rejeitado. Só valem as 4 WebP reais + media-generation-thalyson-real-*.
// 2. O site público não pode referenciar /bem-estar/ (fotos de banco de imagem
//    do site antigo) nem /thalyson.jpg (avatar antigo) — só as fotos reais.
// 3. Copy pública não pode conter as palavras banidas (gozar, orgasmo, tântrica,
//    sensual, prazer, lingam, nuru, "pausa" como palavra solta — é do Rafa).
//    Exceção: lib/faq-engine.ts casa a palavra digitada PELO USUÁRIO para
//    responder com o texto sanitizado — não é copy pública, fica fora do scan.
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const PUBLIC = join(ROOT, 'public');
let failed = false;
const fail = (msg) => { failed = true; console.error(`check-assets: ERRO — ${msg}`); };

// 1. Arquivos pose-* em public/
function walk(dir) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p);
    else if (/media-generation-thalyson-pose-/i.test(e) || /(^|[-_])pose[-_]/i.test(e)) {
      fail(`arquivo proibido em public/: ${p.replace(ROOT, '')}`);
    }
  }
}
walk(PUBLIC);

// 2. Fotos reais obrigatórias existem
for (const f of ['hero-massagem.webp', 'thalyson-retrato.webp', 'espaco-sala.webp', 'espaco-maca.webp']) {
  if (!existsSync(join(PUBLIC, f))) fail(`foto real ausente em public/: ${f}`);
}

// 3. Referências proibidas no site público
const PUBLIC_FILES = [
  'components/legacy-experience.tsx',
  'components/site.tsx',
  'components/seo-intro.tsx',
  'components/reviews-archive.tsx',
  'components/agenda-simples.tsx',
  'components/avaliacoes-v7.tsx',
  'components/sobre-v7.tsx',
  'components/planos-v7.tsx',
  'components/onde-pesa-v7.tsx',
  'app/page.tsx',
  'app/layout.tsx',
  'app/opengraph-image.tsx',
];
for (const rel of PUBLIC_FILES) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) continue;
  const src = readFileSync(p, 'utf8');
  for (const pat of [/\/bem-estar\//, /\/thalyson\.jpg/, /pose-/i]) {
    if (pat.test(src)) fail(`${rel} referencia foto proibida (${pat})`);
  }
}

// 4. Palavras banidas na copy pública
const COPY_FILES = [
  'components/legacy-experience.tsx',
  'components/site.tsx',
  'components/seo-intro.tsx',
  'components/reviews-archive.tsx',
  'lib/content.ts',
  'lib/site.ts',
  'lib/locais.ts',
  'app/page.tsx',
];
const BANNED = [/\bgozar\b/i, /\borgasmo\b/i, /t[âa]ntrica/i, /\bsensual\b/i, /\bprazer\b/i, /\blingam\b/i, /\bnuru\b/i, /\bpausa\b/i];
for (const rel of COPY_FILES) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) continue;
  const src = readFileSync(p, 'utf8');
  for (const pat of BANNED) {
    const m = src.match(pat);
    if (m) fail(`${rel} contém palavra banida: ${m[0]} (${pat})`);
  }
}

// 5. Planos NUNCA fecham no WhatsApp: a compra é no checkout Pix do site.
//    (O vale-presente e o aparo continuam no WhatsApp — não são planos.)
//    A frase 'antes de fechar' no domicílio é sobre o deslocamento, não a
//    compra, e fica fora desta lista.
const NO_PLAN_WHATSAPP = [/fecha no WhatsApp/i, /fecham no WhatsApp/i, /Fechar plano no WhatsApp/i, /closes on WhatsApp/i, /plano_whatsapp/i];
// Inclui o assistente (lib/faq-engine.ts): ele responde sobre planos e
// também não pode dizer que plano fecha no WhatsApp. (O scan de palavras
// banidas exclui o faq-engine porque ele casa a palavra digitada pelo
// usuário — aqui não há esse problema.)
const PLAN_FILES = [...COPY_FILES, 'lib/faq-engine.ts'];
for (const rel of PLAN_FILES) {
  const p = join(ROOT, rel);
  if (!existsSync(p)) continue;
  const src = readFileSync(p, 'utf8');
  for (const pat of NO_PLAN_WHATSAPP) {
    const m = src.match(pat);
    if (m) fail(`${rel} diz que plano fecha no WhatsApp: ${m[0]} (${pat})`);
  }
}

if (failed) {
  console.error('check-assets: build BLOQUEADO — corrija os itens acima.');
  process.exit(1);
}
console.log('check-assets: ok (fotos reais + copy pública).');
