export const escapeHTML=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
export function card(r){
 const clean=s=>s.replace(/[\u0000-\u001f]/g,'').trim()
 const n=clean(r.name)||'比赛名称'
 const title=r.level+'，'+(n.includes(r.year+'年')?'':r.year+'年')+n
 const a=Array.from(title),lines=[],size=Math.max(7,Math.ceil(a.length/Math.max(2,Math.ceil(Math.sqrt(a.length/4)))))
 for(let i=0;i<a.length;i+=size)lines.push(escapeHTML(a.slice(i,i+size).join('')))
 const height=Math.min(112,460/lines.length,1170/size)
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1254 1254" width="1254" height="1254">
 <defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#0034ad"/><stop offset=".64" stop-color="#034ad6"/><stop offset=".92" stop-color="#008cff"/><stop offset="1" stop-color="#0237c7"/></linearGradient>
 <radialGradient id="glow"><stop stop-color="#fff"/><stop offset=".35" stop-color="#27d7ff" stop-opacity=".76"/><stop offset="1" stop-color="#0b86fd" stop-opacity="0"/></radialGradient></defs>
 <rect width="1254" height="1254" fill="url(#sky)"/><ellipse cx="1060" cy="1050" rx="600" ry="220" fill="url(#glow)"/>
 <path d="M-10 1000 Q590 1240 1260 950 L1260 1254 H0" fill="#0025ad" opacity=".32"/>
 ${Array.from({length:17},(_,i)=>`<path d="M-20 ${1190-i*7} Q630 ${900+i*25} 1280 ${920+i*5}" stroke="white" stroke-width="${i===9?7:2}" fill="none" opacity="${i===9?.82:.29}"/>`).join('')}
 <g fill="white" font-family="Songti SC, STSong, serif" text-anchor="middle" font-weight="bold">
 <text x="99" y="158" font-size="119" text-anchor="start" font-family="Times New Roman, serif">${String(r.id).padStart(2,'0')}</text>
 ${lines.map((l,i)=>`<text x="627" y="${389+(i-(lines.length-1)/2)*height+height*.3}" font-size="${Math.min(87,height*.79)}">${l}</text>`).join('')}
 <text x="627" y="817" font-size="${Math.min(175,1030/(r.prize.length||3))}">${escapeHTML(r.prize||'奖项')}</text></g></svg>`
}
