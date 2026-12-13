import type { SVGProps } from 'react';

export type IconName = 'arrow' | 'mic' | 'check' | 'room' | 'layers' | 'headphones' | 'robot' | 'route' | 'menu' | 'conversation' | 'housekeeping' | 'search' | 'bell' | 'volume' | 'volume-off' | 'service' | 'settings' | 'warning' | 'check-circle' | 'dots';

const paths: Record<IconName, React.ReactNode> = {
  arrow: <><path d="M4 8h8m-3-3 3 3-3 3" /></>,
  mic: <><rect x="6" y="2" width="4" height="8" rx="2" /><path d="M4 7v1a4 4 0 0 0 8 0V7m-4 5v2m-2 0h4" /></>,
  check: <path d="m4 8 2.5 2.5L12 5" />,
  room: <><path d="M2 12V5m12 7V9a2 2 0 0 0-2-2H7v3M2 10h12" /><circle cx="4.5" cy="8" r="1" /></>,
  layers: <path d="M8 2 2 5l6 3 6-3-6-3Zm-6 6 6 3 6-3M2 11l6 3 6-3" />,
  headphones: <><path d="M2 9V8a6 6 0 0 1 12 0v1m0 2v1a2 2 0 0 1-2 2H9" /><rect x="2" y="8" width="3" height="4" rx="1" /><rect x="11" y="8" width="3" height="4" rx="1" /></>,
  robot: <><rect x="2.5" y="5" width="11" height="8" rx="2" /><path d="M8 5V2M6 9h.01M10 9h.01M1 8v2m14-2v2" /></>,
  route: <><circle cx="4" cy="4" r="1.5" /><circle cx="12" cy="12" r="1.5" /><path d="M4 5.5V8a4 4 0 0 0 4 4h2.5" /></>,
  menu: <path d="M3 5h10M3 8h10M3 11h10" />,
  search: <><circle cx="7" cy="7" r="4" /><path d="m10 10 3 3" /></>,
  bell: <path d="M6.5 13a1.5 1.5 0 0 0 3 0M3 11h10l-1.5-2V6a3.5 3.5 0 0 0-7 0v3z" />,
  volume: <path d="M2 6h3l3-3v10l-3-3H2zm8.5 0a3 3 0 0 1 0 4m2-6a5.5 5.5 0 0 1 0 8" />,
  'volume-off': <path d="M2 6h3l3-3v10l-3-3H2zm9 0 3 4m0-4-3 4" />,
  settings: <><circle cx="8" cy="8" r="2" /><path d="m6.6 2-.4 1.6-1.3.8-1.6-.5L2 6.1l1.2 1.2v1.4L2 9.9l1.3 2.2 1.6-.5 1.3.8.4 1.6h2.8l.4-1.6 1.3-.8 1.6.5 1.3-2.2-1.2-1.2V7.3L14 6.1l-1.3-2.2-1.6.5-1.3-.8L9.4 2Z" /></>,
  warning: <><path d="M7.1 2.8a1 1 0 0 1 1.8 0l5.2 9.2a1 1 0 0 1-.9 1.5H2.8a1 1 0 0 1-.9-1.5Z" /><path d="M8 6v3m0 2h.01" /></>,
  'check-circle': <><circle cx="8" cy="8" r="5.7" /><path d="m5.3 8 1.8 1.8 3.6-3.6" /></>,
  dots: <path d="M4 8h.01m4 0h.01m4 0h.01" strokeWidth="1.8" />,
  service: <path d="M2 12h12M3 10a5 5 0 0 1 10 0zM8 5V3" />,
  conversation: <><path d="M14 9a2 2 0 0 1-2 2H8l-3 3v-3H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2Z" /><path d="M5 7h.01m3 0h.01m3 0h.01" strokeWidth="1.45" /></>,
  housekeeping: <path d="M11.5 2 7.7 8m-1 .1 2.8 1.8L8.4 14H2l2.4-4.7a2 2 0 0 1 2.3-1.2ZM5.8 11l-1.5 3m5.6-3.3L3.8 9.6M13 6v4m-2-2h4" />,
};

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.25"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{paths[name]}</svg>;
}
