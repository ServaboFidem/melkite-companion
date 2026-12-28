import type { ComponentChildren } from 'preact';

export type Tab = 'today' | 'calendar' | 'prayers' | 'parishes';

const TABS: { id: Tab; href: string; label: string; icon: ComponentChildren }[] = [
  { id: 'today', href: '#/', label: 'Today', icon: <><circle cx="12" cy="12" r="4.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></> },
  { id: 'calendar', href: '#/calendar', label: 'Calendar', icon: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></> },
  { id: 'prayers', href: '#/prayers', label: 'Prayers', icon: <path d="M12 6c-2-1.6-5-2-8-2v14c3 0 6 .4 8 2 2-1.6 5-2 8-2V4c-3 0-6 .4-8 2zM12 6v14" /> },
  { id: 'parishes', href: '#/parishes', label: 'Parishes', icon: <><path d="M12 21s-7-6.2-7-11a7 7 0 0114 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></> },
];

export const TabBar = ({ current }: { current: Tab }) => (
  <nav class="tabs" aria-label="Main">
    {TABS.map((t) => (
      <a key={t.id} href={t.href} aria-current={t.id === current ? 'page' : undefined}>
        <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">{t.icon}</svg>
        {t.label}
      </a>
    ))}
  </nav>
);

export const Chevron = ({ left }: { left?: boolean }) => (
  <svg aria-hidden="true" width="12" height="20" viewBox="0 0 12 20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
    <path d={left ? 'M10 2L2 10l8 8' : 'M2 2l8 8-8 8'} />
  </svg>
);

export const Mosaic = () => <div class="mosaic" aria-hidden="true" />;

export const Section = ({ title, children }: { title: string; children: ComponentChildren }) => (
  <section>
    <h2>{title}</h2>
    {children}
  </section>
);
