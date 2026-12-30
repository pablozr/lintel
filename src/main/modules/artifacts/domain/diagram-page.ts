/** A página do PDF do diagrama: A4 deitada, com o SVG inteiro dentro dela. */
export function diagramHtml(projectName: string, svg: string, view = ''): string {
  const escape = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const title = escape(projectName);
  const heading = view ? `${title}: ${escape(view)}` : title;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${title}</title><style>
@page { size: A4 landscape; margin: 12mm; }
html, body { margin: 0; }
body { font-family: 'Segoe UI', sans-serif; color: #1a1a1a; }
h1 { font-size: 13pt; font-weight: 600; margin: 0 0 6mm; }
svg { display: block; margin: 0 auto; max-width: 273mm; max-height: 168mm; width: 100%; height: auto; }
</style></head><body><h1>Arquitetura de ${heading}</h1>${svg}</body></html>`;
}
