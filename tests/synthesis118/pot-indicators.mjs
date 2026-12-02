// Position witnesses on the existing pot artwork. They add no circuit edges.
const svgNS='http://www.w3.org/2000/svg';
export function updatePotIndicators(svg,circuit){
  if(!svg||svg.dataset.presentation==='build')return;
  const positions=circuit.state.controlPositions;
  for(const part of circuit.components){
    if(!['volume','tone'].includes(part.role))continue;
    const control=circuit.state.instrument?.controls.find(c=>c.id===part.id||c.id==='masterTone'&&part.id==='neckTone');
    const value=control?.position??positions?.[part.channel]?.[part.role];
    const hardware=svg.querySelector(`[data-component="${part.id}"] .pot-hardware`);
    if(!hardware||!Number.isFinite(value))continue;
    let indicator=hardware.querySelector('.pot-setting');
    if(!indicator){
      indicator=document.createElementNS(svgNS,'path');
      indicator.setAttribute('class','pot-setting');
      indicator.setAttribute('d','M0 42V55');
      indicator.setAttribute('stroke','#735413');
      indicator.setAttribute('stroke-width','6');
      indicator.setAttribute('stroke-linecap','round');
      indicator.setAttribute('aria-hidden','true');
      hardware.append(indicator);
    }
    indicator.dataset.position=String(value);
    indicator.setAttribute('transform',`rotate(${value*27-135} 0 82)`);
  }
}
