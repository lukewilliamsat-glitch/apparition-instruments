export function illustration(category, specs = {}, categorySymbol = false) {
 const normalized = value => String(value || '').toLowerCase().trim().replace(/[–—_/]+/g,'-');
 if (category === 'potentiometers') {
  const type = normalized(specs.Type);
  if (/push[ -]*pull/.test(type)) return 'potentiometer-push-pull.svg';
  if (categorySymbol || /^(standard|mini|full[ -]size|rotary)$/.test(type)) return 'potentiometer-standard.png';
 }
 if (category === 'treble-bleeds') {
  const topology = normalized(specs.Topology);
  if (/\bseries\b|\bkinman\b/.test(topology)) return 'treble-bleed-kinman-series-rc.svg';
  if (/\bparallel\b|\bduncan\b/.test(topology) || categorySymbol) return 'treble-bleed-parallel-rc.svg';
  if (/^capacitor[ -]only$/.test(topology)) return 'treble-bleed-capacitor-only.svg';
 }
 return null;
}
