import { protocol } from 'electron';
import { MEETING_AUDIO_SCHEME } from '../../shared/contracts';
import { readMeetingAudio, type MeetingsDeps } from '../modules/meetings';

/**
 * Serve `lintel-audio://reuniao/<projeto>/<reunião>` ao `<audio>` da transcrição, com respostas
 * parciais: o player pede o áudio aos poucos e pula para a fala clicada sem baixar a reunião inteira.
 */
export function serveMeetingAudio(deps: MeetingsDeps): void {
  protocol.handle(MEETING_AUDIO_SCHEME, async (request) => {
    const [projectId = '', meetingId = ''] = new URL(request.url).pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const rangeHeader = request.headers.get('range');
    try {
      const { total, range, bytes } = await readMeetingAudio(deps, projectId, meetingId, rangeHeader);
      if (!range) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
      const headers: Record<string, string> = {
        'Content-Type': 'audio/wav',
        'Accept-Ranges': 'bytes',
        'Content-Length': String(bytes.byteLength),
      };
      if (rangeHeader === null) return new Response(bytes, { status: 200, headers });
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${total}`;
      return new Response(bytes, { status: 206, headers });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}
