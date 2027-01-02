import type { FileHandle } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MeetingMeta } from '../domain/meeting';
import { headerDataBytes } from '../domain/wav';
import { FsMeetingFiles } from './fs-meeting-files';

const open = vi.hoisted(() => vi.fn());
const disk = vi.hoisted(() => ({ full: false, locked: false, busyUntil: 0, brokenTarget: false, direct: 0, copyError: '', copyReads: 0 }));
vi.mock('node:fs/promises', async (original) => {
  const real = await original<typeof import('node:fs/promises')>();
  return {
    ...real,
    mkdir: vi.fn(),
    open,
    // Com o disco cheio, abrir para escrever já esvaziou o arquivo.
    writeFile: async (path: string, text: string, options?: { flag?: string | number }) => {
      if (path.endsWith('meta.yaml')) {
        disk.direct++;
        if (disk.brokenTarget) {
          await real.writeFile(path, text.slice(0, 10), { flag: options?.flag });
          throw new Error('falhou no meio');
        }
      }
      await real.writeFile(path, disk.full ? '' : text, { flag: options?.flag });
      if (disk.full) throw new Error('disco cheio');
    },
    readFile: async (path: string, encoding: BufferEncoding) => {
      if (path.endsWith('.lintel-tmp')) {
        disk.copyReads++;
        if (disk.copyError) throw Object.assign(new Error('cópia presa'), { code: disk.copyError });
      }
      return real.readFile(path, encoding);
    },
    rename: async (from: string, to: string) => {
      if (disk.locked) throw new Error('arquivo em uso');
      if (Date.now() < disk.busyUntil) throw Object.assign(new Error('antivírus'), { code: 'EBUSY' });
      await real.rename(from, to);
    },
  };
});

const handle = { write: vi.fn(), truncate: vi.fn(async () => undefined), sync: vi.fn(), close: vi.fn() };
beforeEach(() => {
  for (const fn of Object.values(handle)) fn.mockReset().mockResolvedValue(undefined);
  handle.write.mockImplementation(async (_data: Uint8Array, _from: number, length: number) => ({ bytesWritten: length }));
  open.mockReset().mockResolvedValue(handle as unknown as FileHandle);
});

it('a trilha que abre mas não aceita o cabeçalho é fechada, e o erro é o da escrita', async () => {
  handle.write.mockRejectedValue(new Error('disco cheio'));
  handle.close.mockRejectedValue(new Error('não fechou'));
  await expect(new FsMeetingFiles().openTrack('mic.wav')).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});

it('a trilha é fechada mesmo se o disco recusar a descarga final', async () => {
  const track = await new FsMeetingFiles().openTrack('mic.wav');
  handle.sync.mockRejectedValue(new Error('disco cheio'));
  await expect(track.close()).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});

it('a descarga e o fechamento falham juntos: o erro é o da descarga, que é a causa', async () => {
  const track = await new FsMeetingFiles().openTrack('mic.wav');
  handle.sync.mockRejectedValue(new Error('disco cheio'));
  handle.close.mockRejectedValue(new Error('não fechou'));
  await expect(track.close()).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});

