const paths = {
  home: 'M3 10 12 3l9 7v10H3Z M9 20v-7h6v7',
  lib: 'M3 4h4v16H3z M10 4v16 M14 5l4-1 4 15-4 1z',
  book: 'M12 6Q6 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  chart: 'M4 20V10h3v10zm7 0V4h3v16zm7 0v-7h3v7z',
  head: 'M3 15v-3a9 9 0 0 1 18 0v3 M3 13h4v8H5q-2 0-2-3zm18 0h-4v8h2q2 0 2-3z',
  search: 'M17 10.5a6.8 6.8 0 1 1-13.6 0 6.8 6.8 0 1 1 13.6 0M16 16l5 5',
  settings:
    'M10 2h4l1 2.5 2 .9 2.5-.8 2 3.5-1.6 2v3.8l1.6 2-2 3.5-2.5-.8-2 .9-1 2.5h-4l-1-2.5-2-.9-2.5.8-2-3.5 1.6-2v-3.8l-1.6-2 2-3.5 2.5.8 2-.9Z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
  plus: 'M12 5v14M5 12h14',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  right: 'm9 6 6 6-6 6',
  left: 'm15 6-6 6 6 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  down: 'm6 9 6 6 6-6',
  play: 'M6 4 20 12 6 20Z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  x: 'm6 6 12 12M6 18 18 6',
  mic: 'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11a7 7 0 1 0 14 0M12 18v4m-3 0h6',
  wave: 'M2 10v4m5-8v12m5-16v20m5-15v10m5-7v4',
  check: 'm4 12 5 5L20 6',
  star: 'm12 2 3 6.7 7 .8-5.3 5 .9 7L12 18l-6 3.5 1-7-5-5 7-.8Z',
  repeat: 'M4 8q0-3 4-3h12l-3-3m3 3-3 3M20 16q0 3-4 3H4l3 3m-3-3 3-3',
  refresh: 'M4 4v6h6M4 10a8.5 8.5 0 1 1 1 7',
  edit: 'M4 20l1-5L17 3l4 4L9 19zm10-14 4 4',
  cal: 'M3 6h18v15H3zM7 3v5m10-5v5M3 11h18m-13 4h2m4 0h2',
  list: 'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',
  box: 'M4 6h16v15H4z M9 6V3h6v3M8 11h8m-8 5h5',
  chat: 'M3 4h18v13H10l-5 4v-4H3zM7 9h10m-10 4h5',
  target: 'M20.8 10A9 9 0 1 1 14 3.2M16.9 12A5 5 0 1 1 12 7M12 12l9-9m-4 0v4h4',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7z',
  save: 'M6 3h12v18l-6-4-6 4Z',
  spark: 'm10 4 2.5 7 6.5 2-6.5 2.4L10 22l-2.5-6.6L1 13l6.5-2zM19 2v6m-3-3h6',
  film: 'M2 7h20v14H2zM7 3l4 4m6-4-4 4M7 12v3m10-3v3',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  flame: 'M12 22C1 21 5 10 9 7q0 4 2 4Q15 8 12 2c11 7 11 19 0 20Z',
  layers: 'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
};
function icon(k, n = 19, fill = false) {
  return (
    '<svg aria-hidden="true" width="' +
    n +
    '" height="' +
    n +
    '" viewBox="0 0 24 24" fill="' +
    (fill ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[k] +
    '"/></svg>'
  );
}
