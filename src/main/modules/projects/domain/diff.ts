import type { DiffFile, DiffLine } from '../../../../shared/contracts';
import { fenceAfter } from '../../../../shared/markdown';

const HUNK = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/;

/**
 * O diff unificado do git (`git diff`) em arquivos e linhas, com os caminhos relativos a `folder`.
 * Entre dois blocos, e antes do primeiro quando ele não começa no topo, entra um `salto`.
 */
export function parseUnifiedDiff(text: string, folder: string): DiffFile[] {
  const files: DiffFile[] = [];
  let file: DiffFile | null = null;
  let oldPath: string | null = null;
  let inHunk = false;
  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
    if (line.startsWith('diff --git ')) {
      file = { path: '', change: 'mudou', lines: [] };
      files.push(file);
      oldPath = null;
      inHunk = false;
      continue;
    }
    if (!file) continue;
    if (!inHunk) {
      if (line.startsWith('new file mode')) file.change = 'novo';
      else if (line.startsWith('deleted file mode')) file.change = 'apagado';
      else if (line.startsWith('--- ')) oldPath = filePath(line.slice(4));
      else if (line.startsWith('+++ ')) file.path = relativeTo(filePath(line.slice(4)) ?? oldPath ?? '', folder);
    }
    const hunk = HUNK.exec(line);
    if (hunk) {
      if (!file.path && oldPath) file.path = relativeTo(oldPath, folder);
      if (file.lines.length || Number(hunk[2]) > 1 || Number(hunk[1]) > 1) file.lines.push({ kind: 'salto', text: '' });
      inHunk = true;
      continue;
    }
    if (!inHunk) continue;
    const kind: DiffLine['kind'] | null =
      line.startsWith('+') ? 'entrou' : line.startsWith('-') ? 'saiu' : line.startsWith(' ') ? 'igual' : null;
    if (kind) file.lines.push({ kind, text: line.slice(1) });
  }
  return files.filter((f) => f.path && f.lines.length);
}

/** As linhas sem mudança que ficam em volta de cada mudança, como no git. */
const CONTEXT = 3;

/** Tira do diff do arquivo inteiro o que está longe das mudanças. O `salto` que fica diz se ali havia uma cerca de código aberta. */
export function trimContext(files: readonly DiffFile[]): DiffFile[] {
  return files.map((file) => {
    const near = new Set<number>();
    file.lines.forEach(({ kind }, i) => {
      if (kind !== 'igual') for (let at = i - CONTEXT; at <= i + CONTEXT; at++) near.add(at);
    });
    const fences: NonNullable<DiffLine['fences']> = { entrou: null, saiu: null };
    const lines: DiffLine[] = [];
    file.lines.forEach((line, i) => {
      if (near.has(i)) {
        if (i && !near.has(i - 1)) lines.push({ kind: 'salto', text: '', ...((fences.entrou || fences.saiu) && { fences: { ...fences } }) });
        lines.push(line);
      }
      for (const side of ['entrou', 'saiu'] as const) if (line.kind === side || line.kind === 'igual') fences[side] = fenceAfter(fences[side], line.text);
    });
    return { ...file, lines };
  });
}

/** `a/requisitos/x.md` vira `requisitos/x.md`; `/dev/null` vira null. O git põe um tab no fim de caminho com espaço. */
function filePath(value: string): string | null {
  const path = value.replace(/\t$/, '');
  if (path === '/dev/null') return null;
  return path.replace(/^[ab]\//, '');
}

function relativeTo(path: string, folder: string): string {
  return path.startsWith(`${folder}/`) ? path.slice(folder.length + 1) : path;
}
