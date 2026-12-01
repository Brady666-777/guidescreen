const enable=document.getElementById('enable'),result=document.getElementById('result');
document.addEventListener('keydown',e=>{
  if(!e.isComposing && e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code==='KeyM' || (!e.code && e.key.toLowerCase()==='m'))){
    e.preventDefault();if(!e.repeat && !enable.disabled)enable.click();
  }
});
enable.addEventListener('click',async()=>{
  enable.disabled=true;
  result.textContent='Waiting for Chrome’s microphone permission. Choose Allow when prompted.';
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    for(const track of stream.getTracks())track.stop();
    result.textContent='Microphone access enabled. Close this tab, return to your webpage, and press Alt+V or Speak in GuideScreen.';
    enable.textContent='Microphone enabled';
  }catch(error){
    const messages={
      NotAllowedError:'Microphone permission was denied or dismissed. Open this tab’s site controls and allow Microphone, then try again. If Chrome is blocked in Windows microphone privacy settings, enable it there too.',
      NotFoundError:'No microphone was found. Connect a microphone, then try again.',
      NotReadableError:'The microphone could not be opened. Check Windows microphone settings or whether another application is using it.'
    };
    result.textContent=messages[error.name] || 'Could not access the microphone. Check Chrome and Windows microphone settings, then try again.';
    enable.disabled=false;
  }
});
