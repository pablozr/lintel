import type { LoginCommand, ModelOption, ProviderId } from '../../../../shared/contracts';

/**
 * O que rodar no terminal para instalar e logar, pelos dois caminhos da ADR-0022.
 * O app nunca faz o login nem guarda a chave: só mostra o comando.
 * O winget já vem no Windows 11 e põe o programa no PATH; o npm pediria o Node, que uma máquina limpa não tem.
 */
export const LOGIN_COMMANDS: Record<ProviderId, LoginCommand[]> = {
  claude: [
    { label: 'Instalar', command: 'winget install -e --id Anthropic.ClaudeCode' },
    { label: 'Entrar com a assinatura', command: 'claude auth login' },
    { label: 'Ou usar uma chave de API (reabra o Lintel depois)', command: 'setx ANTHROPIC_API_KEY "sua-chave"' },
  ],
  codex: [
    { label: 'Instalar', command: 'winget install -e --id OpenAI.Codex' },
    { label: 'Entrar com a assinatura do ChatGPT', command: 'codex login' },
    { label: 'Ou usar uma chave de API', command: '$env:OPENAI_API_KEY | codex login --with-api-key' },
  ],
  opencode: [
    { label: 'Instalar', command: 'winget install -e --id Anomaly.OpenCode' },
    { label: 'Entrar num provedor (assinatura ou chave)', command: 'opencode auth login' },
  ],
};

/** O modelo que o CLI usa quando a execução não escolhe um. Vem primeiro em toda lista. */
export const CLI_DEFAULT_MODEL: ModelOption = {
  id: null,
  label: 'Padrão',
  description: 'O modelo configurado no próprio CLI.',
  efforts: [],
};

/** Por quanto tempo a lista de modelos de um CLI vale antes de perguntar de novo. */
export const MODELS_TTL_MS = 10 * 60_000;
