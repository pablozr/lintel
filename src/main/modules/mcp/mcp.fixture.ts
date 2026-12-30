import { mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { stringify } from 'yaml';
import { openDatabase } from '../../platform/db';
import { SqliteProjectIndex } from '../projects';

export const REQUIREMENTS = `projeto: Loja
funcionais:
  - id: RF-01
    texto: Quando o cliente pagar, o sistema deve confirmar o pedido por Pix.
    criterios: [O comprovante chega em um minuto.]
    origem: { reuniao: 2026-12-20-1400, t: "00:05", falante: Helena }
`;

const DECISIONS = `decisoes:
  - id: D-01
    titulo: Pagamento por Pix
    decisao: Usar Pix.
    motivo: Taxa menor.
    requisitos: [RF-01]
    nos: [api]
    alternativas: [{ opcao: Cartão, descartada_porque: Taxa alta. }]
    tradeoffs: [Sem parcelamento.]
    fontes: [{ titulo: Banco Central, url: "https://www.bcb.gov.br/pix" }]
componentes: []
chokepoints: []
`;

export const ADRS = `modo: completo
adrs:
  - numero: "0001"
    titulo: Cobrar por Pix
    estado: aceita
    data: 2026-12-21
    decisoes: [D-01]
    contexto: A loja precisa receber sem taxa alta.
    decisao: Escolhemos Pix.
    alternativas: [{ opcao: Cartão de crédito, porque: A taxa come a margem. }]
    consequencias: [Não há parcelamento.]
`;

export const transcript = (lines: [ms: number, text: string][], names: Record<string, string> = { 'sistema:0': 'Helena' }) =>
  JSON.stringify({
    versao: 2,
    modelo: 'teste',
    falantes: names,
    segmentos: lines.map(([inicioMs, texto]) => ({ inicioMs, fimMs: inicioMs + 4000, falante: 'sistema:0', trilha: 'sistema', texto, palavras: [] })),
  });

export const projectFiles = (id: string, name: string, extra: Record<string, unknown> = {}): Record<string, string> => ({
  'projeto.yaml': stringify({ id, nome: name, criadoEm: '2026-12-19T12:00:00.000Z', ...extra }),
  'requisitos/requisitos.yaml': REQUIREMENTS,
  'arquitetura/decisoes.yaml': DECISIONS,
  'adr/adrs.yaml': ADRS,
  'reunioes/2026-12-20-1400/meta.yaml': 'id: 2026-12-20-1400\nstartedAt: 2026-12-20T14:00:00\n',
  'reunioes/2026-12-20-1400/transcricao.json': transcript([
    [0, 'Bom dia a todos.'],
    [5000, 'Vamos cobrar por Pix porque a taxa do cartão é alta.'],
  ]),
});

export function writeFiles(dir: string, files: Record<string, string>): void {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

/** Uma pasta de dados do app com os projetos no índice, como o app deixaria ao fechar. */
export function appData(projects: { id: string; name: string; files?: Record<string, string> }[], shared: string[]) {
  const base = mkdtempSync(join(tmpdir(), 'lintel-mcp-'));
  const userData = join(base, 'dados');
  const db = openDatabase(join(userData, 'lintel.sqlite'));
  const index = new SqliteProjectIndex(db);
  const dirs = new Map<string, string>();
  for (const { id, name, files } of projects) {
    const dir = join(base, 'projetos', id);
    writeFiles(dir, files ?? projectFiles(id, name));
    index.upsert({ id, name, dir, createdAt: '2026-12-19T12:00:00.000Z', archived: false });
    dirs.set(id, dir);
  }
  db.close();
  const settingsFile = join(userData, 'settings.json');
  const share = (ids: string[]) =>
    writeFileSync(settingsFile, JSON.stringify({ agentAccess: { projects: ids, acceptedAt: '2026-12-19T12:00:00.000Z' } }));
  share(shared);
  return { base, userData, dirs, share, settingsFile };
}

/** Caminho e conteúdo de cada arquivo, para provar que a leitura não mudou nada. */
export function snapshot(dir: string): Record<string, string> {
  const files: Record<string, string> = {};
  for (const path of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort()) {
    const full = join(dir, path);
    if (statSync(full).isFile()) files[relative(dir, full)] = readFileSync(full).toString('base64');
  }
  return files;
}
