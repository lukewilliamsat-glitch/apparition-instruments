   const picker=el('div',null,'part-picker'),list=el('div',null,'part-results');
   const input=search.i;
   list.id='parts-'+crypto.randomUUID();list.setAttribute('role','listbox');list.hidden=true;
   input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');
   input.setAttribute('aria-controls',list.id);input.setAttribute('aria-expanded','false');
   input.placeholder='Search by name or SKU';input.autocomplete='off';
   picker.append(search.wrap,list);
   let chosen=l.component_id||'',rows=[],serial=0,timer,index=-1;
   const choice={value:()=>chosen,i:input};
   function close(){
    serial++;clearTimeout(timer);list.hidden=true;input.setAttribute('aria-expanded','false');
    input.removeAttribute('aria-activedescendant');index=-1;
   }
   function pick(x){
    close();chosen=x.component_id;input.value=defaultChoice(x)[1];
    part.i.value=x.part_no||'';input.setCustomValidity('');
    input.dispatchEvent(new Event('change',{bubbles:true}));
   }
   function show(results){
    index=-1;rows=results;list.replaceChildren();input.removeAttribute('aria-activedescendant');
    for(const [i,x] of rows.entries()){
     const o=el('div',defaultChoice(x)[1]);o.id=list.id+'-'+i;o.setAttribute('role','option');
     o.addEventListener('mousedown',e=>e.preventDefault());
     o.addEventListener('click',()=>pick(x));list.append(o);
    }
    if(!rows.length)list.append(el('p','No matching components'));
    list.hidden=false;input.setAttribute('aria-expanded','true');
   }
   async function find(term){
    const ticket=++serial;
    try{
     const results=await read('purchaseChoices',{q:term,limit:25,supplierId:supplier.value()||undefined});
     if(ticket===serial&&row.isConnected&&document.activeElement===input)show(results);
    }catch(e){if(ticket===serial&&e.name!=='AbortError')report(e);}
   }
   input.required=true;
   if(chosen)input.value=defaultChoice(initialChoices.find(x=>x.component_id===chosen)||l)[1];
   input.addEventListener('focus',()=>{input.select();if(!chosen&&!input.value)show(initialChoices);find(chosen?'':input.value.trim());});
   input.addEventListener('click',()=>{if(list.hidden)find(chosen?'':input.value.trim());});
   input.addEventListener('input',()=>{
    close();chosen='';part.i.value='';input.setCustomValidity('Choose a matching component.');
    timer=setTimeout(()=>find(input.value.trim()),160);
   });
   input.addEventListener('blur',close);
   input.addEventListener('keydown',e=>{
    if(e.key==='Escape'){close();return;}
    if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&rows[index])pick(rows[index]);return;}
    if(!['ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    if(list.hidden){find(chosen?'':input.value.trim());return;}
    if(!rows.length)return;
    index=e.key==='ArrowDown'?(index+1)%rows.length:index<=0?rows.length-1:index-1;
    Array.from(list.children).forEach((o,i)=>o.setAttribute('aria-selected',String(i===index)));
    const option=list.children[index];input.setAttribute('aria-activedescendant',option.id);option.scrollIntoView({block:'nearest'});
   });