it('a ficha que não coube no disco deixa a anterior inteira, e a presa por outro programa é gravada', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-ficha-'));
  const files = new FsMeetingFiles();
  const meta: MeetingMeta = {
    id: 'a', mode: 'online', headphones: true, micLabel: '', startedAt: '2026-12-17T14:30:00.000Z', endedAt: null, durationSec: 0, interrupted: false,
  };
  const ended = { ...meta, endedAt: '2026-12-17T15:30:00.000Z', durationSec: 3600 };
  try {
    await files.writeMeta(dir, meta);
    disk.full = true;
    await expect(files.writeMeta(dir, ended)).rejects.toThrow('disco cheio');
    disk.full = false;
    expect(await files.readMeta(dir)).toEqual(meta);
    disk.locked = true;
    await files.writeMeta(dir, ended);
    expect(await files.readMeta(dir)).toEqual(ended);
    expect(readdirSync(dir)).toEqual(['meta.yaml']);
  } finally {
    Object.assign(disk, { full: false, locked: false });
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('ficha presa por outro programa', () => {
  const meta: MeetingMeta = {
    id: 'a', mode: 'online', headphones: true, micLabel: 'USB', startedAt: '2026-12-17T14:30:00.000Z', endedAt: null, durationSec: 0, interrupted: false,
  };
  const ended = { ...meta, endedAt: '2026-12-17T15:30:00.000Z', durationSec: 3600 };
  const files = new FsMeetingFiles();
  let dir: string;
  const file = () => join(dir, 'meta.yaml');

  beforeEach(async () => {
    dir = mkdtempSync(join(tmpdir(), 'lintel-ficha-'));
    await files.writeMeta(dir, meta);
    disk.direct = 0;
  });
  afterEach(() => {
    Object.assign(disk, { full: false, locked: false, busyUntil: 0, brokenTarget: false, copyError: '' });
    rmSync(dir, { recursive: true, force: true });
  });

  it('a escrita direta que falha no meio não esvazia a ficha boa nem apaga a cópia completa', async () => {
    Object.assign(disk, { locked: true, brokenTarget: true });
    await expect(files.writeMeta(dir, ended)).rejects.toThrow('falhou no meio');
    expect(await files.readMeta(dir)).toEqual(meta);

    // Uma segunda falha, agora já ao escrever a cópia, não pode levar a que ficou boa.
    Object.assign(disk, { brokenTarget: false, full: true });
    await expect(files.writeMeta(dir, ended)).rejects.toThrow('disco cheio');
    writeFileSync(file(), '');
    expect(await files.lostMeta(dir)).toEqual(ended);

    Object.assign(disk, { locked: false, full: false });
    await files.writeMeta(dir, ended);
    expect(readdirSync(dir)).toEqual(['meta.yaml']);
  });

  it('a escrita direta que para em qualquer byte não passa por ficha boa, e a cópia a refaz', async () => {
    const before = readFileSync(file(), 'utf8');
    await files.writeMeta(dir, ended);
    const after = readFileSync(file(), 'utf8');
    writeFileSync(`${file()}.x.lintel-tmp`, after);
    const passed: string[] = [];
    // Faltar só a última quebra de linha não é corte.
    for (let n = after.indexOf('endedAt: ') + 10; n < after.length - 1; n++) {
      // O que já estava no arquivo fica depois do que foi escrito.
      const text = after.slice(0, n) + before.slice(n);
      writeFileSync(file(), text);
      if ((await files.readMeta(dir)) || (await files.lostMeta(dir))?.durationSec !== 3600) passed.push(text);
    }
    expect(passed).toEqual([]);
  });

  it.each(['EBUSY', 'ENOENT'])('a cópia que dá %s não derruba a ficha boa', async (code) => {
    // Com comentário, a ficha não é dispensada da conferência.
    const text = `${readFileSync(file(), 'utf8')}# conferida\n`;
    writeFileSync(file(), text);
    writeFileSync(`${file()}.x.lintel-tmp`, text);
    disk.copyError = code;
    expect(await files.readMeta(dir)).toEqual(meta);
    expect(await files.lostMeta(dir)).toBeNull();
  });

  it('a ficha perdida com a cópia presa não é refeita sem ela', async () => {
    writeFileSync(`${file()}.x.lintel-tmp`, readFileSync(file(), 'utf8'));
    disk.copyError = 'EBUSY';
    for (const text of ['', 'id: a\nmode: online\n', 'id: a\nstartedAt: 2026-12-17T14:30:00.000Z\nendedAt: 2026-12']) {
      writeFileSync(file(), text);
      await expect(files.lostMeta(dir)).rejects.toThrow('cópia presa');
    }
  });

  it.each(['USB', 'Microfone: USB "2"'])('ler enquanto a ficha é trocada nunca a dá como ausente (%s)', async (micLabel) => {
    await files.writeMeta(dir, { ...ended, micLabel });
    let writing = true;
    const writes = (async () => {
      for (let i = 0; i < 60; i++) await files.writeMeta(dir, { ...ended, micLabel, speakers: { mic: i + 1 } });
      writing = false;
    })();
    let reads = 0;
    let missing = 0;
    while (writing) {
      reads++;
      if (!(await files.readMeta(dir))) missing++;
    }
    await writes;
    expect(reads).toBeGreaterThan(0);
    expect(missing).toBe(0);
  });

  it.each([ended, { ...ended, speakers: { mic: 2 } }])('igual à cópia, só sem a última quebra de linha, a ficha vale', async (whole) => {
    await files.writeMeta(dir, whole);
    const text = readFileSync(file(), 'utf8');
    writeFileSync(`${file()}.x.lintel-tmp`, text);
    writeFileSync(file(), text.trimEnd());
    expect(await files.readMeta(dir)).toEqual(whole);
    expect(await files.lostMeta(dir)).toBeNull();
  });

  it('a ficha que chega à última linha não precisa da cópia', async () => {
    await files.writeMeta(dir, { ...ended, micLabel: 'Microfone: USB' });
    writeFileSync(`${file()}.x.lintel-tmp`, readFileSync(file(), 'utf8'));
    disk.copyReads = 0;
    await files.readMeta(dir);
    expect(disk.copyReads).toBe(0);
  });

  it('a escrita direta não deixa sobra de uma ficha mais comprida', async () => {
    await files.writeMeta(dir, { ...ended, micLabel: 'Microfone de nome bem comprido' });
    disk.locked = true;
    await files.writeMeta(dir, meta);
    expect(await files.readMeta(dir)).toEqual(meta);
  });

  it('espera uma trava de 300 ms e troca, sem escrever por cima', async () => {
    disk.busyUntil = Date.now() + 300;
    await files.writeMeta(dir, ended);
    expect(await files.readMeta(dir)).toEqual(ended);
    expect(disk.direct).toBe(0);
  });

  it('a cópia cortada não vale, e da ficha cortada só saem as linhas inteiras', async () => {
    writeFileSync(file(), 'id: a\nmode: presencial\nheadphones: true\nmicLabel: US');
    writeFileSync(`${file()}.x.lintel-tmp`, 'id: a\nstartedAt: 2026-12-17T14:30:00.000Z\nendedAt: 2026-12');
    expect(await files.lostMeta(dir)).toEqual({ id: 'a', mode: 'presencial', headphones: true });
  });

  it('a ficha que se lê não está perdida, e a mexida à mão não pode ser refeita', async () => {
    writeFileSync(`${file()}.x.lintel-tmp`, 'id: a\n');
    expect(await files.lostMeta(dir)).toBeNull();
    writeFileSync(file(), '<<<<<<< HEAD\nid: a\nstartedAt: 2026-12-17T14:30:00.000Z\n=======\n');
    await expect(files.lostMeta(dir)).rejects.toThrow('não se lê');
  });
});

it('a ficha que não abre não conta como perdida: ela seria refeita por cima', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'lintel-ficha-'));
  try {
    // Uma pasta no lugar do arquivo dá erro de leitura em qualquer sistema.
    mkdirSync(join(dir, 'meta.yaml'));
    await expect(new FsMeetingFiles().lostMeta(dir)).rejects.toThrow();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('a trilha que fecha acerta o cabeçalho que não tinha sido gravado', async () => {
  const track = await new FsMeetingFiles().openTrack('mic.wav');
  handle.write.mockResolvedValueOnce({ bytesWritten: 200 }).mockRejectedValueOnce(new Error('disco ocupado'));
  await expect(track.append(new Uint8Array(200))).rejects.toThrow('disco ocupado');
  await track.close();
  // Cabeçalho vazio, áudio, cabeçalho que falhou e o do fechamento.
  expect(handle.write).toHaveBeenCalledTimes(4);
  const [header, , size, at] = handle.write.mock.lastCall!;
  expect([headerDataBytes(header), size, at]).toEqual([200, 44, 0]);
  expect(handle.close).toHaveBeenCalledOnce();
});

it('o cabeçalho que não se acerta é a causa, e a trilha fecha mesmo assim', async () => {
  const track = await new FsMeetingFiles().openTrack('mic.wav');
  handle.write.mockResolvedValueOnce({ bytesWritten: 200 }).mockRejectedValue(new Error('disco cheio'));
  await track.append(new Uint8Array(200)).catch(() => undefined);
  await expect(track.close()).rejects.toThrow('disco cheio');
  expect(handle.close).toHaveBeenCalledOnce();
});

describe('o disco aceita só parte do pedido', () => {
  /** O que ficou no arquivo, com `accept` dizendo quantos bytes cada escrita aceita. */
  const fileWith = (accept: (length: number, at: number) => number) => {
    const file = Buffer.alloc(1000);
    handle.write.mockImplementation(async (data: Uint8Array, from: number, length: number, at: number) => {
      const bytesWritten = accept(length, at);
      file.set(data.subarray(from, from + bytesWritten), at);
      return { bytesWritten };
    });
    return file;
  };
  const sound = (fill: number) => new Uint8Array(200).fill(fill);

  it('o resto do pedaço e do cabeçalho é gravado em seguida, sem buraco no áudio', async () => {
    const file = fileWith((length) => Math.min(length, 30));
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await Promise.all([track.append(sound(1)), track.append(sound(2))]);
    await track.close();
    expect(headerDataBytes(file)).toBe(400);
    expect(track.dataBytes).toBe(400);
    expect(file.subarray(44, 444).equals(Buffer.concat([sound(1), sound(2)]))).toBe(true);
  });

  it('se o disco não aceita mais nada, o pedaço falha em vez de contar como gravado, e o próximo entra no lugar', async () => {
    let room = 44 + 50;
    const file = fileWith((length) => {
      const bytes = Math.min(length, room);
      room -= bytes;
      return bytes;
    });
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await expect(track.append(sound(1))).rejects.toThrow('O disco não gravou tudo');
    expect(track.dataBytes).toBe(0);
    room = Infinity;
    await track.append(sound(2));
    await track.close();
    expect(headerDataBytes(file)).toBe(200);
    expect(file.subarray(44, 244).equals(Buffer.from(sound(2)))).toBe(true);
  });

  it('a sobra do pedaço que falhou é cortada na hora, e a trilha sem falha não é cortada', async () => {
    let room = Infinity;
    fileWith((length) => {
      const bytes = Math.min(length, room);
      room -= bytes;
      return bytes;
    });
    const whole = await new FsMeetingFiles().openTrack('mic.wav');
    await whole.append(sound(1));
    await whole.close();
    expect(handle.truncate).not.toHaveBeenCalled();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await track.append(sound(1));
    room = 51;
    await expect(track.append(sound(2))).rejects.toThrow('O disco não gravou tudo');
    await track.close();
    expect(handle.truncate.mock.calls).toEqual([[244]]);
  });

  /** Um arquivo que cresce e encolhe como o do disco. `room` é quanto cabe; `cuts`, se ele aceita ser cortado. */
  const disk = () => {
    const state = { bytes: Buffer.alloc(0), room: Infinity, cuts: true };
    handle.write.mockImplementation(async (data: Uint8Array, from: number, length: number, at: number) => {
      const bytesWritten = Math.max(0, Math.min(length, state.room - at));
      const size = Math.max(state.bytes.length, at + bytesWritten);
      const bytes = Buffer.alloc(size);
      bytes.set(state.bytes);
      bytes.set(data.subarray(from, from + bytesWritten), at);
      state.bytes = bytes;
      return { bytesWritten };
    });
    handle.truncate.mockImplementation((async (size: number) => {
      if (!state.cuts) throw new Error('corte recusado');
      state.bytes = state.bytes.subarray(0, size);
    }) as () => Promise<undefined>);
    return state;
  };

  it('o corte que falhou é repetido ao fechar: o arquivo acaba onde o cabeçalho diz', async () => {
    const file = disk();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await track.append(sound(1));
    Object.assign(file, { room: 244 + 51, cuts: false });
    await expect(track.append(sound(2))).rejects.toThrow('O disco não gravou tudo');
    expect(file.bytes).toHaveLength(295);
    file.cuts = true;
    await track.close();
    expect([file.bytes.length, headerDataBytes(file.bytes), track.dataBytes]).toEqual([244, 200, 200]);
    expect(handle.truncate.mock.invocationCallOrder.at(-1)).toBeLessThan(handle.sync.mock.invocationCallOrder[0]!);
  });

  it('se o corte falha até o fim, a trilha é descarregada e fechada, com o áudio bom inteiro', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const file = disk();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await track.append(sound(1));
    Object.assign(file, { room: 244 + 51, cuts: false });
    await track.append(sound(2)).catch(() => undefined);
    await track.close();
    expect(handle.sync).toHaveBeenCalledOnce();
    expect(handle.close).toHaveBeenCalledOnce();
    expect(headerDataBytes(file.bytes)).toBe(200);
    expect(file.bytes.subarray(44, 244).equals(Buffer.from(sound(1)))).toBe(true);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it.each([true, false])('os pedaços que falharam viram silêncio, e o seguinte fica no tempo dele (corte aceito: %s)', async (cuts) => {
    const file = disk();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await track.append(sound(1));
    Object.assign(file, { room: 244 + 51, cuts });
    await expect(track.append(sound(2))).rejects.toThrow();
    await expect(track.append(sound(3))).rejects.toThrow();
    file.room = Infinity;
    expect(track.missingBytes).toBe(400);
    await track.fillGap(200);
    await track.append(sound(4));
    await track.append(sound(5));
    await track.close();
    expect(headerDataBytes(file.bytes)).toBe(1000);
    expect(file.bytes.subarray(44).equals(Buffer.concat([sound(1), sound(0), sound(0), sound(4), sound(5)]))).toBe(true);
  });

  it('o silêncio que não cabe não toma o lugar do áudio: o pedaço entra, e a lacuna é preenchida quando couber', async () => {
    const file = disk();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    file.room = 44;
    await expect(track.append(sound(1))).rejects.toThrow();
    await expect(track.append(sound(2))).rejects.toThrow();
    file.room = 44 + 250;
    await expect(track.fillGap(200)).rejects.toThrow();
    await track.append(sound(3));
    file.room = Infinity;
    await track.fillGap(200);
    await track.append(sound(4));
    await track.close();
    expect(file.bytes.subarray(44).equals(Buffer.concat([sound(3), sound(0), sound(0), sound(4)]))).toBe(true);
    expect(headerDataBytes(file.bytes)).toBe(800);
  });

  it('o áudio que entrou, com só o cabeçalho falhando, não vira lacuna', async () => {
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    handle.write.mockResolvedValueOnce({ bytesWritten: 200 }).mockRejectedValueOnce(new Error('disco ocupado'));
    await expect(track.append(sound(1))).rejects.toThrow('disco ocupado');
    expect(track.missingBytes).toBe(0);
    await track.append(sound(2));
    expect(track.dataBytes).toBe(400);
  });

  it.each([true, false])('o silêncio desfeito volta a faltar, e o pedaço entra no lugar dele (corte aceito: %s)', async (cuts) => {
    const file = disk();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    await track.append(sound(1));
    file.room = 244;
    await expect(track.append(sound(2))).rejects.toThrow();
    file.room = Infinity;
    const undo = await track.fillGap(200);
    file.cuts = cuts;
    await undo();
    expect([track.dataBytes, track.missingBytes]).toEqual([200, 200]);
    await track.append(sound(3));
    file.cuts = true;
    await track.close();
    expect(file.bytes.subarray(44).equals(Buffer.concat([sound(1), sound(3)]))).toBe(true);
  });

  it('com um pedaço já gravado depois do silêncio, desfazer não leva o áudio', async () => {
    const file = disk();
    const track = await new FsMeetingFiles().openTrack('mic.wav');
    file.room = 44;
    await expect(track.append(sound(1))).rejects.toThrow();
    file.room = Infinity;
    const undo = await track.fillGap(200);
    await track.append(sound(2));
    await undo();
    await track.close();
    expect(file.bytes.subarray(44).equals(Buffer.concat([sound(0), sound(2)]))).toBe(true);
  });

  it('a trilha que não abriu com o cabeçalho inteiro não serve', async () => {
    fileWith(() => 0);
    await expect(new FsMeetingFiles().openTrack('mic.wav')).rejects.toThrow('O disco não gravou tudo');
    expect(handle.close).toHaveBeenCalledOnce();
  });
});

describe('texto trocado de uma vez', () => {
  const files = new FsMeetingFiles();
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lintel-texto-'));
    file = join(dir, 'transcricao.json');
    writeFileSync(file, 'antes');
  });
  afterEach(() => {
    Object.assign(disk, { full: false, locked: false, busyUntil: 0 });
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  });
  const now = () => [readFileSync(file, 'utf8'), readdirSync(dir)];

  // O Windows de verdade: outro programa com o arquivo aberto, sem deixar que o troquem.
  it.runIf(process.platform === 'win32')('o arquivo aberto em outro programa fica inteiro, e dá para gravar depois que ele fecha', async () => {
    const script = `$f = [IO.File]::Open('${file}', 'Open', 'Read', 'ReadWrite'); 'aberto'; [Console]::In.ReadLine(); $f.Close()`;
    const program = spawn('powershell', ['-NoProfile', '-Command', script]);
    try {
      await once(program.stdout, 'data');
      await expect(files.writeText(file, 'depois')).rejects.toThrow(/^(EBUSY|EPERM|EACCES): /);
      expect(now()).toEqual(['antes', ['transcricao.json']]);
      // O começo de gravação que falhou ainda consegue esvaziar a ficha presa.
      await files.writeText(file, '');
      expect(now()).toEqual(['', ['transcricao.json']]);
    } finally {
      program.stdin.end('\n');
      await once(program, 'exit');
    }
    await files.writeText(file, 'depois');
    expect(now()).toEqual(['depois', ['transcricao.json']]);
  }, 30_000);

  it('o arquivo preso por instantes é gravado', async () => {
    disk.busyUntil = Date.now() + 200;
    await files.writeText(file, 'depois');
    expect(now()).toEqual(['depois', ['transcricao.json']]);
  });

  it('duas gravações juntas deixam um dos textos inteiro, sem sobra', async () => {
    const texts = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(200_000));
    await Promise.all(texts.map((text) => files.writeText(file, text)));
    expect(texts).toContain(now()[0]);
    expect(now()[1]).toEqual(['transcricao.json']);
  });

  it('por um link, grava no arquivo de verdade e mantém o link', async ({ skip }) => {
    const link = join(dir, 'link.json');
    try {
      symlinkSync(file, link, 'file');
    } catch {
      // O Windows só cria link de arquivo para administrador ou no modo de desenvolvedor.
      return skip();
    }
    await files.writeText(link, 'depois');
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    expect(now()).toEqual(['depois', ['link.json', 'transcricao.json']]);
  });
});
