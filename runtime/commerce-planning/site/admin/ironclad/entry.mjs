import {mountArmoury} from './app.mjs?build=ironclad-vii';
import {createArmouryRepository} from './repository.mjs?build=ironclad-vii';
const root=document.querySelector('#armoury');
const mounted=mountArmoury(root,createArmouryRepository());
document.addEventListener('admin:conceal',()=>{mounted.dispose();root.replaceChildren();},{once:true});
