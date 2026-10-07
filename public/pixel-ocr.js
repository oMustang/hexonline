// Exact glyph matching for Minecraft's default pixel font. Photos/custom fonts use OCR fallback.
export function readPixelText({data,width,height},font){
 const mask=new Uint8Array(width*height),rows=new Uint32Array(height);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){const n=(y*width+x)*4;if(data[n+3]>128&&Math.max(data[n],data[n+1],data[n+2])>150){mask[y*width+x]=1;rows[y]++}}
 const bands=[];for(let y=0;y<height;){if(!rows[y]){y++;continue}const start=y;while(y<height&&rows[y])y++;if(y-start>=5&&y-start<=128)bands.push([start,y])}
 const templates=Object.entries(font).flatMap(([char,lines])=>{const base=lines.map(l=>[...l].map(Number));return [{char,p:base,w:base[0].length},{char,p:base.map(r=>Array.from({length:r.length+1},(_,x)=>r[x]||r[x-1]||0)),w:base[0].length+1}]});
 const results=[];
 for(const [top,bottom] of bands){
  const scales=[...new Set([Math.round((bottom-top)/7),Math.floor((bottom-top)/7),Math.round((bottom-top)/8)])].filter(n=>n>0),columns=new Uint8Array(width);for(let x=0;x<width;x++)for(let y=top;y<bottom;y++)if(mask[y*width+x]){columns[x]=1;break}
  const glyphs=[];for(let x=0;x<width;){if(!columns[x]){x++;continue}const left=x;while(x<width&&columns[x])x++;glyphs.push([left,x])}
  if(glyphs.length<4)continue;
  const attempts=[];for(const scale of scales){let text='',sum=0,previous=0,known=0;
  for(const [left,right] of glyphs){
   if(previous&&left-previous>scale*2)text+=' ';
   const w=Math.round((right-left)/scale);let best={char:'?',score:0};
   if(w>=1&&w<=8)for(const t of templates){if(t.w!==w)continue;let intersection=0,union=0;
    for(let y=0;y<8;y++)for(let x=0;x<w;x++){const actual=mask[Math.min(height-1,top+Math.floor((y+.5)*scale))*width+Math.min(width-1,left+Math.floor((x+.5)*scale))]||0,expected=t.p[y][x];if(actual||expected)union++;if(actual&&expected)intersection++}
    const score=union?intersection/union:0;if(score>best.score)best={char:t.char,score};
   }
   text+=best.score>=.85?best.char:'?';if(best.score>=.85)known++;sum+=best.score;previous=right;
  }
  attempts.push({text,confidence:sum/glyphs.length*100});}
  results.push(attempts.sort((a,b)=>b.confidence-a.confidence)[0]);
 }
 return {text:results.map(r=>r.text).join('\n'),confidence:results.length?Math.min(...results.map(r=>r.confidence)):0};
}
