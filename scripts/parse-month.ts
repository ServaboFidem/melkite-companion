import type { Calendar, FastLevel, Readings, Service } from '../src/types.ts';

const FASTS: Record<string, FastLevel> = {
  'fast-free': 'free', 'fast-fish': 'fish', 'fast-wine-oil': 'wine-oil',
  'fast-strict': 'strict', 'fast-total': 'total',
};
const SERVICES = new Set<string>(['Orthros', 'Epistle', 'Gospel', 'Noon', 'Vespers']);
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

export function clean(html: string): string {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, e: string) => {
      if (e[0] !== '#') {
        if (!(e in ENTITIES)) throw new Error(`Unknown entity ${whole}`);
        return ENTITIES[e]!;
      }
      return String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Reads one month page. Throws on anything unfamiliar rather than guessing. */
export function parseMonth(html: string): Calendar {
  const days: Calendar = {};
  for (const cell of html.split(/(?=<div class="calendar-cell)/)) {
    const open = /^<div class="calendar-cell([^"]*)" data-date="(\d{4}-\d\d-\d\d)">/.exec(cell);
    if (!open) continue; // blank cells and the key
    const [, classes, date] = open as unknown as [string, string, string];
    if (days[date]) continue; // the page can repeat a day in its print layout

    const fastClass = classes.split(/\s+/).find((c) => c.startsWith('fast-'));
    const fast = fastClass && FASTS[fastClass];
    if (!fast) throw new Error(`${date}: unknown fasting class "${classes.trim()}"`);

    const names = [...cell.matchAll(/<div class="(?:cell-line[^"]*|cell-also)">([\s\S]*?)<\/div>/g)].map((m) => clean(m[1]!));
    if (!names[0]) throw new Error(`${date}: no title`);

    const readings: Readings = {};
    for (const m of cell.matchAll(/<span class="cell-reading-label">([^<]+):<\/span>([^<]+)<\/div>/g)) {
      const service = clean(m[1]!);
      if (!SERVICES.has(service)) throw new Error(`${date}: unknown reading "${service}"`);
      readings[service as Service] = clean(m[2]!);
    }
    if (!Object.keys(readings).length) throw new Error(`${date}: no readings`);

    const tone = /class="cell-tone">T\.([1-8])\b/.exec(cell);
    days[date] = {
      title: names[0],
      also: names.slice(1),
      feast: /class="cell-line major"/.test(cell),
      holyDay: /class="holy-day-mark"/.test(cell),
      tone: tone ? Number(tone[1]) : null,
      fast,
      readings,
    };
  }
  return days;
}
