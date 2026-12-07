// Number formatting for numbers that get very large.
const SUFFIX = ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];

export function fmt(n, dp = 1) {
  if (!isFinite(n)) return '∞';
  if (n < 0) return '-' + fmt(-n, dp);
  if (n < 1000) return n < 10 && n % 1 ? n.toFixed(dp) : Math.floor(n).toLocaleString('en');
  const e = Math.floor(Math.log10(n) / 3);
  if (e < SUFFIX.length) {
    const v = n / 10 ** (e * 3);
    return (v >= 100 ? v.toFixed(0) : v.toFixed(v >= 10 ? 1 : 2)) + SUFFIX[e];
  }
  return n.toExponential(2).replace('+', '');
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h) return `${h} hour${h === 1 ? '' : 's'} ${m} minute${m === 1 ? '' : 's'}`;
  if (m) return `${m} minute${m === 1 ? '' : 's'}`;
  return `${s} second${s === 1 ? '' : 's'}`;
}

export function clock(d = new Date()) {
  let h = d.getHours(); const m = String(d.getMinutes()).padStart(2, '0');
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}
