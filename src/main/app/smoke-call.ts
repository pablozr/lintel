import type { BrowserWindow } from 'electron';
import { smokeUi } from './smoke-ui';

const ROOT = 'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';

/** O registro falso: quem está com o microfone, quantas consultas houve e o que foi avisado. */
let usingSince: number | null = null;
let reads = 0;
const notices: string[] = [];

export const smokeCalls = {
  intervalMs: 100,
  notify: (title: string, body: string) => void notices.push(`${title}: ${body}`),
  microphone: {
    read: async () => {
      reads++;
      if (usingSince === null) return `${ROOT}\r\n`;
      const start = ((BigInt(usingSince) + 11_644_473_600_000n) * 10_000n).toString(16);
      return `${ROOT}\r\n${ROOT}\\MSTeams_8wekyb3d8bbwe\r\n    LastUsedTimeStart    REG_QWORD    0x${start}\r\n    LastUsedTimeStop    REG_QWORD    0x0\r\n`;
    },
  },
};

/** Liga o aviso pelas configurações, entra numa chamada falsa, pisca o microfone e desliga (ADR-0045). */
export async function callThroughUi(
  win: BrowserWindow,
  js: <T>(code: string) => Promise<T>,
  waitForInRenderer: string,
  report: Record<string, unknown>,
  checks: Record<string, boolean>,
): Promise<void> {
  const { shot, click } = smokeUi(win, js, waitForInRenderer);
  const toggle = '[data-testid="detect-calls-toggle"]';
  const checked = (value: boolean) => js(`(${waitForInRenderer})('${toggle}[aria-checked="${value}"]').then(() => true)`);
  /** Espera passar por `count` consultas depois desta. */
  const polls = async (count: number) => {
    const target = reads + count;
    for (let i = 0; reads < target; i++) {
      if (i > 100) throw new Error(`esperava ${count} consultas ao microfone, houve ${reads}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  };

  await click('[data-testid="open-settings"]');
  await checked(false);
  await new Promise((resolve) => setTimeout(resolve, 500));
  checks['desligadoNaoConsulta'] = reads === 0;
  await click(toggle);
  await checked(true);
  await click('[data-secao="reunioes"]');
  await shot('chamada-ligado', toggle);
  await polls(3);
  checks['semChamadaSemAviso'] = notices.length === 0;

  usingSince = Date.now();
  await polls(3);
  usingSince = null;
  await polls(3);
  usingSince = Date.now();
  await polls(3);
  report['avisos'] = notices;
  checks['umAvisoSo'] = notices.length === 1 && notices[0] === 'Lintel: Parece que você entrou numa reunião. Gravar?';

  await click(toggle);
  await checked(false);
  const stopped = reads;
  await new Promise((resolve) => setTimeout(resolve, 500));
  checks['desligouParaDeConsultar'] = reads === stopped;
}
