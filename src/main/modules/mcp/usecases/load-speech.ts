import type { Origin } from '../../artifacts';
import type { MeetingContent } from '../ports';

/** A fala que uma origem cita. Sem ela na transcrição, ficam a reunião, o tempo e o falante escritos. */
export function speechOf(origin: Origin, meetings: ReadonlyMap<string, MeetingContent>) {
  const meeting = meetings.get(origin.meeting);
  const segment = meeting?.segments.find((s) => s.clock === origin.time);
  return {
    reuniao: origin.meeting,
    data: meeting?.date ?? '',
    mmss: origin.time,
    falante: segment?.speaker ?? origin.speaker,
    texto: segment ? segment.text.trim() : null,
  };
}
