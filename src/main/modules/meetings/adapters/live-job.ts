import type { Track } from '../../../../shared/contracts';
import type { LiveEvent } from '../domain/live-lines';

/** O que o main manda ao processo do ao vivo: primeiro o `open`, depois os pedaços na ordem. */
export type LiveJob = { type: 'open'; dir: string; tracks: readonly Track[] } | { type: 'audio'; track: Track; pcm: Int16Array };

/** Uma resposta por pedaço, mesmo sem nada ouvido: é por ela que o main sabe se o processo acompanha. */
export type LiveMessage = { type: 'heard'; track: Track; samples: number; events: LiveEvent[] } | { type: 'error'; error: string };
