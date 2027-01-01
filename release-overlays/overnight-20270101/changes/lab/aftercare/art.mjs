// Identification sketches only. No pinout, drill size or model-specific dimensions.
const pot=`<g stroke="currentColor" stroke-width="1.4">
 <circle r="26" fill="#262724"/><circle r="20" stroke="#948568" fill="#171816"/>
 <path d="M-16 12l-4 18h40l-4-18" fill="#302e26"/>
 <path d="M-14 31v10h5V31M-2.5 31v10h5V31M9 31v10h5V31" fill="#ac9470"/>
 <path d="M0-13l11 6V6L0 13l-11-7V-7Z" fill="#676052"/>
 <circle r="7" fill="#252622"/><path d="M-1-6v12M2-6v12" stroke="#cfbb97"/>
 <path d="M-16-9l4 2M16-9l-4 2M0-19v4" stroke="#ab9572"/>
</g>`;
const cap=`<g stroke="currentColor" stroke-width="2"><path d="M-46 19h25V5M46 19H21V5"/>
 <rect x="-30" y="-16" width="60" height="31" rx="8" stroke="#f2a074" fill="#983e23"/>
 <path d="M-25-8q0-4 5-4h34M-19 8H9" opacity=".6"/><path d="M-10-5v8M-4-5v8M2-5v8M8-5v8" stroke="#331d0d"/></g>`;
const bleed=`<g><path d="M-42-12H42M-42 14H42M-27-12V14M27-12V14"/>
 <rect x="-15" y="8" width="30" height="12" rx="5" fill="#6d9c96"/>
 <path d="M-9 8V20M-4 8V20M3 8V20M10 8V20" stroke="#242b28" stroke-width="3"/>
 <rect x="-14" y="-21" width="28" height="18" rx="4" fill="#b76839"/>
 <path d="M-9-17h16" stroke="#ffcca0"/></g>`;
const jack=`<g><path d="M-16-12H-36v24h20M-36-9h21M-36-5h21M-36 0h21M-36 5h21M-36 9h21"/>
 <path d="M-13-22v-4h7v52h-7Z" fill="#8a7960"/><path d="M-4-17H23l9 7 8-4M-4 11H20l7-5 12 7" stroke-width="4"/>
 <path d="M-2 16h16v10H-2z"/><circle cx="10" cy="21" r="2"/></g>`;
const battery=`<g><rect x="-19" y="-25" width="38" height="56" rx="4" fill="#373329"/><path d="M-13-25v-5h8v5M4-25v-7h9v7M-19-12H19M-9 7H2M-3 2v10M7 7H13"/><path d="M-14 23h28" stroke="#9de6d6"/></g>`;
export function art(k){
 const mini=(x,y)=>`<g transform="translate(${x} ${y}) scale(.48)">${pot}</g>`;
 const drawing={pot:`<g transform="translate(0 -5)">${pot}</g>`,cap,bleed,jack,active:battery,
 harness:`<path d="M-24-18H24V17H-24V-18" stroke="#89b6ab"/>${mini(-24,-18)+mini(24,-18)+mini(-24,17)+mini(24,17)}`}[k];
 return `<svg viewBox="-52 -40 104 80" width="104" height="80" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${drawing}</svg>`;
}
