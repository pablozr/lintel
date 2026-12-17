import type { ChatMessage, ProviderId } from '../../../../shared/contracts';

/** Quanto da conversa entra no repasse. O resto fica nos arquivos da etapa, que vão listados. */
const MAX_MESSAGES = 20;
const MAX_CHARS_PER_MESSAGE = 1500;

const roleLabel: Record<ChatMessage['role'], string> = {
  voce: 'Pessoa',
  agente: 'Agente',
  sistema: 'App',
  erro: 'Erro',
};

export interface HandoffInput {
  /** O provedor da sessão anterior, se houve uma. */
  from: ProviderId | null;
  /** A conversa até aqui, sem o pedido novo. */
  history: readonly ChatMessage[];
  /** Arquivos da etapa, relativos à pasta do projeto. */
  stageFiles: readonly string[];
  request: string;
}

/**
 * Primeira mensagem da sessão nova quando a thread troca de provedor.
 * As sessões dos provedores não são compatíveis, então o app repassa a conversa,
 * os arquivos da etapa e o último pedido.
 */
export function buildHandoff(input: HandoffInput): string {
  const recent = input.history.slice(-MAX_MESSAGES);
  const skipped = input.history.length - recent.length;
  const lines = [
    `Esta conversa começou em outro provedor${input.from ? ` (${input.from})` : ''} e continua com você.`,
    'Use o resumo e os arquivos abaixo como contexto e responda ao último pedido.',
    '',
    '## Conversa até aqui',
    ...(skipped > 0 ? [`(${skipped} mensagens mais antigas omitidas)`] : []),
    ...recent.map((message) => `- ${roleLabel[message.role]}: ${clip(message.text)}`),
    '',
    '## Arquivos da etapa',
    ...(input.stageFiles.length ? input.stageFiles.map((file) => `- ${file}`) : ['(nenhum ainda)']),
    '',
    '## Último pedido',
    input.request,
  ];
  return lines.join('\n');
}

function clip(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > MAX_CHARS_PER_MESSAGE ? `${flat.slice(0, MAX_CHARS_PER_MESSAGE)}…` : flat;
}
