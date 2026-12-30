const MONTH = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

/** As reuniões por mês, na ordem em que vieram. O ano só aparece quando não é o atual. */
export function byMonth<T extends { startedAt: string }>(meetings: readonly T[], now = new Date()): { label: string; meetings: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const meeting of meetings) {
    const label = monthLabel(new Date(meeting.startedAt), now);
    groups.set(label, [...(groups.get(label) ?? []), meeting]);
  }
  return [...groups].map(([label, list]) => ({ label, meetings: list }));
}

function monthLabel(date: Date, now: Date): string {
  if (Number.isNaN(date.getTime())) return 'Sem data';
  const month = MONTH.format(date);
  const name = month.charAt(0).toUpperCase() + month.slice(1);
  return date.getFullYear() === now.getFullYear() ? name : `${name} de ${date.getFullYear()}`;
}
