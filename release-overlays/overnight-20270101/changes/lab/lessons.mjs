const kit='Temperature-controlled iron and stand, suitable fume extraction, eye protection, helping hands, electronics solder, cutters and a meter.';
export const lessons=[
 {name:'Trace the signal',level:'Beginner',kit:'Unplugged passive guitar, wiring diagram, camera, continuity meter and spare mono plug.',art:'path',
 steps:[
 ['Identify the output','Unplug the guitar from the amp. Photograph the cavity before moving anything. Find the output jack and trace the contact that touches the tip of an inserted loose plug.'],
 ['Find the return','Check continuity from the plug sleeve to the jack earth terminal. Locate the ground bus and follow it back to the pot casings. A continuity beep alone does not identify a signal wire.'],
 ['Trace backwards','Follow the tip connection to the selector or master volume wiper. Sketch each switch position separately. Use the wiring generator to compare your drawing.']],
 quiz:['Which contact carries the usual mono guitar signal?','Tip','Sleeve'],link:'/wiring-generator/',action:'Open Wiring Generator'},
 {name:'Read a volume pot',level:'Beginner',kit:'Loose passive pot, resistance meter, two clips, knob and marker.',art:'pot',
 steps:[
 ['Find the track','Measure across the two outer lugs of a disconnected pot. Turn the shaft. The total resistance should stay roughly constant. Record the value against the marking.'],
 ['Find the wiper','Move one lead to the middle lug. Turn from one stop to the other and note how the resistance changes. Swap outer lugs to see the complementary reading.'],
 ['Map the taper','Mark the mechanical midpoint and divide the wiper reading by the full track reading. A result near one half suggests linear taper. Audio tapers vary, so note which end you measured from.']],
 quiz:['Which part moves along the resistive track?','Wiper','Outer terminal'],link:'/workshop/studio/',action:'Try the meter tools'},
 {name:'Practise a solder joint',level:'Intermediate',kit:kit+' Scrap hookup wire and a spare solder lug.',art:'solder',
 steps:[
 ['Prepare a practice piece','Use a loose scrap lug on a heat-resistant mat. Strip only enough wire for the terminal, twist the strands and support both parts. Keep the guitar off the bench for this exercise.'],
 ['Make the connection','Clean and lightly tin the tip. Touch the lug and wire together with the tip, feed a little solder into the heated joint and withdraw the solder first. If it will not wet, stop and let it cool before checking the surfaces.'],
 ['Inspect after cooling','Keep the pieces still while the solder sets. Look for continuous wetting, visible outlines and no stray strands. Check continuity and isolation from neighbouring lugs. Shine alone is not a reliable test.']],
 quiz:['Where should you feed the solder?','At the warmed joint','Onto the handle'],link:'/luthier-hub/',action:'Read the Hub'},
 {name:'Fit a treble bleed',level:'Intermediate',kit:kit+' Compatible passive circuit, selected bleed, heat shrink and a photo of the original wiring.',art:'bleed',
 steps:[
 ['Identify the volume control','Check the exact diagram and trace the signal input and wiper. This example assumes a conventional passive master volume, not an independent-volume or active layout.'],
 ['Bridge input and wiper','Dry fit the network across those two terminals. Sleeve bare leads where needed. Leave clearance from ground, the cover and the sweep of other controls. Solder with the parts supported.'],
 ['Check the sweep','After cooling, inspect for bridges. Check at full, halfway and zero volume. Refit the cover before testing the guitar through your normal rig. Compare the same phrase at similar listening levels.']],
 quiz:['Which two points does this network bridge?','Signal input and wiper','Wiper and ground'],link:'/treble-bleed-designer/',action:'Design a bleed'},
 {name:'Swap a tone capacitor',level:'Intermediate',kit:kit+' Measured replacement capacitor, sleeve and the circuit diagram.',art:'cap',
 steps:[
 ['Establish the baseline','Note the original capacitance, wiring and tone settings. Compare 22 and 47 nF with the same pot and pickup. Try rolling the tone back rather than testing only at ten.'],
 ['Preserve the topology','Photograph both endpoints. Remove the original capacitor after supporting the wiring and use those same two points for the replacement. Keep leads insulated and clear of the cavity cover.'],
 ['Finish the comparison','Check for unintended shorts, reassemble and repeat the same playing test. Record the old and new values in the service book.']],
 quiz:['Which is the same value as 0.022 µF?','22 nF','220 nF'],link:'/lab/signal/',action:'Simulate the change'},
 {name:'Plan a harness replacement',level:'Advanced',kit:kit+' Body template, callipers, nut driver, low-tack labels, hook-up wire, compatible controls and diagram.',art:'path',
 steps:[
 ['Verify the fit','Measure top thickness, available cavity depth, hole centres, bushing diameter, thread length and knob style. Do not enlarge the guitar to force an unconfirmed fit.'],
 ['Build away from the finish','Mark the front and back of the template to avoid a mirror-image assembly. Label pickup leads by function using the manufacturer diagram. Map every ground and return before joining anything.'],
 ['Test on the template','Compare each selector path to the diagram. Check the pot sweeps and unwanted shorts. Refit without twisted leads and verify clearance before closing the cavity and testing.']],
 quiz:['What should you verify before installing a harness?','Control spacing and bushing fit','The colour of the capacitor'],link:'/les-paul-kits/',action:'Explore Les Paul kits'}
];
export const faults={
 silence:['No sound','Do all pickup positions go silent?', 'chain','switch'],
 chain:['Signal chain','Does another instrument work with the same cable and input?', 'jack','external'],
 jack:['Output','Does the sound cut in as the plug moves?', 'socket','common'],
 switch:['Selector','Does the fault follow one switch position, even with all controls up?', 'contact','volume'],
 volume:['Control sweep','Does moving a volume control cause a sudden dropout?', 'track','common'],
 noise:['Noise or hum','Does it follow one pickup or split position?', 'single','room'],
 room:['Surroundings','Does turning away from a screen or power supply reduce the noise?', 'interference','return'],
 single:['Pickup mode','Does it disappear in full humbucker mode?', 'pickup','contact'],
 dull:['Loss of treble','Does clarity return at full volume?', 'bleed','cable'],
 cable:['Cable loading','Does a shorter known-good cable restore clarity?', 'loading','tone'],
 balance:['Uneven output','Is the imbalance confined to one outer string or one pickup?', 'height','volume']
};
export const findings={
 external:['Check the external chain','Try a known-good lead and a working input before changing the guitar. Leave mains equipment closed.',0],
 socket:['Inspect the jack','Unplug and check that the nut is secure, the contacts align and the wires are not twisting. Trace tip and sleeve.',0],
 common:['Trace the common output','With the guitar disconnected, trace the output jack back to the master volume or selector. Check for trapped leads or a hot lug touching shielding.',0],
 contact:['Check the switched path','Compare continuity in a good and suspect position. Photograph connections before changing a switch or pickup.',0],
 track:['Test the pot','A dropout can come from the wiper or a loose lead. Compare the sweep with the pot isolated before ordering parts.',1],
 interference:['Compare locations','Move away from likely noise sources. Repeat at the same settings. A strong change suggests environmental interference.',0],
 return:['Inspect the return path','With everything disconnected, compare the ground path against the wiring drawing. Stop if the issue involves shocks or powered equipment.',0],
 pickup:['Check coil selection','Single-coil operation can reveal noise a full pair cancels. Compare full and split positions in a second location before changing wiring.',0],
 bleed:['Compare a bleed network','Try the same passage at volume 5 and 10. Model a bypass across input and wiper before deciding whether to fit one.',3],
 loading:['Model cable loading','Change cable capacitance while keeping other settings fixed. Length and cable design can both change the response.',4],
 tone:['Inspect the tone branch','Check the tone control sweep and actual pot and capacitor values. A short in the branch can cause a permanent roll-off.',4],
 height:['Compare the pickup gaps','Fret the last fret and measure both outer strings. Compare with your maker’s guidance before adjusting.',null]
};
export function diagram(kind){
 const body={
 path:'<path d="M24 84h48q0-34 16 0q0-34 16 0q0-34 16 0h32m0 0 64-24m0 24h34l10-14 18 28 18-28 18 28 12-14h76"/><circle cx="152" cy="84" r="4"/><circle cx="216" cy="84" r="4"/><circle cx="412" cy="84" r="9"/>',
 pot:'<circle cx="212" cy="77" r="56"/><circle cx="212" cy="77" r="28"/><path d="M183 125v17m29-9v9m29-17v17M212 100V77l20-33M183 142H69v-25m172 25h119v-25"/>',
 bleed:'<path d="M30 91H85l10-13 25 26 25-26 25 26 25-26 25 26 25-26 15 13h20v22m-18 0h36m-29 8h22m-15 8h8M68 91V28H185m0-15v30m14-30v30m0-15h155v106H170V102m-7 10 7-10 7 10M354 91h58"/><circle cx="68" cy="91" r="4"/><circle cx="354" cy="91" r="4"/>',
 cap:'<path d="M35 88H180m0-38v76m28-76v76m0-38h182"/><rect x="134" y="29" width="120" height="116" rx="20" opacity=".4"/>',
 solder:'<path d="M55 85H245V52h32v81h-32V87M170 30l60 45-13 13-66-42zM403 14L283 90l-10-13L366 7M254 68q-38 8-35 28h40z"/><path d="M20 73h110v24H20z" fill="#5a6255"/>'
 }[kind];
 const labels={path:['Pickup','Switch','Pot','Tip'],pot:['End','Wiper','End'],bleed:['Input','Bypass','Wiper'],cap:['Lead','Dielectric','Lead'],solder:['Wire','Solder & lug','Iron tip']}[kind];
 return `<figure class="plot"><svg role="img" aria-label="${labels.join(', ')}" viewBox="0 0 440 190"><g stroke="#edca8b" fill="none" stroke-width="3" stroke-linejoin="round">${body}</g><g font-size="15" fill="#a4e8d9" text-anchor="middle">${labels.map((t,i)=>`<text x="${56+i*328/(labels.length-1)}" y="173">${t}</text>`).join('')}</g></svg></figure>`;
}
