import {readPixelText} from './pixel-ocr.js';
import {parseTooltip,unreadable} from './import-core.js';
let runtime;
function loadOCR(){return runtime??=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='/ocr/tesseract.min.js';script.onload=()=>resolve(window.Tesseract);script.onerror=()=>{runtime=null;reject(Error('The scanner could not load. Please try again.'))};document.head.append(script)})}
export async function scanImage(file,catalog,item,onProgress=()=>{}){
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Choose a PNG, JPG, or WebP image.');
 if(file.size>12*1024*1024)throw Error('Choose an image smaller than 12 MB.');
 let bitmap;try{bitmap=await createImageBitmap(file)}catch{throw Error('This image is damaged or cannot be opened.')}
 if(bitmap.width<160||bitmap.height<80||bitmap.width*bitmap.height>32e6){bitmap.close();throw Error(unreadable)}
 const scale=Math.min(3,2200/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.imageSmoothingEnabled=false;ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const original=document.createElement('canvas');original.width=canvas.width;original.height=canvas.height;original.getContext('2d').drawImage(canvas,0,0);
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height),data=pixels.data;let light=0;for(let n=0;n<data.length;n+=64)light+=(data[n]+data[n+1]+data[n+2])/3;
 const dark=light/(data.length/64)<128;
 for(let n=0;n<data.length;n+=4){const value=dark?Math.max(data[n],data[n+1],data[n+2]):(data[n]+data[n+1]+data[n+2])/3;const gray=dark?255-value:value;data[n]=data[n+1]=data[n+2]=gray;data[n+3]=255}ctx.putImageData(pixels,0,0);
 // Match clean default-font screenshots before invoking general OCR.
 try{const response=await fetch('/pixel-font.json');if(response.ok){const pixels=original.getContext('2d').getImageData(0,0,original.width,original.height),result=readPixelText(pixels,await response.json());if(result.confidence>=97&&!result.text.includes('?'))return parseTooltip(result.text,result.confidence,catalog,item)}}catch{}
 let worker,timer;
 try{
  const process=async()=>{
   onProgress('Loading scanner…');const Tesseract=await loadOCR();worker=await Tesseract.createWorker('eng',1,{workerPath:'/ocr/worker.min.js',corePath:'/ocr',langPath:'/ocr',workerBlobURL:false,logger:m=>{if(m.status==='recognizing text')onProgress('Scanning… '+Math.round(m.progress*100)+'%')}});
   await worker.setParameters({tessedit_pageseg_mode:'6',preserve_interword_spaces:'1',user_defined_dpi:'300'});
   let lastError=Error(unreadable);
   for(const image of [canvas,original]){const {data}=await worker.recognize(image);try{return parseTooltip(data.text,data.confidence,catalog,item)}catch(e){lastError=e}}
   throw lastError;
  };
  return await Promise.race([process(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Scanning took too long. Try a smaller, cropped tooltip image.')),90000)})]);
 }finally{clearTimeout(timer);if(worker)await worker.terminate()}
}
