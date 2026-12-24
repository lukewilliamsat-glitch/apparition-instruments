import {buildIdentity,progressKey,highlightCheckpoint} from './guided-build.mjs';
import {routes,selectorTypes,planBuild,benchKey,benchIdentity,sessionKey,restorePlan,markTask} from './bench-plan.mjs';
import {makeVisual} from './bench-visual.mjs';

export function mountGuidedBuild({root,mount,storage,onStart,assembly=null}) {
  const doc=root.ownerDocument;
  const node=(tag,text,css)=>{
    const el=doc.createElement(tag);
    if(text!=null)el.textContent=text;
    if(css)el.className=css;
    return el;
  };
  const button=(copy,act,css)=>{
    const b=node('button',copy,css);b.type='button';b.addEventListener('click',act);return b;
  };
  const visual=makeVisual({node,button});
  const memory=new Map();
  let circuit,guide,identity,plan,state,last,phase='entry',open=false,confirmReset=false,storageOK=!!storage,first=true;
  const read=key=>{
    if(memory.has(key))return memory.get(key);
    try{return JSON.parse(storage.getItem(key));}catch{storageOK=false;return null;}
  };
  function store(key,value) {
    memory.set(key,structuredClone(value));
    try{storage.setItem(key,JSON.stringify(value));}catch{storageOK=false;}
  }
  function save() {
    last={route:plan.route,hardware:plan.hardware,identity};
    store(sessionKey(circuit,plan.route,plan.hardware),state);store(benchKey(circuit),last);
  }
  function start(route,hardware={}) {
    plan=planBuild(circuit,guide,route,hardware,assembly);
    let saved=read(sessionKey(circuit,route,hardware));
    if(!saved && route!=='kit') {
      // Keep pre-upgrade connection notes. A legacy kit used the scratch
      // sequence, so never count its internal joints as installation checks.
      const old=read(progressKey(buildIdentity(circuit)));
      if(old?.identity===buildIdentity(circuit)&&old.route===route)
        saved={version:4,identity,route,current:old.current,done:old.completed,later:old.skipped};
    }
    state=restorePlan(plan,saved);
    phase='active';open=false;confirmReset=false;onStart();save();render(true);
  }
  function act(action,id) {
    markTask(plan,state,action,id);
    if(state.finished)open=false;
    confirmReset=false;save();render(true);
  }
  function title(text) {
    const t=node('h3',text);t.tabIndex=-1;t.id='guided-checkpoint-title';return t;
  }
  function change(next) {
    phase=next;open=false;confirmReset=false;render(true);
  }
  const pad=n=>String(n).padStart(2,'0');
  const name=()=>circuit.state.guitar.replaceAll('-',' ').toUpperCase()+' · '+circuit.state.wiring+' wiring';
  function entry() {
    root.append(title('How are you building this guitar?'));
    if(last) {
      const resume=button('Resume '+routes[last.route]+' →',()=>start(last.route,last.hardware),'gb-primary');
      resume.dataset.resume='';root.append(resume);
    }
    const group=node('div',null,'gb-routes');
    for(const [route,img,subtitle] of [
      ['scratch','pot','Assemble the controls and wire each connection.'],
      ['kit','hero','Fit prewired controls and connect the remaining leads.']
    ]) {
      const b=button(null,()=>route==='kit'?change('options'):start(route),'gb-choice');
      b.dataset.route=route;
      const pic=node('img');pic.src='/visual/mastercraft/'+img+'.webp';pic.alt='';pic.loading='lazy';
      const copy=node('span');
      copy.append(node('strong',routes[route]),node('span',subtitle));
      b.append(pic,copy,node('span','↗','gb-go'));group.append(b);
    }
    root.append(group);
    const check=button('Check or modify existing wiring →',()=>start('check'),'gb-link');
    check.dataset.route='check';root.append(check);
  }
  function options() {
    const fields=node('fieldset',null,'gb-fields');
    fields.append(node('legend','What’s already in place?'));
    const choices={};
    function checkbox(key,text,checked=false) {
      const label=node('label'),box=node('input');
      box.type='checkbox';box.name=key;box.checked=checked;choices[key]=box;
      label.append(box,node('span',text));fields.append(label);return box;
    }
    root.append(title('Install an Apparition harness'),
      node('p','Use this route for a matching prewired control assembly. If your pots and tone parts are loose, choose Build from scratch.'));
    const previous=last?.route==='kit' ? last.hardware : {};
    if(circuit.components.some(p=>selectorTypes.has(p.type))) {
      checkbox('switchFitted','Selector already mounted',previous?.switchFitted);
      checkbox('switchWired','Switch leads already connected to the controls',previous?.switchWired);
    }
    if(circuit.components.some(p=>p.type==='jack'))checkbox('jackWired','Output jack already wired',previous?.jackWired);
    checkbox('pickupsFitted','All pickups already mounted',previous?.pickupsFitted);
    root.append(fields);
    const outcomes=node('p',null,'gb-outcomes');
    const prefs=()=>Object.fromEntries(Object.entries(choices).map(([name,box])=>[name,box.checked]));
    const refresh=()=>{
      const proposal=planBuild(circuit,guide,'kit',prefs(),assembly);
      outcomes.textContent=proposal.stages.length+' steps · '+name()+'. Check existing joints before making new ones.';
    };
    fields.addEventListener('change',refresh);refresh();
    const buttons=node('div',null,'gb-controls');
    const next=button('Use my prewired harness →',()=>start('kit',prefs()),'gb-primary');next.dataset.begin='kit';
    buttons.append(button('Back',()=>change('entry')),next);root.append(outcomes,buttons);
  }
  function status(entry) {
    return state.done.includes(entry.id)?'Checked':state.later.includes(entry.id)?'Skipped':'To do';
  }
  function endpoints(row) {
    const pair=node('div',null,'gb-ends');
    for(const side of ['from','to']){
      const [id,key]=row[side].split('.');
      const part=circuit.components.find(p=>p.id===id);
      const end=node('span');
      const lead=guide.pickups.find(p=>p.id===id)?.profile.wires[key]?.[1];
      end.append(node('strong',part.label),node('span',part.terminals[key].label));
      if(lead)end.append(node('em',lead));
      else if(['resistor','capacitor'].includes(part.type))end.append(node('em',part.value));
      if(side==='to')pair.append(node('span','→','gb-arrow'));
      pair.append(end);
    }
    return pair;
  }
  function description(entry) {
    const {row}=entry;
    return row?row.fromLabel+' → '+row.toLabel:plan.stages[entry.index].label;
  }
  function print() {
    const paper=node('article');paper.id='gb-print-sheet';
    paper.append(node('h1','Apparition Instruments · Guided Build'),node('p',routes[plan.route]+' · '+name()));
    for(const [index,stage] of plan.stages.entries()) {
      const heading=node('section');
      heading.append(node('h2',pad(index+1)+'  '+stage.label),node('p',stage.tip));paper.append(heading);
      for(const e of plan.entries.filter(e=>e.index===index)){
        const wrap=node('div',null,'gb-paper-entry');
        wrap.append(node('strong',state.done.includes(e.id)?'[✓] Checked':state.later.includes(e.id)?'[  ] Skipped':'[  ]'));
        if(e.row)wrap.append(endpoints(e.row));paper.append(wrap);
      }
    }
    paper.append(node('p','Marks record your own checks. Use Print diagram in the Wiring Generator for the complete wiring drawing.'));
    const cleanup=()=>{doc.body.classList.remove('gb-print');paper.remove();};
    doc.body.append(paper);doc.body.classList.add('gb-print');
    window.addEventListener('afterprint',cleanup,{once:true});
    try{window.print();}catch{cleanup();}
  }
  function checklist() {
    const list=node('div');list.id='build-guide-steps';
    for(const [index,stage] of plan.stages.entries()) {
      const group=node('section');
      const rows=plan.entries.filter(e=>e.index===index);
      const heading=node('h4');
      heading.append(node('span',pad(index+1)),node('strong',stage.label),node('span',rows.filter(e=>state.done.includes(e.id)).length+' / '+rows.length));
      group.append(heading);
      for(const e of rows) {
        const item=node('div',null,'gb-entry');
        const checked=state.done.includes(e.id);
        item.dataset.mark=status(e);item.dataset.task=e.id;
        if(e.id===state.current&&!state.finished)item.setAttribute('aria-current','step');
        if(e.id!=='@final'){
          const label=node('label'),box=node('input');box.type='checkbox';box.checked=checked;
          box.setAttribute('aria-label','Mark complete · '+description(e));
          label.append(box,node('span',status(e)));
          box.addEventListener('change',()=>{
            markTask(plan,state,'toggle',e.id);
            save();render();
            const updated=[...root.querySelectorAll('[data-task]')].find(row=>row.dataset.task===e.id);
            updated?.querySelector('input')?.focus({preventScroll:true});
          });
          item.append(label);
        }else item.append(node('span',status(e)));
        const go=button(null,()=>{open=false;act('jump',e.id);},'gb-inspect');
        go.append(e.row?endpoints(e.row):node('span',stage.tip),node('span','↗','gb-go'));
        item.append(go);group.append(item);
      }
      list.append(group);
    }
    root.append(list);
  }
  function progress() {
    const bar=node('div',null,'gb-progress');
    const tasks=node('output',state.done.length+' / '+plan.entries.length+' checked'+(state.later.length?' · '+state.later.length+' skipped':''));
    tasks.id='build-progress';tasks.setAttribute('aria-live','polite');
    const meter=node('progress');meter.max=plan.entries.length;meter.value=state.done.length;meter.setAttribute('aria-label','Progress');
    bar.append(node('strong',routes[plan.route]),tasks,meter);root.append(bar);
  }
  function active() {
    const n=plan.entries.findIndex(e=>e.id===state.current),entry=plan.entries[n],{row,index}=entry;
    const stage=plan.stages[index],lastTask=entry.id==='@final',missing=plan.entries.find(e=>e.id!=='@final'&&!state.done.includes(e.id));
    root.dataset.checkpoint=entry.id;
    const grid=node('div',null,'gb-grid'),card=node('div',null,'gb-task'),plate=node('div',null,'gb-visual');
    const cap='Step '+pad(index+1)+' / '+pad(plan.stages.length);
    const flag=node('div',null,'gb-kicker');
    flag.append(node('span',cap),node('span',status(entry)));
    card.append(flag,title(stage.label),node('p',stage.tip));
    if(row) {
      const count=stage.entries.findIndex(e=>e.id===entry.id)+1;
      card.append(node('div',(stage.verify?'Check':'Connection')+' '+count+' / '+stage.entries.length,'gb-label'),endpoints(row));
      const detail=stage.verify?'Trace this connection and check the joint against the diagram.':
        row.kind==='local-series'&&circuit.state.guitar==='prs'?'Keep the series junction accessible for its selector connection. Insulate the finished joint.':
        row.kind==='local-series'?row.method:
        row.kind==='pickup-series-lead'?'Route the insulated series junction to the switch common shown.':
        row.casings.length?'Use the indicated casing as the ground point. Keep stray strands clear.':'';
      if(detail)card.append(node('p',detail,'gb-method'));
    }
    if(lastTask&&missing) {
      const count=plan.entries.filter(e=>e.id!=='@final'&&!state.done.includes(e.id)).length;
      card.append(button('Review '+count+' outstanding '+(count===1?'check':'checks')+' →',()=>act('jump',missing.id),'gb-primary'));
    }
    visual.mount(plate,circuit,stage,row);
    grid.append(card,plate);root.append(grid);
    const controls=node('div',null,'gb-controls');
    const previous=button('← Previous',()=>act('back'));previous.disabled=n===0;controls.append(previous);
    if(!lastTask)controls.append(button('Skip for now',()=>act('later'),'gb-link'));
    const next=button(lastTask?'Confirm final tests':state.done.includes(entry.id)?'Next →':stage.verify?'Checked · Next →':'Done · Next →',()=>act('done'),'gb-primary');
    next.dataset.next='';next.disabled=!!(lastTask && missing);
    controls.append(next);root.append(controls);
    const tools=node('div',null,'gb-controls');
    const chooser=node('select');chooser.setAttribute('aria-label','Go to a step');
    for(const [i,s] of plan.stages.entries()){
      const option=node('option',pad(i+1)+'  '+s.label);
      option.value=s.id;option.selected=i===index;chooser.append(option);
    }
    chooser.addEventListener('change',()=>{
      const s=plan.stages.find(x=>x.id===chooser.value);
      act('jump',(s.entries.find(e=>!state.done.includes(e.id))||s.entries[0]).id);
    });
    const diagram=button(row?'Show wire on diagram ↓':'View diagram ↓',()=>{
      onStart();repaint();
      const viewport=doc.getElementById('generator-viewport');viewport?.scrollIntoView({block:'center'});
      if(row){
        const wire=[...mount.querySelectorAll('[data-wire]')].find(g=>g.dataset.wire===row.id);
        wire?.focus({preventScroll:true});wire?.scrollIntoView({block:'center',inline:'center'});
      }
    },'gb-link');
    tools.append(chooser,diagram);root.append(tools);
  }
  function footer() {
    const nav=node('div',null,'gb-footer');
    const list=button(open?'Hide checklist':'View checklist',()=>{
      open=!open;render();
      const footer=root.querySelector('.gb-footer');footer.querySelector('[aria-expanded]')?.focus({preventScroll:true});
      if(open)footer.scrollIntoView({block:'start'});
    });
    list.setAttribute('aria-expanded',String(open));
    if(open)list.setAttribute('aria-controls','build-guide-steps');
    nav.append(list,button('Print checklist',print),button('Change route',()=>change('entry'),'gb-link'),
      button('Reset progress',()=>{confirmReset=!confirmReset;render();root.querySelector('.gb-reset button')?.focus();},'gb-link'));
    root.append(nav);
    if(confirmReset){
      const ask=node('div',null,'gb-reset');
      ask.append(node('p','Clear the checks for this route and setup on this device?'),
        button('Keep checks',()=>{confirmReset=false;render();}),
        button('Clear checks',()=>{state=restorePlan(plan,null);open=false;confirmReset=false;save();render(true);}));
      root.append(ask);
    }
    if(open)checklist();
  }
  function repaint() {
    const current=phase==='active'&&!state?.finished?plan?.entries.find(e=>e.id===state.current):null;
    highlightCheckpoint(mount,current?.row||null);
  }
  function render(focus=false) {
    root.replaceChildren();root.className='guided-build';delete root.dataset.checkpoint;
    root.dataset.buildPhase=phase==='active'?(state.finished?'complete':state.current==='@final'?'inspection':'active'):phase;
    if(phase!=='active'||state.finished)visual.reset();
    if(phase==='entry')entry();
    else if(phase==='options')options();
    else {
      progress();
      if(state.finished) {
        root.append(title('Build complete'),node('p','You’ve confirmed every step for this circuit. Keep a copy of your checks with the guitar.'),
          button('Review from the beginning',()=>act('jump','@prepare')));
      } else active();
      footer();
    }
    const note=storageOK?'Checks save on this device for each wiring setup and route.':'Device storage unavailable. Keep this tab open to retain your checks.';
    root.append(node('small',note+' Only you can verify the work on your guitar.'));
    repaint();
    if(focus){
      const h=root.querySelector('h3');h?.focus({preventScroll:true});
      const top=root.getBoundingClientRect().top;
      if(top<0||top>innerHeight*.4)root.scrollIntoView({block:'start'});
    }
  }
  window.addEventListener('pagehide',e=>{if(!e.persisted)visual.reset();});
  return {
    update(c,g) {
      circuit=c;guide=g;const key=benchIdentity(c);
      if(identity!==key){
        identity=key;state=null;plan=null;open=false;confirmReset=false;phase='entry';
        const previous=read(benchKey(c));
        last=previous?.identity===identity&&Object.hasOwn(routes,previous.route)?previous:null;
      }
      render();
      if(first&&root.closest('[data-guided-entry]'))requestAnimationFrame(()=>{
        if(!root.closest('[hidden]')&&!location.hash&&!scrollY)root.parentElement.scrollIntoView({block:'start'});
      });
      first=false;
    },
    repaint,getState:()=>state
  };
}
