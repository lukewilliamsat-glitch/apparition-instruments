import {Group} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {specimens} from './specimens.mjs';
const models=new Map(),pending=new Map();
export function preloadTrinity(id){
 if(!specimens[id])throw Error('Unknown specimen');
 if(!pending.has(id))pending.set(id,new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(specimens[id].url).then(g=>{g.scene.name=id;models.set(id,g.scene);return g.scene;}).catch(error=>{pending.delete(id);throw error;}));
 return pending.get(id);
}
export function createTrinity(id){const model=models.get(id);if(!model)throw Error('Specimen not loaded');const group=new Group(),clone=model.clone(true);clone.scale.setScalar(100);group.add(clone);group.userData.asset=id;return group;}
