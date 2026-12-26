import { expect, it, vi } from 'vitest';
import { openSource } from './fontes';

const source = 'https://example.org/manual';
const publicIp = '93.184.216.34';

it('barra URLs locais, credenciais e parâmetros longos antes do DNS', async () => {
  const resolve = vi.fn(async () => publicIp);
  const get = vi.fn(async () => ({ status: 200 }));
  for (const url of ['file:///x', 'http://127.0.0.1/', 'http://x.local/', 'https://user@example.org/', source + '?' + 'a'.repeat(121)])
    expect(await openSource(url, resolve, get)).toBe('bloqueada');
  expect(resolve).not.toHaveBeenCalled();
  expect(get).not.toHaveBeenCalled();
});

it('confere o destino e o IP a cada salto, mesmo no mesmo domínio', async () => {
  for (const location of ['http://localhost/', '/outro']) {
    const resolve = vi.fn(async () => '169.254.169.254').mockResolvedValueOnce(publicIp);
    const get = vi.fn(async () => ({ status: 302, location }));
    expect(await openSource(source, resolve, get)).toBe('bloqueada');
    expect(get).toHaveBeenCalledExactlyOnceWith(new URL(source), publicIp, expect.any(AbortSignal));
    expect(resolve).toHaveBeenCalledTimes(location.startsWith('/') ? 2 : 1);
  }
});

it('segue redirecionamentos públicos e distingue fonte inexistente de recusa', async () => {
  for (const [status, result] of [[200, 'abre'], [404, 'morta'], [403, 'sem-resposta']] as const) {
    const get = async (url: URL) => url.pathname === '/manual' ? { status: 301, location: '/doc' } : { status };
    expect(await openSource(source, async () => publicIp, get)).toBe(result);
  }
});
