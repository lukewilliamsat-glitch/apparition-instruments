import {startKitBuilder} from './builder-shell.mjs?build=velocity-393d6678be88b245';
import {createKitFamilyRepository} from './family-repository.mjs?build=forge2';
import {deploymentPath} from '../deployment.mjs?build=afbac1358e782b588d222960eebb03f170a026bb';

const slug=new URLSearchParams(location.search).get('family')||document.querySelector('[data-kit-family]')?.dataset.kitFamily;
const repository=createKitFamilyRepository(),family=slug?await repository.builder(slug).catch(()=>null):null;
const route=family?new URL(deploymentPath(family.route),location.origin):null;
if(route&&route.pathname!==location.pathname){
 const params=new URLSearchParams(location.search);params.delete('family');for(const [key,value] of params)route.searchParams.set(key,value);location.replace(route.pathname+route.search);
}else await startKitBuilder(slug,{repository:family?{builder:async()=>family}:repository});
