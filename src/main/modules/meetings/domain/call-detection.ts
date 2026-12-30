/** O último uso do microfone por um programa, segundo o registro do Windows (ADR-0045). */
export interface MicrophoneUse {
  /** O nome da chave: a família do pacote, ou `NonPackaged\C:#...#programa.exe`. */
  app: string;
  startedAt: number;
  /** null: em uso agora. */
  stoppedAt: number | null;
}

/** Quanto o microfone precisa ficar livre para o próximo uso contar como outra chamada. */
export const CALL_GRACE_MS = 30_000;

/** Um "em uso" mais velho que isto sobrou de uma queda do Windows, não é uma chamada. */
const STALE_MS = 12 * 3_600_000;

/** Segundos entre 1601, a origem do FILETIME do Windows, e 1970. */
const FILETIME_EPOCH_MS = 11_644_473_600_000n;
const fromFiletime = (value: bigint) => Number(value / 10_000n - FILETIME_EPOCH_MS);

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
  const uses: MicrophoneUse[] = [];
  for (const [app, { start, stop }] of entries) {
    if (!start || stop === undefined) continue;
    const startedAt = fromFiletime(start);
    const stoppedAt = stop === 0n ? null : fromFiletime(stop);
    if (stoppedAt === null && Math.abs(now - startedAt) > STALE_MS) continue;
    uses.push({ app, startedAt, stoppedAt });
  }
  return uses;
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
  /** Quem estava com o microfone na última leitura. */
  busy: readonly string[];
  /** Quando cada programa soltou o microfone pela última vez. */
  freedAt: ReadonlyMap<string, number>;
  /** Quando a última chamada começou. */
  startedAt: number;
}

/**
 * Junta uma leitura ao estado anterior (null na primeira) e diz se uma chamada começou.
 * O estado é por programa: um Discord aberto ou preso "em uso" não cala o aviso do Teams.
 */
export function observeCalls(state: CallState | null, uses: readonly MicrophoneUse[], now: number): { state: CallState; started: boolean } {
  const known = uses.filter((u) => isCallProgram(u.app));
  const current = known.filter((u) => u.stoppedAt === null);
  const busy = current.map((u) => u.app);
  if (!state) return { state: { busy, freedAt: new Map(), startedAt: -Infinity }, started: false };
  // Se o relógio do Windows voltar, nenhuma hora guardada pode ficar no futuro e calar os avisos.
  const freedAt = new Map([...state.freedAt].map(([app, at]) => [app, Math.min(at, now)]));
  const lastStart = Math.min(state.startedAt, now);
  for (const app of state.busy) {
    if (!busy.includes(app)) freedAt.set(app, Math.min(known.find((u) => u.app === app)?.stoppedAt ?? now, now));
  }
  // Uma piscada que coube entre duas leituras também renova a carência, se continua a chamada anterior. Um uso
  // novo que ninguém viu não avisou, então não pode calar o próximo. Hora no futuro é relógio atrasado.
  for (const { app, startedAt, stoppedAt } of known) {
    const at = freedAt.get(app);
    if (at === undefined || stoppedAt === null || stoppedAt > now || startedAt - at >= CALL_GRACE_MS) continue;
    freedAt.set(app, Math.max(at, stoppedAt));
  }
  const fresh = current.filter((u) => !state.busy.includes(u.app) && u.startedAt - (freedAt.get(u.app) ?? -Infinity) >= CALL_GRACE_MS);
  // Um programa pode abrir o microfone por mais de um processo, em leituras seguidas.
  const starts = fresh.map((u) => Math.min(u.startedAt, now)).filter((at) => at - lastStart >= CALL_GRACE_MS);
  const started = starts.length > 0;
  return { state: { busy, freedAt, startedAt: started ? Math.min(...starts) : lastStart }, started };
}
