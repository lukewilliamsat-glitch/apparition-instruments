import {pennies,scenario,underTarget} from './planning.mjs?v=omni2';

const names={WEBSITE:'Website · Stripe',EBAY:'eBay'};
const channels=Object.keys(names);
const sterling=new Intl.NumberFormat('en-GB',{style:'currency',currency:'GBP'});
const asGBP=n=>n==null?'Unavailable':sterling.format(n/100);
const plain=n=>n==null?'':(n/100).toFixed(2);
const pct=n=>(n/100).toFixed(2)+'%';
const delta=n=>(n>0?'+':'')+asGBP(n);
const whole=v=>/^\d{1,6}$/.test(v)?Number(v):NaN;
const tone=(node,amount)=>{node.dataset.sign=amount<0?'negative':amount>0?'positive':'neutral';return node;};
const heading=(n,one,many)=>n+' '+(n===1?one:many);
const inputLabels={
 quantity:'Items per order',cost:'Unit cost £',packaging:'Packaging £',other:'Other direct costs £',
 target:'Target per order £',margin:'Target margin %',volume:'Planned orders',overhead:'Period overhead £',
 price:'Unit price £',postage:'Actual postage £',buyerPostage:'Buyer postage £',fixed:'Fixed fees £',
 fee:'Channel fees %',ad:'Advertising %',discount:'Discount %',threshold:'Free delivery from £'
};

