(() => {
 'use strict';
 // No file input or file/drop/paste ingestion. Only a frame from this live stream.
 window.cleanPlanCamera=Object.freeze({async open(video){
  if(!navigator.mediaDevices?.getUserMedia)throw new Error('Kamera krever HTTPS og en støttet nettleser.');
  const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
  const stop=()=>{stream.getTracks().forEach(t=>t.stop());video.srcObject=null;};
  try{video.muted=true;video.playsInline=true;video.srcObject=stream;await video.play();}catch(e){stop();throw e;}
  return {stop,async capture(){
   if(stream.getVideoTracks()[0]?.readyState!=='live'||!video.videoWidth||!video.videoHeight)throw new Error('Kameraet er ikke klart.');
   const canvas=document.createElement('canvas'),scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight));
   canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);
   canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.88));
   if(!blob?.size||blob.type!=='image/jpeg')throw new Error('Bildet kunne ikke tas.');return blob;
  }};
 }});
})();
