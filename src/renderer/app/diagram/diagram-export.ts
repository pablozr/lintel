import type { DiagramFormat } from '../../../shared/contracts';
import { DIAGRAM_CSS, LIGHT } from './diagram-style';

const NS = 'http://www.w3.org/2000/svg';
/** A imagem sai em 2× (ADR-0012); um diagrama pequeno cresce até encher um slide. */
const PNG_SCALE = 2;
const SLIDE_WIDTH = 1920;
/** Acima disso o Chromium não garante o canvas. */
const MAX_SIDE = 12_000;

/** O diagrama da tela num arquivo que se abre sozinho, sempre com as cores do tema claro. */
export async function exportData(svg: SVGSVGElement, format: DiagramFormat): Promise<string | Uint8Array> {
  const text = standalone(svg, await interFont());
  return format === 'png' ? png(text, svg.viewBox.baseVal) : text;
}

function standalone(svg: SVGSVGElement, font: string): string {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const { width, height } = svg.viewBox.baseVal;
  // Fora o que é da tela: marcas do Angular, foco, escolha e zoom.
  const comments = document.createTreeWalker(copy, NodeFilter.SHOW_COMMENT);
  const drop: Node[] = [];
  while (comments.nextNode()) drop.push(comments.currentNode);
  drop.push(...copy.querySelectorAll('.so-tela'));
  drop.forEach((n) => n.parentNode?.removeChild(n));
  for (const el of [copy, ...copy.querySelectorAll('*')]) {
    for (const { name } of [...el.attributes])
      if (/^(_ng|ng-|data-|aria-pressed|aria-keyshortcuts|tabindex|role)/.test(name)) el.removeAttribute(name);
    el.classList.remove('escolhido', 'apagada', 'ligada');
  }
  copy.setAttribute('width', String(width));
  copy.setAttribute('height', String(height));
  copy.setAttribute('role', 'img');
  copy.setAttribute('font-family', "'Inter Variable', Inter, 'Segoe UI', sans-serif");
  const style = document.createElementNS(NS, 'style');
  style.textContent = font + DIAGRAM_CSS.replace(/var\((--[\w-]+)\)/g, (_, name: string) => LIGHT[name] ?? '#000');
  const paper = document.createElementNS(NS, 'rect');
  paper.setAttribute('width', String(width));
  paper.setAttribute('height', String(height));
  paper.setAttribute('fill', LIGHT['--surface']!);
  copy.prepend(style, paper);
  return new XMLSerializer().serializeToString(copy);
}

/** A Inter do app dentro do arquivo: um SVG aberto fora daqui não enxerga a fonte da página. */
async function interFont(): Promise<string> {
  const rule = [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules].map((r) => ({ r, base: sheet.href ?? document.baseURI })))
    .find(
      ({ r }) =>
        r instanceof CSSFontFaceRule &&
        r.style.getPropertyValue('font-family').includes('Inter') &&
        r.style.getPropertyValue('font-style') !== 'italic' &&
        /U\+0+-0*FF/i.test(r.style.getPropertyValue('unicode-range')),
    );
  const url = rule && /url\("?([^")]+)"?\)/.exec((rule.r as CSSFontFaceRule).style.getPropertyValue('src'))?.[1];
  if (!url) return '';
  const response = await fetch(new URL(url, rule.base));
  if (!response.ok) return '';
  const data = await dataUrl(new Blob([await response.arrayBuffer()], { type: 'font/woff2' }));
  return `@font-face { font-family: 'Inter Variable'; font-weight: 100 900; src: url(${data}) format('woff2'); }\n`;
}

async function png(svg: string, size: { width: number; height: number }): Promise<Uint8Array> {
  const image = new Image();
  image.src = await dataUrl(new Blob([svg], { type: 'image/svg+xml' }));
  await image.decode();
  const scale = Math.min(
    Math.max(PNG_SCALE, SLIDE_WIDTH / size.width),
    MAX_SIDE / Math.max(size.width, size.height),
  );
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(size.width * scale);
  canvas.height = Math.round(size.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Não foi possível gerar a imagem do diagrama.');
  return new Uint8Array(await blob.arrayBuffer());
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error('Falha ao ler a imagem.'));
    reader.readAsDataURL(blob);
  });
}
