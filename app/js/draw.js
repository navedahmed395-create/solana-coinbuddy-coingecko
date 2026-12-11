// Hand-rolled SVG visuals (no chart library).
export function spark(values, { w = 120, h = 36, up } = {}) {
  if (!values || values.length < 2) return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '"></svg>';
  const min = Math.min(...values), max = Math.max(...values), span = max - min || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 4) + 2, h - 3 - ((v - min) / span) * (h - 6)]);
  const rising = up ?? values[values.length - 1] >= values[0];
  const col = rising ? 'var(--up)' : 'var(--down)';
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = d + ' L' + pts[pts.length - 1][0].toFixed(1) + ' ' + h + ' L' + pts[0][0].toFixed(1) + ' ' + h + ' Z';
  const last = pts[pts.length - 1];
  return '<svg class="spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + area + '" fill="' + col + '" opacity=".12"/><path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="3" fill="' + col + '"/></svg>';
}
export function bulb(light, label) {
  return '<span class="bulb ' + light + '"><i></i>' + label + '</span>';
}
export function meter(fraction) {
  const f = Math.max(0, Math.min(1, fraction));
  return '<span class="meter"><b style="width:' + (f * 100).toFixed(0) + '%"></b></span>';
}
