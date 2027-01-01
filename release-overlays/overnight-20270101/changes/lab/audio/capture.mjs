
// Capture a bounded mono take, forwarding only blocks requested by a button.
// The output buffer remains silent.
class Capture extends AudioWorkletProcessor{
 constructor(){
  super();this.remaining=0;
  this.port.onmessage=({data})=>{
   this.remaining=Math.min(sampleRate*16,Math.max(0,Math.round(data.duration*sampleRate)));
   this.id=data.id;this.used=0;this.block=new Float32Array(4096)
  }
 }
 process(inputs){
  const mono=inputs[0]?.[0];
  if(!mono||!this.remaining)return true;
  let i=0;
  while(i<mono.length&&this.remaining){
   const n=Math.min(this.remaining,mono.length-i,this.block.length-this.used);
   this.block.set(mono.subarray(i,i+n),this.used);this.used+=n;this.remaining-=n;i+=n;
   if(!this.remaining||this.used===this.block.length){
    const block=this.block.subarray(0,this.used);
    this.port.postMessage({id:this.id,block,done:!this.remaining},[block.buffer]);
    this.block=new Float32Array(4096);this.used=0
   }
  }
  return true
 }
}
registerProcessor('apparition-scope',Capture);
