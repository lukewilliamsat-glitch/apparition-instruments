export function summaryState(summary){
 if(!summary)return 'Not recorded';
 if(summary.error||summary.status==='Needs review'&&summary.calculation?.status!=='incomplete')return 'Requires attention';
 if(summary.calculation?.status==='incomplete')return 'Incomplete';
 return summary.status;
}
export function createSummaryLoader({read,onRows,onStatus}){
 let generation=0,controller=null,scope='',ended=false;
 return {
  async load(ids){
   const key=ids.join('|');if(key===scope||ended)return;
   controller?.dispose();const current=++generation;scope=key;
   if(!ids.length){onStatus('');return;}
   const repository=read();controller=repository;
   onStatus('Loading financial summaries…');
   try{
    for(let offset=0;offset<ids.length;offset+=50){
     const selected=ids.slice(offset,offset+50),value=await repository.batch(selected);
     if(ended||generation!==current)return;
     onRows(selected,value.records,value.complete);
    }
    onStatus('Financial summaries loaded.');
   }catch(error){
    if(!ended&&generation===current){scope='';onStatus(error.message||'Financial summaries unavailable.');}
   }finally{repository.dispose();if(controller===repository)controller=null;}
  },
  invalidate(){scope='';},
  dispose(){ended=true;generation++;controller?.dispose();}
 };
}
