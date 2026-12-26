import { expect, it, vi } from 'vitest';
import type { MeetingSummary } from '../../../shared/contracts';
import { MeetingNav } from './meeting-nav';

it('uma resposta ou falha antiga não substitui a última reunião aberta', async () => {
  const nav = new MeetingNav();
  let finish!: (meeting: MeetingSummary) => void;
  let fail!: (error: Error) => void;
  const first = new Promise<MeetingSummary>(resolve => (finish = resolve));
  const second = new Promise<MeetingSummary>((_, reject) => (fail = reject));
  const api = {
    summary: vi.fn(async (projectId: string) => {
      if (projectId === 'a') return first;
      if (projectId === 'b') return second;
      return { id: 'm', audio: ['mic'] } as MeetingSummary;
    }),
    transcript: vi.fn(async () => ({ lines: [], notes: [], speakers: [] })),
  };
  const open = (project: string) => {
    nav.open(project, 'm');
    return nav.load(nav.reading()!, api);
  };
  const a = open('a');
  const b = open('b');
  expect(await open('c')).toMatchObject({ meeting: { id: 'm', audio: ['mic'] } });
  expect(api.transcript).toHaveBeenLastCalledWith('c', 'm');
  finish({ id: 'm' } as MeetingSummary);
  fail(new Error('antiga'));
  expect(await a).toBeNull();
  expect(await b).toBeNull();
  await expect(open('b')).rejects.toThrow('antiga');
});
