import { describe, expect, it } from 'vitest';
import { formatClock, meetingFolder, notesMarkdown, parseNotesMarkdown, tracksFor } from './meeting';
import { dataBytesFromFileSize, durationSec, headerDataBytes, wavHeader } from './wav';

describe('wav', () => {
  it('cabeçalho PCM 16 bits mono a 16 kHz', () => {
    const header = wavHeader(32_000);
    const view = new DataView(header.buffer);
    expect(new TextDecoder().decode(header.slice(0, 4))).toBe('RIFF');
    expect(view.getUint32(4, true)).toBe(36 + 32_000);
    expect(view.getUint16(22, true)).toBe(1);
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(headerDataBytes(header)).toBe(32_000);
    expect(durationSec(32_000)).toBe(1);
  });

  it('o tamanho do áudio vem do arquivo, sem amostra pela metade', () => {
    expect(dataBytesFromFileSize(44 + 1001)).toBe(1000);
    expect(dataBytesFromFileSize(20)).toBe(0);
  });
});

describe('reunião', () => {
  it('pasta pela hora local, com sufixo se já existe', () => {
    const start = new Date(2026, 11, 17, 9, 5);
    expect(meetingFolder(start, [])).toBe('2026-12-17-0905');
    expect(meetingFolder(start, ['2026-12-17-0905', '2026-12-17-0905-2'])).toBe('2026-12-17-0905-3');
  });

  it('presencial grava só o microfone', () => {
    expect(tracksFor('presencial')).toEqual(['mic']);
    expect(tracksFor('hibrida')).toEqual(['mic', 'sistema']);
  });

  it('notas com o tempo da gravação, sem linhas vazias', () => {
    expect(formatClock(75)).toBe('01:15');
    expect(formatClock(3725)).toBe('1:02:05');
    const md = notesMarkdown('2026-12-17-0905', [
      { at: 12, text: 'prazo é março' },
      { at: 30, text: '  ' },
      { at: 3700, text: 'PIX no checkout ' },
    ]);
    expect(md).toBe('# Notas da reunião 2026-12-17-0905\n\n- `00:12` prazo é março\n- `1:01:40` PIX no checkout\n');
    expect(parseNotesMarkdown(md)).toEqual([
      { at: 12, text: 'prazo é março' },
      { at: 3700, text: 'PIX no checkout' },
    ]);
    // Linha editada pelo usuário sem o tempo fica de fora; CRLF do Bloco de Notas passa.
    expect(parseNotesMarkdown('- sem tempo\r\n* `02:05` outra\r\n')).toEqual([{ at: 125, text: 'outra' }]);
  });
});
