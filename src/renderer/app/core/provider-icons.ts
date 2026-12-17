import type { ProviderId } from '../../../shared/contracts';

/**
 * Marcas dos provedores, em caminhos de preenchimento num viewBox de 24. Claude Code e OpenCode vêm do
 * Simple Icons (CC0). A OpenAI pediu para sair do Simple Icons, então o Codex usa um prompt neutro.
 */
export const providerIcons: Record<ProviderId, { path: string; color: string }> = {
  claude: { path: 'M21 10.5h3v3h-3v3h-1.5v3H18v-3h-1.5v3H15v-3H9v3H7.5v-3H6v3H4.5v-3H3v-3H0v-3h3v-6h18Zm-15 0h1.5v-3H6Zm10.5 0H18v-3h-1.5z', color: '#D97757' },
  codex: { path: 'M3.6 6.2 5 4.8l7.2 7.2L5 19.2l-1.4-1.4 5.8-5.8ZM12 17.5h8.4v2H12Z', color: 'currentColor' },
  opencode: { path: 'M22 24H2V0h20zM17 4.8H7v14.4h10z', color: 'currentColor' },
};
