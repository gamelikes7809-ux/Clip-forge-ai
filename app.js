const $ = id => document.getElementById(id);
const fileInput=$("file"), player=$("player"), videoWrap=$("videoWrap");
let sourceUrl=null, duration=0, clips=[], suggestions=[];
let audioContext=null;

function setStatus(msg){$("exportStatus").textContent=msg}
function fmt(t){const m=Math.floor(t/60),s=(t%60).toFixed(1);return `${m}:${s.padStart(4,"0")}`}
function updateButtons(){
  const has=!!sourceUrl;
  $("scan").disabled=!has; $("add").disabled=!has;
  $("useCurrent").disabled=!has; $("clearSuggestions").disabled=!suggestions.length;
  $("export").disabled=!clips.length; $("clearClips").disabled=!clips.length;
}
fileInput.addEventListener("change",()=>{
  const f=fileInput.files?.[0]; if(!f)return;
  if(sourceUrl)URL.revokeObjectURL(sourceUrl);
  sourceUrl=URL.createObjectURL(f); player.src=sourceUrl; videoWrap.classList.remove("hidden");
  $("fileInfo").textContent=`${f.name} · ${(f.size/1024/1024).toFixed(1)} MB`;
  player.onloadedmetadata=()=>{duration=player.duration;$("start").value=0;$("end").value=Math.min(20,duration).toFixed(1);updateButtons()};
  $("suggestions").textContent="Ready. Scan the audio or choose a moment manually.";
  suggestions=[];renderSuggestions();updateButtons();
});
$("useCurrent").addEventListener("click",()=>{
  const t=player.currentTime;
  $("start").value=Math.max(0,t-5).toFixed(1);
  $("end").value=Math.min(duration,t+15).toFixed(1);
});
$("add").addEventListener("click",()=>{
  const s=Number($("start").value),e=Number($("end").value);
  if(!Number.isFinite(s)||!Number.isFinite(e)||s<0||e<=s||e>duration){alert(`Choose valid times between 0 and ${duration.toFixed(1)} seconds.`);return}
  if(e-s<2){alert("Please select at least 2 seconds.");return}
  clips.push({start:s,end:e,ratio:$("ratio").value});
  renderClips();updateButtons();
});
function renderClips(){
  const root=$("clips");
  if(!clips.length){root.innerHTML='<p class="small">No clips added yet.</p>';return}
  root.innerHTML="";
  clips.forEach((c,i)=>{
    const el=document.createElement("div");el.className="clip";
    const left=document.createElement("div");
    const strong=document.createElement("strong");strong.textContent=`Clip ${i+1}`;
    const span=document.createElement("div");span.innerHTML=`<span>${fmt(c.start)} – ${fmt(c.end)} · ${(c.end-c.start).toFixed(1)} sec · ${c.ratio==="vertical"?"9:16":"Original"}</span>`;
    left.append(strong,span);
    const del=document.createElement("button");del.className="danger";del.textContent="Remove";del.onclick=()=>{clips.splice(i,1);renderClips();updateButtons()};
    el.append(left,del);root.append(el);
  });
}
function renderSuggestions(){
  const root=$("suggestions");root.innerHTML="";
  if(!suggestions.length){root.textContent="No suggestions yet.";return}
  suggestions.forEach((s,i)=>{
    const b=document.createElement("button");b.className="secondary";b.style.margin="4px 6px 4px 0";
    b.textContent=`${fmt(s.start)} – ${fmt(s.end)} · activity ${s.score}`;
    b.onclick=()=>{$("start").value=s.start.toFixed(1);$("end").value=s.end.toFixed(1);player.currentTime=s.start};
    root.append(b);
  });
  $("clearSuggestions").disabled=false;
}
$("clearSuggestions").addEventListener("click",()=>{suggestions=[];renderSuggestions();$("suggestions").textContent="Suggestions cleared.";updateButtons()});

