import type { LoginCommand, ProviderId } from '../../../../shared/contracts';

/**
 * O que rodar no terminal para instalar e logar, pelos dois caminhos da ADR-0022.
 * O app nunca faz o login nem guarda a chave: só mostra o comando.
 */
export const LOGIN_COMMANDS: Record<ProviderId, LoginCommand[]> = {
  claude: [
    { label: 'Instalar', command: 'npm install -g @anthropic-ai/claude-code' },
    { label: 'Entrar com a assinatura', command: 'claude auth login' },
    { label: 'Ou usar uma chave de API (reabra o Lintel depois)', command: 'setx ANTHROPIC_API_KEY "sua-chave"' },
  ],
  codex: [
    { label: 'Instalar', command: 'npm install -g @openai/codex' },
    { label: 'Entrar com a assinatura do ChatGPT', command: 'codex login' },
    { label: 'Ou usar uma chave de API', command: '$env:OPENAI_API_KEY | codex login --with-api-key' },
  ],
  opencode: [
    { label: 'Instalar', command: 'npm install -g @opencode/cli' },
    { label: 'Entrar num provedor (assinatura ou chave)', command: 'opencode auth login' },
  ],
};
