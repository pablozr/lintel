import { protocol } from 'electron';
import { MEETING_AUDIO_SCHEME } from '../../shared/contracts';
import { readMeetingAudio, type MeetingsDeps } from '../modules/meetings';

/**
 * Serve `lintel-audio://reuniao/<projeto>/<reunião>` ao `<audio>` da transcrição, a partir do ponto
 * pedido e até o fim: o player pula para a fala clicada sem baixar o que vem antes. A resposta não
 * pode parar no meio: fora do http, o Chromium ignora o total do `Content-Range` e toma o tamanho
 * dela como o do arquivo. Por isso ela sai num fluxo, lido conforme o player consome.
 */
export function serveMeetingAudio(deps: MeetingsDeps): void {
  protocol.handle(MEETING_AUDIO_SCHEME, async (request) => {
    const [projectId = '', meetingId = ''] = new URL(request.url).pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const rangeHeader = request.headers.get('range');
    try {
      const { total, range, pieces } = await readMeetingAudio(deps, projectId, meetingId, rangeHeader);
      if (!range) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
      const headers: Record<string, string> = {
        'Content-Type': 'audio/wav',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(range.end - range.start + 1),
      };
      const body = streamOf(pieces);
      if (rangeHeader === null) return new Response(body, { status: 200, headers });
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
      return new Response(body, { status: 206, headers });
    } catch {
      // Fora do http, o Chromium ignora o status: leria o corpo de um 404 como som e pediria o resto sem parar.
      return Response.error();
    }
  });
}

/** Um pedaço por vez, quando o player pede. Se ele desiste (pulou ou fechou), a leitura para. */
function streamOf(pieces: AsyncGenerator<Uint8Array<ArrayBuffer>, void>): ReadableStream<Uint8Array<ArrayBuffer>> {
  return new ReadableStream(
    {
      async pull(controller) {
        const next = await pieces.next();
        if (next.done) controller.close();
        else controller.enqueue(next.value);
      },
      async cancel() {
        await pieces.return();
      },
    },
    { highWaterMark: 0 },
  );
}
