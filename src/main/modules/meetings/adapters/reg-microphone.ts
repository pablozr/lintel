import { execFile } from 'node:child_process';
import { join } from 'node:path';
import type { MicrophoneUsageReader } from '../ports/call-detection';

const KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone';

/**
 * Lê o uso do microfone com o `reg.exe` do Windows, só consulta (ADR-0045). A saída vem na página de código
 * do console, que muda com o idioma: `latin1` guarda byte por byte, e o que se compara é ASCII.
 */
export function regMicrophoneReader(run: typeof execFile = execFile, platform = process.platform): MicrophoneUsageReader {
  // Caminho completo: um reg.exe posto na pasta atual ou no PATH não entra no lugar.
  const reg = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'reg.exe');
  return {
    read: (signal) =>
      new Promise((resolve, reject) => {
        if (platform !== 'win32') return reject(new Error('só no Windows'));
        run(
          reg,
          ['query', KEY, '/s'],
          { encoding: 'latin1', windowsHide: true, timeout: 5_000, maxBuffer: 4 * 1024 * 1024, signal },
          (error, stdout) => (error ? reject(error) : resolve(stdout)),
        );
      }),
  };
}
