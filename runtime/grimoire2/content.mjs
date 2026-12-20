// Additional editorial material. No stock, dimensions or prices are inferred.
export const topics={
 pots:'Pots & controls',tone:'Tone capacitors',bleed:'Treble bleeds',wire:'Wiring & installation',pickup:'Pickups & switching',fix:'Fault finding',basics:'Getting started'
};
export const notes={
 pots:['basics','Identify a pot’s outer terminals and wiper, then follow the signal as you turn the knob.','pot potentiometer volume resistance basics beginner'],
 values:['pots','Compare the load on a passive pickup when you change the resistance of the volume pot.','250k 300k 500k 1meg 1m dark bright humbucker single coil'],
 taper:['pots','Find out why two pots with the same resistance can feel different halfway through the sweep.','audio log linear taper A500K B500K sudden drop volume swell'],
 lugs:['pots','Identify the wiper and both ends of the track from the back of the control.','lugs pins terminals numbering 1 2 3 backwards reverse wiper ground solder'],
 'pot-fit':['pots','Check the hole, bushing, shaft, knob and cavity before ordering a replacement.','pot size guitar fit knob splines 18 24 metric imperial shaft long short push pull mini mounting hole'],
 'match-parts':['pots','Check a pair or quad of loose parts against the same target, then read the spread.','matched pair precision matching tolerance variance deviation calculate quad quartet measure test caps 500k'],
 tone:['tone','See how the capacitor and the pot work together as you back the tone down.','tone knob tone control pot dark brighter filter'],
 'capacitor-values':['tone','Sweep the tone control with 22 nF and 47 nF while keeping the pickup and cable the same.','compare 0.022 0.047 22nf 47nf 223 473 orange drop values tone cap'],
 'cap-codes':['tone','Read the value and tolerance on a film capacitor. Convert between pF, nF and µF.','decode marking calculator conversion capacitor code 223J 473J 102K 181 22nf 47nf 0.022 0.047 CDE 225P 715P'],
 caps:['tone','Tell the tone branch apart from a treble bleed using their connection points.','cap capacitor treble bleed 1nf difference tone cap'],
 bleeds:['bleed','Compare a capacitor on its own with a parallel resistor and capacitor across the volume pot.','volume down loses treble clarity muddy dark treble bleed Duncan parallel resistor 150k 1nf PRS 180pf 102'],
 'cable-capacitance':['bleed','Explore how cable capacitance changes the load seen by a passive guitar.','cable long lead pf capacitance dull treble loss'],
 'modern-50s':['wire','Trace the tone connection on a Les Paul and compare modern, 50s and 60s layouts.','vintage 1950s 1960s 50s 60s modern wiring Les Paul LP Gibson Epiphone interaction volume tone'],
 'lp-controls':['wire','Follow the path from two pickups through four controls and the selector.','les paul lp four knobs Gibson Epiphone 2v 2t harness neck bridge'],
 'independent-dependent-volumes':['wire','Why can turning one volume to zero silence both pickups in the middle position?','middle position silent both volumes independent dependent off'],
 install:['wire','Identify the harness, check the physical fit and follow the installation sequence.','how to install solder wiring diagram Les Paul kit instructions connections build'],
 circuits:['basics','Start at the pickup and trace each route through the controls to the output.','beginner signal path wiring circuit diagram basics soldering'],
 'reading-a-circuit-model':['basics','Learn what a schematic, a physical wiring diagram and a response plot can each tell you.','schematic signal forge diagram lab graph simulator model'],
 pickups:['pickup','Identify coil starts, finishes and shields before relying on a colour chart.','pickup wiring wire colour color white red green Bare Seymour Duncan Gibson conductor four'],
 switches:['pickup','Identify common contacts and understand what changes as you move a selector.','switch selector toggle blade three way contacts'],
 'toggle-guide':['pickup','Check which contacts connect the neck and bridge pickups in each switch position.','three way 3 way toggle switch neck bridge selector no sound'],
 'coil-split-guide':['pickup','Follow the series link and see what happens when one coil is bypassed.','split tap humbucker single coil push pull'],
 'series-parallel-guide':['pickup','Compare two ways of connecting coils while keeping both coils in use.','series parallel humbucker coils wiring'],
 'partial-coil-splits':['pickup','See what a resistor changes in a partial split and why its value matters.','resistor split push pull partial coil tap'],
 'pickup-dc-resistance-output':['pickup','Understand why a resistance reading alone cannot predict output.','dcr ohms hot louder pickup output meter'],
 'pickup-inductance':['pickup','Relate inductance to resonance and the load presented by your controls.','inductance henry resonance pickup peak frequency'],
 'pickup-phase-switching':['pickup','Investigate a thin combined sound and the role of signal polarity.','thin hollow out of phase reverse middle position'],
 'push-pull-dpdt':['pickup','Separate the switching contacts from the potentiometer terminals.','push pull dpdt switch lugs pins coil split'],
 ground:['fix','Follow the return path through the controls and the output jack.','earth ground jack hum buzz noise'],
 'grounding-guide':['fix','Separate shielding questions from missing connections and intermittent joints.','hum hiss buzz noise grounding strings shielding solder'],
 troubleshoot:['fix','Narrow down silence, intermittent output or loss of level before replacing parts.','fault no sound dead intermittent silent crackle scratchy troubleshoot'],
 'output-jack-faults':['fix','Distinguish a loose jack, poor plug contact and reversed tip and sleeve connections.','no sound intermittent jack crackle cuts out plug socket'],
 glossary:['basics','Look up a term while you work through a drawing or specification.','definition meaning terms beginner glossary'],
 tools:['basics','Choose a tool for tracing a wire, modelling a change or preparing a diagram.','tools interactive generator designer calculator simulator']
};
export const routes=[
 {id:'clarity',title:'I lose treble at lower volume',tag:'Volume & clarity',text:'Try a shorter cable first. If the change follows the volume knob, compare a bypass at the same setting before choosing parts.',steps:['cable-capacitance','bleeds','taper'],try:'bleed',shop:['Treble bleed kits','/components/treble-bleeds/']},
 {id:'tone',title:'I’m choosing a tone cap',tag:'Capacitor values',text:'Read the marking on the old part. Compare 22 nF and 47 nF with the same pickup, then check how closely your parts match.',steps:['cap-codes','tone','capacitor-values','match-parts'],try:'caps',shop:['Tone capacitors','/components/capacitors/']},
 {id:'pots',title:'I’m replacing a control',tag:'Pot selection',text:'Start with the measurements that decide whether it fits. Then choose the resistance and taper that suit the instrument.',steps:['pot-fit','values','taper','lugs'],try:'pots',shop:['Potentiometers','/components/potentiometers/']},
 {id:'harness',title:'I’m wiring a Les Paul',tag:'Installation',text:'Trace the four controls, choose where the tone branch connects and check the harness against the instrument before installation.',steps:['lp-controls','modern-50s','independent-dependent-volumes','install'],try:'wiring',shop:['Les Paul kit builder','/les-paul-kits/']},
 {id:'fault',title:'I have noise or no output',tag:'Troubleshooting',text:'Try a known working lead and amp input. If only one selector position fails, start with that pickup path. If every position fails, check the common output first.',steps:['troubleshoot','output-jack-faults','toggle-guide','grounding-guide'],tool:['Trace a circuit','/circuit-forge/']},
 {id:'split',title:'I want to split a humbucker',tag:'Pickup switching',text:'Identify the conductors on your pickup. You need access to the link between coils before adding a split switch.',steps:['pickups','coil-split-guide','push-pull-dpdt','partial-coil-splits'],tool:['Inspect the contacts','/wiring-generator/']},
 {id:'start',title:'I’m new to guitar wiring',tag:'First principles',text:'Follow the signal from pickup to jack, then learn how the controls change it. Keep the glossary handy for unfamiliar terms.',steps:['circuits','pots','tone','reading-a-circuit-model','glossary'],tool:['Open the Signal Workshop','/interactive-tools/']}
];
export const additions=[
 {id:'cap-codes',slug:'reading-guitar-capacitor-codes',title:'How to read guitar capacitor codes',category:'tone-controls',label:'Capacitors & Tone Controls',topic:'capacitors',related:['capacitor-values','bleeds','match-parts'],components:['capacitors'],tools:['signal','bleed'],image:'cap',widget:'decode',
  lead:'A cap marked 223J is 22 nF with a tolerance of ±5%. The three digits describe capacitance. The letter tells you how far the measured value may sit from nominal.',
  sections:[
   ['Read the marking','On a CDE 225P, find the three-digit value and the tolerance letter. The 225P marking identifies the series. A marking such as 200V describes the voltage rating. Neither gives the capacitance.','For 223, take 22 and append three zeros. That gives 22,000 pF. Divide by 1,000 for nanofarads and again by 1,000 for microfarads. The same value is 22 nF or 0.022 µF.'],
   ['Check the tolerance','In this marking system J means ±5%, K means ±10% and M means ±20%. For 223J, the specified range runs from 20.9 to 23.1 nF. A 21.7 nF reading sits inside it.','Other manufacturers use different conventions. For a code with extra letters, a decimal point or an unfamiliar format, check the exact series data sheet.'],
   ['Choose the right circuit position','223 and 473 are common tone capacitor codes. 102 means 1 nF and 181 means 180 pF. Those smaller values also appear in treble bleed networks across the volume control.','Trace where the existing leads go. A tone cap and a volume bypass do different jobs even when the parts look alike. Match the capacitance, rating, case size and lead spacing to the application.']
  ],refs:[['CDE · Type 225P data sheet, marking table','https://www.cde.com/resources/catalogs/225p.pdf#page=3']]},
 {id:'match-parts',slug:'matching-guitar-pots-and-capacitors',title:'How closely do your pots or caps match?',category:'potentiometers',label:'Potentiometers',topic:'pots',related:['cap-codes','values','taper'],components:['potentiometers','capacitors'],tools:['signal'],image:'pot',widget:'match',
  lead:'Two 22 nF caps can both meet a ±5% specification and still be appreciably different from one another. Check each part against its nominal value, then compare the set.',
  sections:[
   ['Take comparable readings','Use loose, unpowered parts on a clear bench. Disconnect a passive guitar from the amp. Check that capacitors are discharged and follow the meter instructions. This exercise is for guitar components only. Leave amplifier circuits to a qualified repairer.','Measure a pot across its two outer terminals for end-to-end resistance. A reading from the wiper changes as you turn the shaft. For a cap, select capacitance mode and use the same meter, lead setup and test conditions for every part.'],
   ['Read the set spread','Apparition uses the smallest reading as the reference. Subtract it from the largest, divide by the smallest and multiply by 100. For a quad, the two extremes still set the spread.','For 21.4 and 21.7 nF, the difference is 0.3 nF. Dividing by 21.4 nF gives a spread of about 1.402%. Both parts meet the 22 nF ±5% specification. They qualify at a 2% match limit and miss a 1% limit.'],
   ['Keep the readings with the parts','Write each reading on its bag and keep the pair or quad together. If a reading is close to a limit, repeat it and consider the meter accuracy before accepting it.','Matching the end-to-end resistance of pots does not establish matched taper, identical pickup loading at every position or an audible improvement.']
  ],refs:[['Fluke · Measuring capacitance with a multimeter','https://www.fluke.com/en-gb/learn/blog/digital-multimeters/how-to-measure-capacitance'],['CTS · Series 450G guitar potentiometer','https://www.ctscorp.com/Files/DataSheets/Potentiometers/Potentiometer-450G-datasheet.pdf']]},
 {id:'pot-fit',slug:'will-a-replacement-guitar-pot-fit',title:'Will a replacement guitar pot fit?',category:'potentiometers',label:'Potentiometers',topic:'pots',related:['values','taper','lugs'],components:['potentiometers'],tools:['wiring'],image:'pot',widget:'fit',
  lead:'The resistance printed on the case tells you very little about fit. Check the threaded bushing, the knob interface and the space behind the control before you order.',
  sections:[
   ['Measure the mounting point','The threaded bushing passes through the top or plate. Measure the hole diameter and the thickness of the material at the actual mounting point. Include the washers and nut when checking usable thread.','The rotating shaft protrudes above the bushing. Do not use total shaft length as a substitute for usable thread. On a carved top, check each control position separately.'],
   ['Match the knob to the shaft','Check whether the shaft is solid or split. For a push-on knob, compare the spline pattern, count and diameter. For a grub-screw knob, check the bore, shaft and screw contact.','A tight knob can damage a split shaft. Stop if it resists. Confirm the dimensions against the drawing for the exact variant and keep the original knob and hardware together.'],
   ['Leave working space inside','Measure the available width and depth with the cover in place. Include the terminals, insulated leads and any capacitor body. A push/pull switch extends farther into the cavity than a standard pot.','Check the electrical value, taper and wiring separately. If a replacement would require opening up a hole, confirm the specification with a repairer before altering the instrument.']
  ],refs:[['StewMac · Choosing the right pots and knobs','https://www.stewmac.com/video-and-ideas/trade-secrets/upgrading-control-pots-choosing-the-right-pots-and-knobs/'],['CTS · Bushing and shaft options, Series 450G','https://www.ctscorp.com/Files/DataSheets/Potentiometers/Potentiometer-450G-datasheet.pdf']]}
];