$("scan").addEventListener("click",async()=>{
  if(!sourceUrl)return;
  $("scan").disabled=true;$("suggestions").textContent="Analyzing audio…";
  $("progress").style.width="10%";
  try{
    const f=fileInput.files[0], array=await f.arrayBuffer();
    const Ctx=window.AudioContext||window.webkitAudioContext;
    if(!Ctx)throw new Error("Audio analysis is not supported in this browser.");
    audioContext ||= new Ctx();
    const audio=await audioContext.decodeAudioData(array.slice(0));
    const channel=audio.getChannelData(0), sr=audio.sampleRate, win=Math.floor(sr*1.0), rms=[];
    for(let p=0;p<channel.length;p+=win){
      let sum=0,n=Math.min(win,channel.length-p);
      for(let j=0;j<n;j+=4){const v=channel[p+j];sum+=v*v}
      rms.push(Math.sqrt(sum/Math.max(1,Math.ceil(n/4))));
    }
    const sorted=[...rms].sort((a,b)=>a-b), threshold=sorted[Math.floor(sorted.length*.75)]||0;
    const peaks=[];
    for(let i=0;i<rms.length;i++){
      if(rms[i]>=threshold && rms[i]>0.015){
        const start=Math.max(0,i-4),end=Math.min(duration,i+12);
        if(!peaks.length||start>peaks[peaks.length-1].end+3)peaks.push({start,end,score:Math.round(rms[i]*100)});
        else peaks[peaks.length-1].end=Math.min(duration,Math.max(peaks[peaks.length-1].end,end));
      }
    }
    suggestions=peaks.filter(x=>x.end-x.start>=4).slice(0,12);
    $("progress").style.width="100%";renderSuggestions();
    if(!suggestions.length)$("suggestions").textContent="No clear audio peaks found. You can still choose clips manually.";
  }catch(err){
    $("suggestions").textContent=`Audio scan unavailable: ${err.message}. You can still trim clips manually.`;
  }finally{$("scan").disabled=false;updateButtons()}
});

async function recordClip(c,index,total){
  return new Promise(async(resolve,reject)=>{
    let raf=0, canvasStream=null;
    try{
      player.pause();
      await new Promise((res,rej)=>{
        const timer=setTimeout(()=>rej(new Error("Video seek timed out")),12000);
        player.onseeked=()=>{clearTimeout(timer);player.onseeked=null;res()};
        player.currentTime=c.start;
      });
      const sourceStream=player.captureStream?player.captureStream():player.mozCaptureStream?.();
      if(!sourceStream)throw new Error("This browser does not support video capture. Try a recent Chrome version.");
      let outputStream=sourceStream;
      if(c.ratio==="vertical"){
        const canvas=document.createElement("canvas");canvas.width=720;canvas.height=1280;
        const ctx=canvas.getContext("2d");
        const draw=()=>{
          if(player.videoWidth&&player.videoHeight){
            const scale=Math.max(canvas.width/player.videoWidth,canvas.height/player.videoHeight);
            const sw=canvas.width/scale,sh=canvas.height/scale;
            const sx=(player.videoWidth-sw)/2,sy=(player.videoHeight-sh)/2;
            ctx.drawImage(player,sx,sy,sw,sh,0,0,canvas.width,canvas.height);
          }
          raf=requestAnimationFrame(draw);
        };
        draw();
        canvasStream=canvas.captureStream(30);
        sourceStream.getAudioTracks().forEach(t=>canvasStream.addTrack(t));
        outputStream=canvasStream;
      }
      const mime=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
      if(!mime)throw new Error("WebM recording is not supported in this browser.");
      const recorder=new MediaRecorder(outputStream,{mimeType:mime});
      const chunks=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
      recorder.onerror=()=>reject(new Error("Recording failed."));
      recorder.onstop=()=>{
        if(raf)cancelAnimationFrame(raf);
        if(canvasStream)canvasStream.getVideoTracks().forEach(t=>t.stop());
        resolve(new Blob(chunks,{type:mime}));
      };
      recorder.start(250);
      const remaining=Math.max(0,c.end-c.start);
      await player.play();
      $("exportStatus").textContent=`Exporting clip ${index+1} of ${total}…`;
      await new Promise(res=>setTimeout(res,remaining*1000));
      player.pause();recorder.stop();
    }catch(e){
      if(raf)cancelAnimationFrame(raf);
      if(canvasStream)canvasStream.getTracks().forEach(t=>t.stop());
      reject(e);
    }
  });
}
$("export").addEventListener("click",async()=>{
  if(!clips.length)return;
  $("export").disabled=true;setStatus("Preparing exports…");
  try{
    for(let i=0;i<clips.length;i++){
      const blob=await recordClip(clips[i],i,clips.length);
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=`clipforge-short-${String(i+1).padStart(2,"0")}.webm`;
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
      setStatus(`Finished ${i+1} of ${clips.length} clips. If Android asks, allow multiple downloads.`);
    }
    setStatus("All clips exported. Check your Downloads folder. Vertical clips are center-cropped to 9:16. Check framing before publishing.");
  }catch(e){setStatus(`Export stopped: ${e.message}`)}
  finally{$("export").disabled=!clips.length}
});
$("clearClips").addEventListener("click",()=>{clips=[];renderClips();updateButtons()});

if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
