import { SAMPLE_RATE } from '../../../../shared/contracts';

/** Os tipos que o seletor oferece. O conteúdo é o que decide: a extensão pode mentir (ADR-0046). */
export const RECORDING_EXTENSIONS = ['mp3', 'wav', 'm4a', 'mp4', 'webm', 'ogg', 'flac'];
/** 8 horas: cerca de 920 MB de WAV. A memória foi medida até 2 h (ADR-0046). */
export const MAX_RECORDING_SECONDS = 8 * 60 * 60;
/** A folga de disco além do próprio WAV. */
export const DISK_MARGIN_BYTES = 200 * 1024 * 1024;
const BYTES_PER_SECOND = SAMPLE_RATE * 2;

const MESSAGES = {
  formato: 'Não reconheci este arquivo como áudio ou vídeo. Escolha um mp3, wav, m4a, mp4, webm, ogg ou flac.',
  'sem-audio': 'Este arquivo não tem trilha de áudio. Escolha outro.',
  codec: 'Não sei abrir o áudio deste arquivo (codec não suportado, ou arquivo protegido). Converta para mp3 ou wav e importe de novo.',
  corrompido: 'Este arquivo está danificado ou incompleto. Gere ou baixe o arquivo de novo.',
  longo: 'A gravação passa de 8 horas. Divida o arquivo em partes e importe uma de cada vez.',
  vazio: 'Não achei nenhum som para importar neste arquivo. Se ele toca em outro programa, converta para mp3 ou wav e importe de novo.',
  arquivo: 'Não consegui ler ou gravar o áudio. O arquivo pode ter sido movido, apagado, ou estar aberto em outro programa: confira e tente de novo.',
  disco: 'Sem espaço em disco para o áudio. Libere espaço no disco do projeto e importe de novo.',
} as const;

export type RecordingFailure = keyof typeof MESSAGES;

export function recordingError(code: string): Error {
  return new Error(Object.hasOwn(MESSAGES, code) ? MESSAGES[code as RecordingFailure] : MESSAGES.corrompido);
}

/**
 * Um erro do sistema (arquivo sumido, preso, sem permissão) vira mensagem própria, porque o original
 * traz o caminho do arquivo. Os outros erros passam como estão.
 */
export function readableError(error: unknown): unknown {
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code !== 'string' || !/^(E[A-Z0-9]+|UNKNOWN)$/.test(code)) return error;
  console.error(error);
  return recordingError(code === 'ENOSPC' ? 'disco' : 'arquivo');
}

/** Espaço que o WAV de `seconds` segundos pede, com folga. */
export function bytesNeeded(seconds: number): number {
  return Math.ceil(seconds * BYTES_PER_SECOND) + DISK_MARGIN_BYTES;
}

/**
 * Um arquivo cortado decodifica só o começo sem dar erro: se saiu bem menos do que o cabeçalho diz,
 * é recusado. A folga cobre o enchimento do codificador e a duração arredondada.
 */
export function incomplete(metadataSeconds: number | null, decodedSeconds: number): boolean {
  return metadataSeconds !== null && decodedSeconds < metadataSeconds - Math.max(2, metadataSeconds * 0.01);
}
