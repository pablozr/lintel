import { lookup } from 'node:dns/promises';
import { get as httpGet } from 'node:http';
import { get as httpsGet } from 'node:https';
import { BlockList, isIPv4 } from 'node:net';
import { fetchProblem } from '../src/main/modules/workflow/domain/agent-access';

const reserved = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16],
  ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3],
] as const) reserved.addSubnet(network, prefix);

interface Response {
  status: number;
  location?: string;
}

// Mantém o nome para TLS e Host, mas conecta só ao IPv4 já conferido, sem uma segunda resolução.
function request(url: URL, address: string, signal: AbortSignal): Promise<Response> {
  return new Promise((resolve, reject) => {
    const get = url.protocol === 'https:' ? httpsGet : httpGet;
    get(url, {
      signal, agent: false, family: 4,
      lookup: (_host, _options, callback) => callback(null, address, 4),
      headers: { 'user-agent': 'Mozilla/5.0', accept: 'text/html,*/*' },
    }, (response) => {
      resolve({ status: response.statusCode ?? 0, location: response.headers.location });
      response.destroy();
    }).on('error', reject);
  });
}

/** Cada redirecionamento passa pela mesma política do WebFetch e por nova validação do IP. */
export async function openSource(
  source: string,
  resolve = async (host: string) => (await lookup(host, { family: 4 })).address,
  get = request,
): Promise<'abre' | 'morta' | 'sem-resposta' | 'bloqueada'> {
  const signal = AbortSignal.timeout(20_000);
  try {
    for (let redirects = 0; redirects <= 5; redirects++) {
      if (fetchProblem(source)) return 'bloqueada';
      const url = new URL(source);
      const address = await resolve(url.hostname);
      if (!isIPv4(address) || reserved.check(address)) return 'bloqueada';
      const { status, location } = await get(url, address, signal);
      if (status >= 200 && status < 300) return 'abre';
      if (status === 404 || status === 410) return 'morta';
      if (![301, 302, 303, 307, 308].includes(status) || !location) return 'sem-resposta';
      source = new URL(location, url).href;
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException)?.code === 'ENOTFOUND') return 'morta';
  }
  return 'sem-resposta';
}
