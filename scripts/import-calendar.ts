// Usage: npm run import-calendar -- 2028      (a whole year)
//        npm run import-calendar -- 2026-12   (one month)
//        npm run import-calendar -- 2027 --from <folder of saved YYYY-MM.html pages>
// Adds to content/calendar.json. content/corrections.json is never touched.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Calendar } from '../src/types.ts';
import { parseMonth } from './parse-month.ts';

const OUT = new URL('../content/calendar.json', import.meta.url);
const args = process.argv.slice(2);
const at = args.indexOf('--from');
const from = at >= 0 ? args.splice(at, 2)[1] : undefined;
const months = args.flatMap((a) => {
  if (/^\d{4}$/.test(a)) return Array.from({ length: 12 }, (_, i) => `${a}-${String(i + 1).padStart(2, '0')}`);
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(a)) return [a];
  throw new Error(`Expected YYYY or YYYY-MM, got "${a}"`);
});
if (!months.length) throw new Error('Name at least one year or month');

const calendar: Calendar = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
for (const month of months) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  let html: string;
  if (from) html = readFileSync(join(from, `${month}.html`), 'utf8');
  else {
    const res = await fetch(`https://melkitetypikon.org/calendar/${y}/${m}`);
    if (!res.ok) throw new Error(`${month}: HTTP ${res.status}`);
    html = await res.text();
    await new Promise((r) => setTimeout(r, 1000)); // go easy on the site
  }
  const days = Object.entries(parseMonth(html)).filter(([d]) => d.startsWith(month));
  const expected = new Date(Date.UTC(y, m, 0)).getUTCDate();
  if (days.length !== expected) throw new Error(`${month}: found ${days.length} days, expected ${expected}`);
  Object.assign(calendar, Object.fromEntries(days));
  console.log(`${month}: ${days.length} days`);
}
const sorted = Object.fromEntries(Object.entries(calendar).sort(([a], [b]) => (a < b ? -1 : 1)));
writeFileSync(OUT, JSON.stringify(sorted, null, 1) + '\n');
