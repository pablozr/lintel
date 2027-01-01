/**
 * O estilo do diagrama (DESIGN.md, "Diagrama"), um só para a tela e para a exportação. Na tela as
 * variáveis seguem o tema; na exportação viram as cores do tema claro. Por isso não há `font`
 * abreviado nem seletor que outro programa de SVG não entenda.
 */
export const DIAGRAM_CSS = `
.grupo rect { fill: var(--surface); stroke: var(--border); stroke-width: 1; }
.titulo rect { fill: var(--surface); }
.titulo text { fill: var(--text-muted); font-size: 13px; font-weight: 600; }
.seta path { fill: none; stroke: var(--border-strong); stroke-width: 1.25; }
.seta .ponta { fill: var(--border-strong); stroke: none; }
.rotulo rect { fill: var(--surface); }
.rotulo text { fill: var(--text-muted); font-size: 13px; font-weight: 400; text-anchor: middle; }
.no .caixa { fill: var(--raised); stroke: var(--border); stroke-width: 1; }
.no.external .caixa { fill: none; stroke: var(--border-strong); stroke-dasharray: 3 4; }
.no .ladrilho { fill: var(--kind-service); }
.no.client .ladrilho { fill: var(--kind-client); }
.no.db .ladrilho { fill: var(--kind-db); }
.no.queue .ladrilho { fill: var(--kind-queue); }
.no.external .ladrilho { fill: none; }
.no text { fill: var(--text); font-size: 13px; font-weight: 550; }
.no .detalhe { fill: var(--text-muted); font-size: 13px; font-weight: 400; }
.no .simbolo { fill: none; stroke: var(--kind-service-ink); stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.no.client .simbolo { stroke: var(--kind-client-ink); }
.no.db .simbolo { stroke: var(--kind-db-ink); }
.no.queue .simbolo { stroke: var(--kind-queue-ink); }
.no.cartao text { font-weight: 600; }
.no.cartao .conta { fill: var(--text-subtle); font-size: 13px; font-weight: 400; text-anchor: end; }
.no .risca { fill: none; stroke: var(--border); stroke-width: 1; }
.no.cartao .item text { fill: var(--text-muted); font-size: 13px; font-weight: 450; }
.no.cartao .mais { fill: var(--text-subtle); font-size: 13px; font-weight: 400; }
.no .item.client .simbolo { stroke: var(--kind-client-ink); }
.no .item.db .simbolo { stroke: var(--kind-db-ink); }
.no .item.queue .simbolo { stroke: var(--kind-queue-ink); }
.no.contexto .caixa { fill: var(--canvas); }
.no.contexto text { fill: var(--text-muted); font-weight: 450; }
.nota { fill: var(--text-muted); font-size: 12px; }
.no.contexto .ladrilho, .no.contexto .simbolo { opacity: 0.6; }
.no.chokepoint .caixa { stroke: var(--warning); stroke-width: 1.5; }
.no.contexto.chokepoint .caixa { stroke: var(--border); stroke-width: 1; }
.no .aviso { fill: none; stroke: var(--warning); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
`;

/** As cores do tema claro de `styles.css`: a imagem exportada é a mesma nos dois temas do app. */
export const LIGHT: Record<string, string> = {
  '--canvas': '#f5f4f0',
  '--surface': '#fdfcfa',
  '--raised': '#ffffff',
  '--border': '#dedbd3',
  '--border-strong': '#8e8a82',
  '--text': '#1b1a17',
  '--text-muted': '#57534c',
  '--text-subtle': '#67635b',
  '--warning': '#8e5c0c',
  '--kind-service': '#eceae4',
  '--kind-service-ink': '#57534c',
  '--kind-client': '#e0e8f1',
  '--kind-client-ink': '#3b5d85',
  '--kind-db': '#e8e3f1',
  '--kind-db-ink': '#63508c',
  '--kind-queue': '#f4e3dc',
  '--kind-queue-ink': '#98503a',
};
