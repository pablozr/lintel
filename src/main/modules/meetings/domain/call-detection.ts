/** Um programa que o registro do Windows diz estar com o microfone agora (ADR-0045). */
export interface MicrophoneUse {
  /** O nome da chave: a família do pacote, ou `NonPackaged\C:#...#programa.exe`. */
  app: string;
  startedAt: number;
}

/** Quanto o microfone precisa ficar livre para o próximo uso contar como outra chamada. */
export const CALL_GRACE_MS = 30_000;

/** Um "em uso" mais velho que isto sobrou de uma queda do Windows, não é uma chamada. */
const STALE_MS = 12 * 3_600_000;

/** Segundos entre 1601, a origem do FILETIME do Windows, e 1970. */
const FILETIME_EPOCH_MS = 11_644_473_600_000n;

const MICROPHONE_KEY = /^HKEY_[^\r\n]*\\ConsentStore\\microphone(?:\\(.+))?$/i;
const TIME_VALUE = /^\s+(LastUsedTimeStart|LastUsedTimeStop)\s+REG_QWORD\s+0x([0-9a-f]{1,16})\s*$/i;

/**
 * Lê a saída de `reg query ... /s`: os nomes de chave e de valor não são traduzidos pelo Windows.
 * Devolve null quando nem a chave do microfone aparece, para uma falha não passar por silêncio.
 */
export function parseMicrophoneUse(output: string, now: number): MicrophoneUse[] | null {
  const entries = new Map<string, { start?: bigint; stop?: bigint }>();
  let current: { start?: bigint; stop?: bigint } | null = null;
  let found = false;
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('HKEY_')) {
      const key = MICROPHONE_KEY.exec(line.trimEnd());
      found ||= key !== null;
      current = null;
      if (key?.[1]) entries.set(key[1], (current = {}));
      continue;
    }
    const value = current && TIME_VALUE.exec(line);
    if (current && value) current[value[1]?.toLowerCase() === 'lastusedtimestart' ? 'start' : 'stop'] = BigInt(`0x${value[2]}`);
  }
  if (!found) return null;
  const inUse: MicrophoneUse[] = [];
  for (const [app, { start, stop }] of entries) {
    if (!start || stop !== 0n) continue;
    const startedAt = Number(start / 10_000n - FILETIME_EPOCH_MS);
    const age = now - startedAt;
    if (age <= STALE_MS && age >= -STALE_MS) inUse.push({ app, startedAt });
  }
  return inUse;
}

/** Famílias de pacote dos programas de chamada instalados pela loja. */
const PACKAGES = new Set(
  [
    'MSTeams_8wekyb3d8bbwe',
    'MicrosoftTeams_8wekyb3d8bbwe',
    '91750D7E.Slack_8she8kybcnzg4',
    '5319275A.WhatsAppDesktop_cv1g1gvanyjgm',
    'Mozilla.Firefox_n80bbvh6b1yt2',
    'Microsoft.MicrosoftEdge.Stable_8wekyb3d8bbwe',
  ].map((name) => name.toLowerCase()),
);

/** Executáveis: Teams, Zoom, Webex, Slack, Discord, WhatsApp e os navegadores, por causa do Meet. */
const EXECUTABLES = new Set([
  'ms-teams.exe',
  'teams.exe',
  'zoom.exe',
  'webex.exe',
  'webexhost.exe',
  'webexmta.exe',
  'ciscocollabhost.exe',
  'atmgr.exe',
  'slack.exe',
  'discord.exe',
  'discordptb.exe',
  'discordcanary.exe',
  'whatsapp.exe',
  'chrome.exe',
  'msedge.exe',
  'firefox.exe',
  'brave.exe',
  'opera.exe',
]);

/** Compara o nome inteiro do executável ou da família do pacote, nunca um trecho. */
export function isCallProgram(app: string): boolean {
  const name = app.toLowerCase();
  if (!name.startsWith('nonpackaged\\')) return PACKAGES.has(name);
  return EXECUTABLES.has(name.slice(name.lastIndexOf('#') + 1));
}

export interface CallState {
  /** O que já estava em uso na primeira leitura e não parou desde então. */
  before: readonly string[];
  inCall: boolean;
  /** Quando o microfone ficou livre pela última vez. */
  quietSince: number;
}

/**
 * Junta uma leitura ao estado anterior (null na primeira) e diz se uma chamada começou.
 * O que já estava em uso fica de fora, e por isso um programa preso "em uso" não esconde os outros.
 */
export function observeCalls(state: CallState | null, uses: readonly MicrophoneUse[], now: number): { state: CallState; started: boolean } {
  const apps = uses.map((u) => u.app).filter(isCallProgram);
  if (!state) return { state: { before: apps, inCall: false, quietSince: -Infinity }, started: false };
  const before = state.before.filter((app) => apps.includes(app));
  const inCall = apps.some((app) => !before.includes(app));
  // Se o relógio do Windows voltar, a carência não pode ficar no futuro e calar os avisos.
  const quietSince = Math.min(state.quietSince, now);
  // Terminar uma chamada, inclusive uma de antes, abre a carência.
  const ended = !inCall && (state.inCall || before.length < state.before.length);
  return {
    state: { before, inCall, quietSince: ended ? now : quietSince },
    started: inCall && !state.inCall && now - quietSince >= CALL_GRACE_MS,
  };
}