export function pricingPanel(d,{e,range,evidence,sku,productId,download}){
 const summary=evidence?.state==='loaded'?evidence.pricing:null;
 const products=summary?.products||[];
 const requested=typeof sku==='string'&&sku.trim()&&sku.length<=200?sku:null;
 const requestedId=typeof productId==='string'&&productId.trim()&&productId.length<=200?productId:null;
 const requestedLabel=requested||requestedId;
 const matches=requestedLabel?products.filter(x=>(!requested||x.sku===requested)&&(!requestedId||x.id===requestedId)):[];
 const main=e('details',null,'oi');main.id='channel-pricing';
 const title=e('summary'),headline=e('span',null,'oi-title');
 headline.append(e('small','OMNISCIENCE II'),e('strong','Channel pricing'));
 const headlineInfo=e('span',null,'oi-headline');
 title.append(headline,headlineInfo);main.append(title);
 main.open=!!requestedLabel;
 const content=e('div',null,'oi-body');main.append(content);
 const text=s=>e('p',s,'oi-note'),layout=(type='oi-grid')=>e('div',null,type);
 const action=(label,handler)=>{
  const button=e('button',label);button.type='button';button.addEventListener('click',handler);return button;
 };
 const line=(parent,title,value,sign)=>{
  const row=layout('oi-line'),n=e('strong',value);
  if(sign!=null)tone(n,sign);
  row.append(e('span',title),n);parent.append(row);
 };
 const block=(heading,caption)=>{
  const item=layout('oi-block');item.append(e('h3',heading));if(caption)item.append(text(caption));return item;
 };
 const intro=block('Product performance',range.from+' to '+range.to+' · GBP website and eBay orders. Tests and archived orders are excluded.');
 content.append(intro);
 const menu=layout('oi-menu'),where=e('label','SKU or product ID'),select=e('select');select.name='pricing-product';
 const option=(key,label)=>{const x=e('option',label);x.value=key;select.append(x);};
 option('',requestedLabel&&!matches.length?'Manual · '+requestedLabel:'Manual product');
 products.forEach((p,i)=>option(i,p.title));
 if(requestedLabel&&matches.length===1)select.value=String(products.indexOf(matches[0]));
 else if(!requestedLabel&&products.length)select.value='0';
 const getProduct=()=>select.value===''?null:products[Number(select.value)];
 const sourceLink=e('a','Open purchasing ↗');sourceLink.target='_blank';sourceLink.rel='noopener noreferrer';
 where.append(select);menu.append(where,sourceLink);intro.append(menu);
 if(requestedLabel&&matches.length!==1)intro.append(text(matches.length?'Several records match this link. Select the appropriate historical variant.':'No exact product match in this period. Try a wider period or enter a manual scenario.'));
 if(!summary)intro.append(text(evidence?.state==='limited'?'Select a period with 500 or fewer orders for recorded results.':'Current commercial evidence unavailable. You can still model a manual scenario.'));
 else if(!products.length)intro.append(text('No identified GBP sales on these channels in this period.'));
 const variants=layout('oi-variants');intro.append(variants);
 const observed=layout('oi-pair'),alerts=e('details',null,'oi-inset'),alertTitle=e('summary'),alertList=layout('oi-list');
 alerts.append(alertTitle,alertList);intro.append(observed,alerts);
 if(summary)intro.append(text('Only complete single-line orders count towards realised contribution, including refunds. Estimated costs, mixed orders and unresolved charges stay separate. '+summary.unidentified+' unidentified lines or orders omitted. '+summary.outside+' orders outside these channels or GBP.'));
 const plan=block('Price a sale','Model the same product on both channels. One matched pair counts as one selling unit. Enter a known zero where there is no charge. Changes stay here and clear when you reload the period.');
 const common=layout(),form=e('form'),fields={},sources=text(''),formActions=layout('oi-actions'),terms=layout('oi-pair');
 form.addEventListener('submit',ev=>ev.preventDefault());
 const f=(parent,key,initial='',channel='')=>{
  const label=e('label',inputLabels[key]),input=e('input');
  input.type='text';input.autocomplete='off';input.maxLength=12;input.name=(channel?channel+'-':'')+key;
  input.setAttribute('aria-label',(channel?names[channel]+' · ':'')+inputLabels[key]);
  input.inputMode=['quantity','volume'].includes(key)?'numeric':'decimal';
  input.value=String(initial);input.required=key!=='threshold';input.placeholder=key==='threshold'?'No threshold':'Required';
  label.append(input);parent.append(label);fields[input.name]=input;
 };
 for(const [key,val] of Object.entries({cost:'',quantity:1,packaging:'',other:'0.00',target:'0.00',margin:'0.00',volume:100,overhead:'0.00'}))f(common,key,val);
 plan.append(form);form.append(sources,common,text('Packaging, postage and other direct costs apply once per order. Use other costs for labour or extra deductions. The overhead covers the whole volume projection.'));
 for(const channel of channels){
  const fieldset=e('fieldset'),grid=layout();
  fieldset.append(e('legend',names[channel]),grid);
  for(const [key,val] of Object.entries({price:'',postage:'',buyerPostage:'',threshold:'',fee:'',fixed:'',ad:'0.00',discount:'0.00'}))f(grid,key,val,channel);
  terms.append(fieldset);
 }
 form.append(terms,formActions);
 const match=action('Copy eBay price and postage to website',()=>{
  for(const key of ['price','buyerPostage','postage'])fields['WEBSITE-'+key].value=fields['EBAY-'+key].value;
  compute();
 });
 const welcome=action('Try APPARITION10',()=>{fields['WEBSITE-discount'].value='10.00';compute();});
 formActions.append(match,welcome,action('Restore recorded price and cost',()=>{seed();compute();}));
 form.append(text('APPARITION10 replaces the website discount with 10% for an eligible first order in this model only. It does not activate the campaign. Percentage fees and ads use the customer total including postage, rounded up together. Use your own inclusive rates. A blank threshold keeps buyer postage, while £0 makes it free.'));
 content.append(plan);
 const results=block('Contribution per order'),gap=e('p',null,'oi-gap'),cards=layout('oi-pair'),volume=layout('oi-volumes');
 gap.setAttribute('role','status');results.append(gap,cards,volume);
 const output=[];
 const save=action('Export price comparison',()=>download('channel-pricing',output));
 results.append(save);
 const notes=e('details',null,'oi-inset');
 notes.append(e('summary','How the estimates work'),
  text('For this quantity, the minimum unit price meets both the target per order and the margin on customer payment. The calculation checks either side of the delivery threshold. A higher price can lose the buyer postage, so recheck the chosen amount. Prices above £1 million are outside the model.'),
  text('A discount applies to the whole item subtotal, rounded to the nearest penny with at least 1p left per unit. Free delivery is tested after discount. The suggested free delivery point is the first subtotal where this product and all larger quantities through 99 meet both targets with postage absorbed. Review mixed baskets separately.'),
  text('The maximum advertising rate replaces the entered advertising rate. Fixed fees and other channel rates stay the same. These are scenarios with flat charges per order. Add likely deductions yourself. They do not change listings, checkout prices or the ledger.'));
 results.append(notes);content.append(results);
 function seed(){
  const p=getProduct(),manual=!p&&!matches.length;
  // Always carry the selected ID when present. An older SKU may now
  // identify a different product, even when the original SKU is blank.
  const key=p?.sku||(manual?requested:null),id=p?.id||(manual?requestedId:null);
  const link=new URLSearchParams({view:'planning'});
  if(key)link.set('sku',key);
  if(id)link.set('productId',id);
  sourceLink.hidden=!key&&!id;
  if(!sourceLink.hidden)sourceLink.href='/admin/ironclad/?'+link;
  else sourceLink.removeAttribute('href');
  observed.replaceChildren();observed.hidden=!p;
  variants.replaceChildren();
  const related=id?products.filter(x=>x.id===id&&x!==p):[];
  variants.hidden=!related.length;
  if(related.length){
   variants.append(text('Other historical SKUs share product ID '+id+'. Their costs and prices are kept separate. Check the selling unit before comparing.'));
   const buttons=layout('oi-actions');
   for(const other of related)buttons.append(action(other.title,()=>{
    select.value=String(products.indexOf(other));seed();compute();select.focus();
   }));
   variants.append(buttons);
  }
  fields.cost.value=plain(p?.averageCost);
  for(const channel of channels){
   const x=p?.[channel];
   fields[channel+'-price'].value=plain(x?.average);
   if(!p)continue;
   const article=layout('oi-card');article.append(e('h4',names[channel]));
   if(!x.orders)article.append(text('No orders in the selected period.'));
   else{
    const total=x.covered?x.contribution:null;
    article.append(tone(e('strong',asGBP(total),'oi-total'),total??0),text('Contribution · '+x.covered+' of '+x.orders+' orders covered'));
    line(article,'Sold units · gross',String(x.units));
    line(article,'Line sales · gross',asGBP(x.lines));
    line(article,'Average sale per unit',asGBP(x.average));
    article.append(text(x.mixed+' mixed · '+x.estimated+' estimated · '+x.review+' unresolved · '+x.refunded+' with refunds on single lines'));
   }
   observed.append(article);
  }
 }
 let priorTarget;
 function review(target){
  if(priorTarget===target)return;
  priorTarget=target;
  alertList.replaceChildren();
  if(!summary||!products.length||target==null){
   alerts.hidden=true;headlineInfo.textContent=target==null?'Check your target':'Manual comparison';return;
  }
  const rows=underTarget(summary,target);
  const covered=products.filter(p=>p.WEBSITE.covered||p.EBAY.covered).length;
  const note=target===0?'losses':'below '+asGBP(target)+' per order';
  headlineInfo.textContent=covered+' of '+heading(products.length,'product','products')+' with evidence · '+heading(rows.length,'combination','combinations')+' '+(target===0?'at a loss':'below target');
  alerts.hidden=false;
  alertTitle.textContent='Review '+heading(rows.length,'product and channel','product and channel combinations')+' · '+note;
  alertList.append(text('Ranked by total shortfall against the £ target for covered single-line orders only. Results exclude fixed overheads. Products with no complete orders cannot be ranked.'));
  if(!rows.length)alertList.append(text(covered?'No covered combinations below target.':'No orders with complete evidence to rank.'));
  for(const row of rows){
   const a=action(row.title+' · '+names[row.channel],()=>{
    select.value=String(row.index);seed();compute();select.focus();
   });
   const item=layout('oi-row');
   item.append(a,text(row.covered+' of '+row.orders+' orders · '+asGBP(row.contribution)+' contribution'),
    tone(e('strong',asGBP(row.shortfall)+' short'),-1));
   alertList.append(item);
  }
 }
 function card(channel,input,model){
  const article=layout('oi-card'),o=model.now;
  article.append(e('h4',names[channel]),tone(e('strong',asGBP(o.contribution),'oi-total'),o.contribution),
   tone(e('span',(100*o.contribution/o.gross).toFixed(2)+'% · '+(o.met?'Meets targets':'Below target'),'oi-badge'),o.met?1:-1));
  const cost=input.cost*input.quantity+input.postage+input.packaging+input.other;
  line(article,'Buyer pays',asGBP(o.gross));
  line(article,'Discount applied',asGBP(o.discount));
  line(article,'Buyer postage',asGBP(o.delivery)+(o.free?' · free':''));
  line(article,'Channel fees with ads',asGBP(o.fees));
  line(article,'Product and fulfilment',asGBP(cost));
  const low=n=>n==null?'No viable price':asGBP(n);
  article.append(e('h5','Pricing limits'));
  line(article,'Break-even price per unit',low(model.breakEven));
  line(article,'Minimum price per unit',low(model.minimum.price));
  if(input.threshold!==null)line(article,'Minimum in free delivery band',low(model.minimum.free));
  line(article,'Maximum ad rate',o.maxAd==null?'No headroom at 0%':pct(o.maxAd),o.maxAd==null?-1:o.maxAd-input.ad);
  line(article,'Free delivery viable from',model.threshold?asGBP(model.threshold.spend)+' · '+heading(model.threshold.units,'unit','units'):'None through 99 units');
  article.append(e('h5','Change in contribution'));
  const impact=(label,outcome)=>line(article,label,delta(outcome.contribution-o.contribution),outcome.contribution-o.contribution);
  impact('Remove discount',model.withoutPromo);
  if(channel==='WEBSITE')impact('Replace with 10% welcome',model.withWelcome);
  impact('Always charge buyer postage',model.alwaysPaid);
  impact('Always deliver free',model.alwaysFree);
  article.append(e('h5','Order volume'));
  line(article,'Orders to cover overhead',!input.overhead?'None entered':model.overheadOrders==null?'Not attainable':String(model.overheadOrders));
  for(const v of model.volume)line(article,heading(v.orders,'order','orders')+' after overhead',asGBP(v.after),v.after);
  return article;
 }
 function compute(){
  const p=getProduct();
  const matched=p&&p.averageCost!=null&&fields.cost.value===plain(p.averageCost);
  sources.textContent=(p?'Price and cost suggestions use this exact historical variant and complete single-line orders without refunds. Check both before using them. ':'')+
   (matched?'Unit cost uses '+asGBP(p.averageCost)+' across '+heading(p.WEBSITE.costUnits+p.EBAY.costUnits,'covered unit','covered units')+'.':
    fields.cost.value?'Unit cost uses your entry.':'Enter the cost of one selling unit, including both parts of a pair.')+
    ' All other costs and fee rates are your assumptions.';
  const values={},errors={},commonErrors=[];
  for(const [name,el] of Object.entries(fields)){
   const [group,key]=name.includes('-')?name.split('-'):[null,name];
   el.removeAttribute('aria-invalid');
   try{
    const raw=el.value.trim();
    if(key==='threshold'&&!raw){values[name]=null;continue;}
    const number=['quantity','volume'].includes(key)?whole(raw):pennies(raw);
    if((key==='volume'&&!(number>=1&&number<=100000))||(key==='quantity'&&!(number>=1&&number<=99))||
      (key==='price'&&number===0)||(['discount','margin','fee','ad'].includes(key)&&number>=10000))throw Error();
    values[name]=number;
   }catch{
    if(el.value.trim())el.setAttribute('aria-invalid','true');
    const list=group?(errors[group]??=[]):commonErrors;
    list.push(inputLabels[key]);
   }
  }
  review(values.target??null);
  const outcomes={};
  output.splice(0);cards.replaceChildren();volume.replaceChildren();
  for(const channel of channels){
   const input={};
   for(const [key,n] of Object.entries(values)){
    if(!key.includes('-'))input[key]=n;
    else if(key.startsWith(channel+'-'))input[key.slice(channel.length+1)]=n;
   }
   const required=[...commonErrors,...(errors[channel]||[])];
   let problem='';
   if(required.length)problem='Enter or check '+required.join(', ')+'.';
   else try{
    const model=scenario(input);
    outcomes[channel]={input,model};
    cards.append(card(channel,input,model));
   }catch(error){problem=error.message;}
   if(problem){
    const panel=layout('oi-card');
    panel.append(e('h4',names[channel]),text(problem));cards.append(panel);
   }
  }
  const direct=outcomes.WEBSITE,market=outcomes.EBAY;
  save.hidden=!(direct&&market);
  if(save.hidden){
   gap.textContent='Complete both channels for a side-by-side comparison.';
   return;
  }
  const diff=direct.model.now.contribution-market.model.now.contribution;
  gap.textContent=diff===0?'Both channels produce the same contribution.':
   (diff>0?'Website':'eBay')+' yields '+asGBP(Math.abs(diff))+' more per order, or '+asGBP(Math.abs(diff)*values.volume)+' across '+heading(values.volume,'order','orders')+'.';
  volume.append(text('Projected results assume identical orders and one deduction for the entered overhead. Figures exclude any taxes, labour, returns or other costs you have not entered.'));
  output.push(['SKU or product',p?.title||(!matches.length&&requestedLabel)||'Manual product'],['Period',range.from,range.to],['Scenario in GBP','Website','eBay']);
  for(const [key,label] of Object.entries(inputLabels)){
   const cell=x=>x==null?'No threshold':['quantity','volume'].includes(key)?x:plain(x);
   output.push([label,cell(direct.input[key]),cell(market.input[key])]);
  }
  for(const [label,fn] of [['Contribution',m=>m.now.contribution],['Break-even unit price',m=>m.breakEven],['Minimum unit price',m=>m.minimum.price],['Max ad %',m=>m.now.maxAd],['Minimum free spend',m=>m.threshold?.spend]]){
   output.push([label,...channels.map(c=>plain(fn(outcomes[c].model)))]);
  }
  for(const v of direct.model.volume)output.push([v.orders+' orders after overhead',...channels.map(c=>plain(outcomes[c].model.volume.find(row=>row.orders===v.orders).after))]);
 }
 select.addEventListener('change',()=>{seed();compute();});
 form.addEventListener('input',compute);
 seed();compute();
 return main;
}
