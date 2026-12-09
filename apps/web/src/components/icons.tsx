// Line icons, one set, 1.8 stroke. Decorative unless a label is passed by the caller.
const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", viewBox: "0 0 24 24", "aria-hidden": true } as const;

export const Icon = {
  scan: <svg {...p}><path d="M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3" /><circle cx="12" cy="12" r="3.2" /></svg>,
  home: <svg {...p}><path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /></svg>,
  heart: <svg {...p}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>,
  heartFill: <svg {...p} fill="currentColor"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>,
  translate: <svg {...p}><path d="M4 6h9M8.5 4v2M6 6c0 4 3 7 7 8M11 6c-1 4-4 7-7 8M13 20l4-9 4 9M14.5 17h5" /></svg>,
  tag: <svg {...p}><path d="M3 12V4h8l10 10-8 8L3 12z" /><circle cx="7.5" cy="7.5" r="1.4" /></svg>,
  barcode: <svg {...p}><path d="M4 6v12M7 6v12M11 6v12M14 6v12M17 6v12M20 6v12" /></svg>,
  search: <svg {...p}><circle cx="11" cy="11" r="6" /><path d="M20 20l-4.5-4.5" /></svg>,
  mic: <svg {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>,
  close: <svg {...p}><path d="M6 6l12 12M18 6L6 18" /></svg>,
  back: <svg {...p}><path d="M15 5l-7 7 7 7" /></svg>,
  gallery: <svg {...p}><rect x="4" y="5" width="16" height="14" rx="3" /><circle cx="9" cy="10" r="1.5" /><path d="M20 16l-5-5-8 8" /></svg>,
  type: <svg {...p}><path d="M5 7h14M5 12h9M5 17h6" /></svg>,
  gear: <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" /></svg>,
  pencil: <svg {...p}><path d="M4 20l4-1 11-11-3-3L5 16z" /></svg>,
  pin: <svg {...p}><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z" /><circle cx="12" cy="10" r="2.2" /></svg>,
  walk: <svg {...p}><circle cx="13" cy="4.5" r="1.6" /><path d="M10 21l2-6 3 3v3M9 11l3-3 3 3 3 1M12 8l-1 5" /></svg>,
  clock: <svg {...p}><circle cx="12" cy="12" r="8" /><path d="M12 8v4l3 2" /></svg>,
  arrow: <svg {...p}><path d="M5 12h14M13 6l6 6-6 6" /></svg>,
  swap: <svg {...p}><path d="M7 4v16M7 4L4 7M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" /></svg>,
  backspace: <svg {...p}><path d="M9 6h11v12H9l-6-6z" /><path d="M12 10l4 4M16 10l-4 4" /></svg>,
  check: <svg {...p}><path d="M5 12l5 5 9-10" /></svg>,
  external: <svg {...p}><path d="M14 5h5v5M19 5l-8 8M10 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-4" /></svg>,
  store: <svg {...p}><path d="M4 9l1.5-4h13L20 9M4 9v10h16V9M4 9h16M9 19v-5h6v5" /></svg>,
};
