// Gera o transcricao-ref.json de cada caso a partir do roteiro.md e preenche a `fonte` do checklist.yaml
// (evals/dataset/README.md). Uso: node scripts/roteiro-para-ref.mjs <pasta com os casos>, como evals/dataset ou evals/reserva.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
const root = process.argv[2];
const WORD_MS = 380, GAP_MS = 700;
const clock = (ms) => { const t = Math.floor(ms / 1000); return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };
for (const c of readdirSync(root)) {
  const dir = join(root, c);
  if (!existsSync(join(dir, 'roteiro.md'))) continue;
  const meta = parse(readFileSync(join(dir, 'meta.yaml'), 'utf8'));
  if (meta.transcricao !== 'roteiro') continue;
  const ids = {}, names = {}, count = { mic: 0, sistema: 0 };
  for (const p of meta.participantes) {
    if (meta.modo === 'online' && p.trilha === 'mic') { ids[p.nome] = { id: 'voce', track: 'mic' }; continue; }
    const id = `${p.trilha}:${count[p.trilha]++}`;
    ids[p.nome] = { id, track: p.trilha }; names[id] = p.nome;
  }
  const segs = [], start = {};
  let t = 1500, prev = null, prevWho = null;
  for (const line of readFileSync(join(dir, 'roteiro.md'), 'utf8').split(/\r?\n/)) {
    const m = /^\**(F\d\d) · ([^:]+): (.*?)\**\s*$/.exec(line);
    if (!m) continue;
    const [, f, who, raw] = m;
    // Sobrepõe a fala anterior quando a rubrica nomeia quem falou nela; o outro lado do par cai na fala seguinte.
    const jm = /_\(junto com ([^)]*)\)_/.exec(raw);
    const together = !!(jm && prev && jm[1] === prevWho);
    const text = raw.replace(/_\([^)]*\)_\s*/g, '').replace(/_([^_]+)_/g, '$1').trim();
    const sp = ids[who]; if (!sp) throw new Error(`${c} ${f}: ${who} não está no meta`);
    let s = together ? Math.max(prev.inicioMs, prev.fimMs - 1200) : t;
    const words = []; let w = s;
    for (const word of text.split(/\s+/)) { words.push({ inicioMs: w, fimMs: w + WORD_MS - 40, texto: word }); w += WORD_MS; }
    const seg = { inicioMs: s, fimMs: w - 40, falante: sp.id, trilha: sp.track, texto: text, palavras: words };
    if (together) { seg.sobreposicao = true; prev.sobreposicao = true; }
    segs.push(seg); start[f] = s; prev = seg; prevWho = who;
    t = Math.max(t, w) + GAP_MS;
  }
  for (const s of segs) if (s.sobreposicao) { const { palavras, ...rest } = s; Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, rest, { sobreposicao: true, palavras }); }
  const json = { versao: 2, modelo: 'roteiro', falantes: names, segmentos: segs };
  // fonte: logo depois da linha `fala: Fxx`, com a mesma indentação.
  const cl = readFileSync(join(dir, 'checklist.yaml'), 'utf8').split('\n').filter((l) => !/^\s+fonte: /.test(l));
  const out = [];
  for (const l of cl) { out.push(l); const m = /^(\s+)fala: (F\d\d)\s*$/.exec(l); if (m) { if (!(m[2] in start)) throw new Error(`${c}: ${m[2]}`); out.push(`${m[1]}fonte: "${clock(start[m[2]])}"`); } }
  writeFileSync(join(dir, 'transcricao-ref.json'), `${JSON.stringify(json, null, 2)}\n`);
  writeFileSync(join(dir, 'checklist.yaml'), out.join('\n'));
  console.log(c, segs.length, 'falas,', clock(t), 'de duração, previsto', meta.duracao_min, 'min');
}
