export function pending(kind){
 const key='apparition.lab.open.'+kind;
 try{const value=sessionStorage.getItem(key);sessionStorage.removeItem(key);return value}catch{return null}
}
