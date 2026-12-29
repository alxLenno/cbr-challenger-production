document.addEventListener('DOMContentLoaded',()=>{
 const root=document.getElementById('announcement-workspace');if(!root)return;
 const $=id=>document.getElementById(id),form=$('ann-form'),canvas=$('ann-canvas'),dialog=$('ann-preview-dialog');
 const required=['ann-form','ann-canvas','ann-preview-dialog','ann-background','ann-remove-background','ann-design-controls','ann-overlay','ann-font','ann-body-font','ann-font-size','ann-font-weight'];
 if(required.some(id=>!$(id))){
  const notice=$('ann-status');
  if(notice){notice.textContent='Notifications have been updated. Refresh this page to load the latest version.';notice.dataset.error='true';}
  return;
 }
 const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let data=null,view='wall',focusedPostId=null,posterFile=null,posterURL=null,publishing=false,backgroundImage=null,backgroundURL=null,backgroundVersion=0,defaultBackground=Math.floor(Math.random()*2147483646)+1,patternIndex=Math.floor(Math.random()*20),sceneChoice=Math.floor(Math.random()*3);
 function status(text,error=false){$('ann-status').textContent=text;$('ann-status').dataset.error=String(error);}
 async function api(url,options={}){const r=await fetch(url,{cache:'no-store',...options,headers:{'X-CSRF-Token':data?.csrf||'',...options.headers}});const result=await r.json().catch(()=>({}));if(!r.ok)throw Error(result.error||'Could not complete this action. Refresh and try again.');return result;}
 function bodyText(){const extra=$('ann-body').value.trim();if(form.elements.template.value!=='none'||posterFile)return extra;return [extra,$('ann-date').value?`Date: ${$('ann-date').value}`:'',$('ann-time').value?`Time: ${$('ann-time').value}`:'',$('ann-venue').value.trim()?`Venue: ${$('ann-venue').value.trim()}`:''].filter(Boolean).join('\n');}

 function audienceText(){return form.elements.audience.value==='all'?'Everyone':data.groups.filter(g=>root.querySelector(`input[name="groups"][value="${g.id}"]`)?.checked).map(g=>`${g.name} · ${g.cohort}`).join(', ');}
 function updateAudience(){const all=form.elements.audience.value==='all';$('ann-groups').hidden=all;root.querySelectorAll('[name=groups]').forEach(c=>c.disabled=all);}
 function switchView(next){focusedPostId=null;if(next==='compose'&&view!=='compose'&&!backgroundImage){randomizeBackground();draw();}view=next;root.querySelectorAll('[data-ann-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.annView===view)));$('ann-composer').hidden=view!=='compose';$('ann-wall').hidden=view==='compose';renderWall();}
 function scopeText(p){return p.audience==='all'?'Everyone':p.groups.join(' · ');}
 function visiblePosts(){return view==='archived'?(data.archivedPosts||[]):data.posts.filter(p=>view!=='new'||p.unread);}
 function renderWall(){
  if(!data)return;
  const posts=visiblePosts();
  $('ann-wall').innerHTML=posts.map(p=>`<button type="button" class="ann-list-item ${p.unread?'unread':''}" data-ann-open="${p.id}" aria-label="Open announcement: ${esc(p.title)}">${p.posterUrl?`<img class="ann-list-thumb" src="${p.posterUrl}" alt="" loading="lazy">`:'<span class="ann-list-thumb ann-list-placeholder" aria-hidden="true">CBR</span>'}<span class="ann-list-copy"><span class="ann-list-meta">${esc(scopeText(p))}${p.archived?' · Archived':p.unread?' · New':''}</span><strong>${esc(p.title)}</strong><span class="ann-list-excerpt">${esc(p.body.slice(0,150))}</span><span class="ann-list-date">${esc(p.author)} · ${esc(new Date(p.createdAt+'Z').toLocaleDateString())}</span></span><span class="ann-list-arrow" aria-hidden="true">↗</span></button>`).join('')||`<div class="ann-empty"><span class="ann-empty-icon" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg></span><h2>${view==='archived'?'No archived announcements':view==='new'?'You’re all caught up':'No announcements yet'}</h2><p>${view==='archived'?'Announcements you archive will appear here for review and restoration.':view==='new'?'There are no unread updates. You can still browse all announcements.':'Updates for your community and PEG will appear here.'}</p>${view==='new'?'<button type="button" class="btn btn-secondary" data-ann-view="wall">View all announcements</button>':''}</div>`;
  const post=[...data.posts,...(data.archivedPosts||[])].find(p=>p.id===focusedPostId);
  if(!post)focusedPostId=null;
  const detail=$('ann-detail');if(detail){detail.hidden=!post;if(post)renderDetail(post);}
  $('ann-wall').hidden=view==='compose'||!!post;
 }
 function renderDetail(p){
  $('ann-detail-content').innerHTML=`<div class="ann-reader-heading"><span class="ann-scope">${esc(scopeText(p))}${p.archived?' · Archived':''}</span><h2 id="ann-reader-title" tabindex="-1">${esc(p.title)}</h2><p class="ann-post-meta">${esc(p.author)} · ${esc(new Date(p.createdAt+'Z').toLocaleString())}</p></div><div class="ann-reader-grid ${p.posterUrl?'':'ann-reader-text-only'}">${p.posterUrl?`<a class="ann-reader-poster" href="${p.posterUrl}" target="_blank" rel="noopener" aria-label="Open full-size poster for ${esc(p.title)}"><img src="${p.posterUrl}" alt="Poster for ${esc(p.title)}"></a>`:''}<div class="ann-reader-info"><h3>${p.posterUrl?'Additional information':'Announcement'}</h3><p class="ann-post-body">${esc(p.body)}</p>${p.canManage?`<div class="ann-post-actions"><button type="button" class="btn btn-secondary btn-small" ${p.archived?'data-ann-restore':'data-ann-archive'}="${p.id}">${p.archived?'Restore announcement':'Archive announcement'}</button></div>`:''}</div></div>`;
 }
 function closeDetail(){const previous=focusedPostId;focusedPostId=null;if(data)renderWall();root.querySelector(`[data-ann-open="${previous}"]`)?.focus?.();}
 async function openDetail(id){
  const post=[...data.posts,...(data.archivedPosts||[])].find(p=>p.id===id);if(!post)return;
  focusedPostId=id;renderWall();$('ann-reader-title')?.focus?.();
  if(post.unread&&!post.archived){try{await api('/api/announcements/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[id]})});await load();}catch(e){status('Announcement opened, but could not mark it as read. '+e.message,true);}}
 }

 function renderRecentAnnouncements(){
  const section=$('today-recent-announcements'),list=$('today-recent-announcement-list');if(!section||!list)return;
  const posts=data.posts.slice(0,3);section.hidden=posts.length===0;
  list.innerHTML=posts.map(p=>`<button type="button" class="today-recent-announcement ${p.unread?'unread':''}" data-recent-ann-open="${p.id}"><span class="today-recent-dot" aria-hidden="true"></span><span class="today-recent-copy"><strong>${esc(p.title)}</strong><span>${esc(scopeText(p))} · ${esc(new Date(p.createdAt+'Z').toLocaleDateString())}${p.unread?' · New':''}</span></span><span aria-hidden="true">↗</span></button>`).join('');
 }
 async function load(){try{const next=await api('/api/announcements');const first=!data;data=next;renderRecentAnnouncements();$('ann-unread-count').textContent=data.unread;const badge=$('ann-topbar-count');if(badge){badge.hidden=!data.unread;badge.textContent=data.unread>99?'99+':data.unread;}const bell=$('ann-topbar-bell');if(bell)bell.setAttribute('aria-label',data.unread?`Notifications, ${data.unread} unread`:'Notifications');const notify=$('ann-notify-nav');if(notify)notify.hidden=!data.canPublish;$('ann-compose-tab').hidden=!data.canPublish;if($('ann-archived-tab'))$('ann-archived-tab').hidden=!data.canPublish;if(first){$('ann-all-label').hidden=!data.canPublishAll;if(!data.canPublishAll)form.elements.audience.value='pegs';$('ann-groups').innerHTML=data.groups.map(g=>`<label><input type="checkbox" name="groups" value="${g.id}">${esc(g.name)} · ${esc(g.cohort)}</label>`).join('')||'<p>No eligible PEGs. Create a PEG before publishing a group announcement.</p>';$('ann-role-hint').textContent=data.canPublishAll?'You can publish to everyone or selected PEGs.':'You can publish only to the PEGs you currently lead.';updateAudience();}if(!data.canPublish&&['compose','archived'].includes(view))switchView('wall');renderWall();status('');}catch(e){status(e.message,true);}}
 function wrap(ctx,text,x,y,width,line,maxLines,align='left'){ctx.textAlign=align;if(align==='center')x+=width/2;const words=String(text).split(/\s+/).flatMap(word=>{if(ctx.measureText(word).width<=width)return [word];const chunks=[];let chunk='';for(const ch of word){if(ctx.measureText(chunk+ch).width>width&&chunk){chunks.push(chunk);chunk='';}chunk+=ch;}if(chunk)chunks.push(chunk);return chunks;});let current='',count=0;for(let i=0;i<words.length;i++){const next=current?current+' '+words[i]:words[i];if(ctx.measureText(next).width>width&&current){ctx.fillText(current,x,y);y+=line;if(++count>=maxLines){ctx.fillText('…',x,y);return y+line;}current=words[i];}else current=next;}if(current){ctx.fillText(current,x,y);y+=line;}return y;}
 const palettes=[
  {name:'CBR forest & gold',dark:'#073d2e',light:'#f7f5e9',accentDark:'#f5cc63',accentLight:'#985000',ink:'#123c2e',muted:'#385247'},
  {name:'CBR orange & cream',dark:'#30251c',light:'#fff7ec',accentDark:'#ffbd69',accentLight:'#984600',ink:'#34271c',muted:'#5e4d3d'},
  {name:'CBR charcoal & gold',dark:'#182c25',light:'#f5f4e9',accentDark:'#f4d077',accentLight:'#855000',ink:'#203b30',muted:'#455749'}
 ];
 let textLayout=0,paletteIndex=0,messageSize=32;

 function randomizeTypography(){
  const pairs=[['sans','sans',700,66],['serif','sans',700,64],['display','sans',700,72],['display','sans',800,88],['serif','serif',700,64],['sans','serif',800,68]];
  const choice=[...pairs[Math.floor(Math.random()*pairs.length)]];choice[3]=76+Math.floor(Math.random()*15)*2;
  ['ann-font','ann-body-font','ann-font-weight','ann-font-size'].forEach((id,i)=>$(id).value=String(choice[i]));
  textLayout=Math.floor(Math.random()*6);paletteIndex=Math.floor(Math.random()*palettes.length);messageSize=30+Math.floor(Math.random()*4)*2;
  if(typeof Event!=='undefined')['ann-font','ann-body-font'].forEach(id=>$(id).dispatchEvent(new Event('change',{bubbles:true})));
 }
 function randomizeBackground(){randomizeTypography();defaultBackground=Math.floor(Math.random()*2147483646)+1;patternIndex=Math.floor(Math.random()*20);sceneChoice=Math.floor(Math.random()*3);}
 function drawDefaultBackground(ctx,w,h,light,palette){
  // Seeded drawing keeps a chosen design stable while the announcement is edited.
  let seed=defaultBackground||1;
  const random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
  const hues=[145,30,135];const hue=hues[paletteIndex],accent=paletteIndex===1?38:48;
  ctx.fillStyle=light?palette.light:palette.dark;ctx.fillRect(0,0,w,h);
  const families=['avatars','readers','community','books','botanical','stars','confetti','mosaic','petals','landscape','clouds','conversation','dots','bubbles','arches','honeycomb','vertical-stripes','horizontal-stripes','diagonal-stripes','pinstripes'];
  const pattern=patternIndex;canvas.dataset.pattern=families[pattern];
  const circle=(x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
  const polygon=(x,y,r,sides,rotation=0)=>{ctx.beginPath();for(let j=0;j<sides;j++){const angle=rotation+j*Math.PI*2/sides;const px=x+Math.cos(angle)*r,py=y+Math.sin(angle)*r;if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();ctx.fill();};
  const book=(x,y,size)=>{ctx.fillRect(x-size*.7,y,size*.65,size*.65);ctx.fillRect(x+size*.05,y,size*.65,size*.65);ctx.fillRect(x-size*.03,y,size*.06,size*.75);};
  const avatar=(x,y,size,reader)=>{
   const skin=['#cf9871','#8b5b3d','#edc6a2','#654130'][Math.floor(random()*4)];
   ctx.fillStyle=`hsl(${(accent+random()*120)%360},55%,62%)`;circle(x,y+size*.5,size*.55);
   ctx.fillStyle=skin;circle(x,y,size*.35);ctx.fillStyle='#292622';
   ctx.beginPath();ctx.arc(x,y-size*.06,size*.36,Math.PI,Math.PI*2);ctx.fill();
   circle(x-size*.12,y,size*.025);circle(x+size*.12,y,size*.025);
   if(reader){ctx.fillStyle='#f7e8ba';book(x,y+size*.32,size*.65);}
  };
  ctx.globalAlpha=light?.38:.3;
  const count=pattern===2?12:pattern===9?5:pattern===12?90:pattern<4?9:22;
  for(let i=0;i<count;i++){
   const x=random()*w,y=random()*h,size=35+random()*100;
   ctx.fillStyle=`hsl(${(accent+i*13)%360},${35+Math.floor(random()*40)}%,${light?55:75}%)`;ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=3;
   if(pattern===0||pattern===1)avatar(x,y,size,pattern===1);
   else if(pattern===2){avatar(x-55,y+15,65,false);avatar(x+55,y+15,65,false);avatar(x,y-15,80,true);}
   else if(pattern===3)book(x,y,size);
   else if(pattern===4){ctx.beginPath();ctx.ellipse(x,y,size*.28,size,random()*Math.PI,0,Math.PI*2);ctx.fill();}
   else if(pattern===5){ctx.beginPath();for(let j=0;j<10;j++){const angle=j*Math.PI/5-Math.PI/2,r=j%2?size*.4:size;const px=x+Math.cos(angle)*r,py=y+Math.sin(angle)*r;if(j===0)ctx.moveTo(px,py);else ctx.lineTo(px,py);}ctx.closePath();ctx.fill();}
   else if(pattern===6)polygon(x,y,size*.35,3+Math.floor(random()*3),random()*Math.PI);
   else if(pattern===7)ctx.fillRect(x,y,size,size);
   else if(pattern===8){for(let j=0;j<5;j++)circle(x+Math.cos(j*Math.PI*.4)*size*.4,y+Math.sin(j*Math.PI*.4)*size*.4,size*.35);}
   else if(pattern===9){ctx.beginPath();ctx.ellipse(w*.5,h+i*65,w*(.65+random()*.3),250+random()*400,0,Math.PI,Math.PI*2);ctx.fill();}
   else if(pattern===10){circle(x,y,size*.5);circle(x+size*.5,y+10,size*.4);circle(x-size*.45,y+10,size*.35);}
   else if(pattern===11){circle(x,y,size*.65);polygon(x-size*.4,y+size*.5,size*.3,3);}
   else if(pattern===12)circle(x,y,3+random()*10);
   else if(pattern===13)circle(x,y,size);
   else if(pattern===14){ctx.beginPath();ctx.arc(x,y,size,Math.PI,0);ctx.lineTo(x+size,y+size*.8);ctx.lineTo(x-size,y+size*.8);ctx.closePath();ctx.fill();}
   else if(pattern===15)polygon(x,y,size,6,Math.PI/6);
  }
  if(pattern>=16){
   ctx.fillStyle=light?'#bb9b52':'#d6b65e';ctx.strokeStyle=ctx.fillStyle;ctx.globalAlpha=light?.18:.14;
   if(pattern===16||pattern===19){const step=pattern===19?28:110,width=pattern===19?3:36;for(let x=0;x<w;x+=step)ctx.fillRect(x,0,width,h);}
   else if(pattern===17){for(let y=0;y<h;y+=110)ctx.fillRect(0,y,w,36);}
   else{ctx.lineWidth=30;for(let x=-h;x<w;x+=130){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+h,h);ctx.stroke();}}
  }
  ctx.globalAlpha=1;
 }
 const sceneSources=['/static/images/announcements/biblical-gathering.png','/static/images/announcements/community-readers.png'];
 const sceneCache=new Map();
 function currentScene(){
  if(backgroundImage||sceneChoice===2)return null;
  const source=sceneSources[sceneChoice];
  if(!sceneCache.has(source)){
   const entry={image:new Image(),ready:false,failed:false};sceneCache.set(source,entry);
   entry.promise=new Promise(resolve=>{entry.image.onload=()=>{entry.ready=true;resolve();draw();};entry.image.onerror=()=>{entry.failed=true;resolve();draw();};});entry.image.src=source;
  }
  return sceneCache.get(source);
 }
 function tint(hex,alpha){const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));return `rgba(${rgb.join(',')},${alpha})`;}
 function posterLines(ctx,text,width){
  const words=String(text).trim().split(/\s+/).flatMap(word=>{if(ctx.measureText(word).width<=width)return [word];const chunks=[];let part='';for(const ch of word){if(part&&ctx.measureText(part+ch).width>width){chunks.push(part);part='';}part+=ch;}return chunks.concat(part||[]);});
  const lines=[];let line='';for(const word of words){if(line&&ctx.measureText(line+' '+word).width>width){lines.push(line);line=word;}else line=line?line+' '+word:word;}if(line)lines.push(line);return lines;
 }
 function draw(){
  const style=form.elements.template.value,generated=style!=='none';canvas.hidden=!generated;$('ann-design-controls').hidden=!generated;$('ann-upload-preview').hidden=generated||!posterURL;$('ann-download-poster').hidden=!generated;if(!generated)return;
  const ctx=canvas.getContext('2d'),w=1080,h=1350,light=style==='reminder',palette=palettes[paletteIndex];
  canvas.dataset.palette=JSON.stringify(palette);ctx.textAlign='left';ctx.fillStyle=light?palette.light:palette.dark;ctx.fillRect(0,0,w,h);
  if(!backgroundImage)drawDefaultBackground(ctx,w,h,light,palette);
  ctx.fillStyle=tint(light?palette.light:palette.dark,patternIndex>=16?.48:.87);ctx.fillRect(0,0,w,h);
  const layouts=[
   {name:'Editorial stack',x:72,y:340,width:936,align:'left',band:false,split:false},
   {name:'Centred invitation',x:110,y:355,width:860,align:'center',band:false,split:false},
   {name:'Split story',x:72,y:345,width:550,align:'left',band:false,split:true},
   {name:'Bold feature',x:100,y:350,width:880,align:'left',band:true,split:false},
   {name:'Framed celebration',x:120,y:370,width:840,align:'center',band:true,split:false},
   {name:'Gallery caption',x:72,y:325,width:560,align:'left',band:false,split:true}
  ];
  const layout=layouts[textLayout];canvas.dataset.layout=String(textLayout);canvas.dataset.composition=layout.name;
  const fonts={sans:'Arial',serif:'Georgia',display:'Impact',hand:'CBRHand, cursive'},headingFont=fonts[$('ann-font').value]||'Arial',bodyFont=fonts[$('ann-body-font').value]||'Arial';
  const title=$('ann-title').value.trim()||'Together in the Word',headingWeight=Number($('ann-font-weight').value)||700;
  let size=Math.min(104,Math.max(56,(Number($('ann-font-size').value)||86))),lines;
  do{ctx.font=`${headingWeight} ${size}px ${headingFont}`;lines=posterLines(ctx,title,layout.width);if(lines.length<=4)break;size-=2;}while(size>36);
  const lineHeight=size*1.08,titleEnd=layout.y+(lines.length-1)*lineHeight;
  let bodySize=messageSize,bodyLines,bodyY=titleEnd+58;
  const message=$('ann-poster-message')?.value.trim()||'Join us as we grow in the Word.';
  const bodyBottom=layout.split?1015:790;
  do{ctx.font=`${bodySize}px ${bodyFont}`;bodyLines=posterLines(ctx,message,layout.width);if(bodyY+bodyLines.length*bodySize*1.4<=bodyBottom)break;bodySize--;}while(bodySize>22);
  const messageEnd=bodyY+bodyLines.length*bodySize*1.4;canvas.dataset.textBounds=JSON.stringify({titleEnd,bodyY,messageEnd});
  const scene=currentScene(),art=backgroundImage||(scene?.ready?scene.image:null);
  canvas.dataset.artwork=backgroundImage?'uploaded':scene?.ready?sceneSources[sceneChoice]:'pattern';
  if(art){
   const box=layout.split?{x:680,y:230,w:350,h:810}:{x:56,y:Math.min(850,Math.max(540,messageEnd+55)),w:968,h:0};if(!layout.split)box.h=1045-box.y;
   // Fill the artwork panel and favour the lower-right gathering as the focal point.
   ctx.fillStyle=palette.light;ctx.fillRect(box.x,box.y,box.w,box.h);
   const focusLeft=backgroundImage?0:art.naturalWidth*.3,focusTop=backgroundImage?0:art.naturalHeight*.48;
   const sourceW=art.naturalWidth-focusLeft,sourceH=art.naturalHeight-focusTop;
   const scale=Math.max(box.w/sourceW,box.h/sourceH),cropW=box.w/scale,cropH=box.h/scale;
   const sourceX=focusLeft+(sourceW-cropW)*.55,focusY=focusTop+(sourceH-cropH)*.65;
   ctx.drawImage(art,sourceX,focusY,cropW,cropH,box.x,box.y,box.w,box.h);
   canvas.dataset.artBox=JSON.stringify(box);
  }else{ctx.fillStyle=light?'#e6dfb6':'#ffffff10';ctx.fillRect(layout.split?680:56,layout.split?230:850,layout.split?350:968,layout.split?810:195);}
  if(layout.band){ctx.fillStyle=light?'#fffdf6':palette.dark;ctx.fillRect(56,238,968,Math.min(600,messageEnd-208));ctx.fillStyle=light?palette.accentLight:palette.accentDark;ctx.fillRect(56,238,10,Math.min(600,messageEnd-208));}
  const accent=light?palette.accentLight:palette.accentDark,ink=light?palette.ink:'#ffffff';
  ctx.textAlign='left';ctx.fillStyle=accent;ctx.fillRect(0,0,w,18);ctx.font='bold 66px Arial';ctx.fillText('CBR',72,118);ctx.font='bold 22px Arial';ctx.fillText('DISCIPLINE · THE WORD FEAST',72,158);
  const anchor=layout.align==='center'?layout.x+layout.width/2:layout.x;
  ctx.textAlign=layout.align;ctx.fillStyle=accent;ctx.font='bold 24px Arial';ctx.fillText(style==='lesson'?'LEARN · READ · GROW':style==='celebration'?'TOGETHER IN THE WORD':'COMMUNITY UPDATE',anchor,layout.y-94);
  lines.forEach((line,index)=>{ctx.font=`${headingWeight} ${size}px ${headingFont}`;ctx.fillStyle=index===lines.length-1&&lines.length>1?accent:ink;ctx.fillText(line,anchor,layout.y+index*lineHeight);});
  ctx.fillStyle=accent;ctx.fillRect(layout.align==='center'?anchor-34:layout.x,titleEnd+24,68,5);
  ctx.font=`${bodySize}px ${bodyFont}`;ctx.fillStyle=light?palette.muted:'#e6edf1';bodyLines.forEach((line,i)=>ctx.fillText(line,anchor,bodyY+i*bodySize*1.4));
  ctx.textAlign='left';ctx.fillStyle=light?'#ffffffcc':'#ffffff12';ctx.fillRect(56,1070,968,180);ctx.fillStyle=accent;ctx.font='bold 30px Arial';
  const details=[$('ann-date').value,$('ann-time').value].filter(Boolean).join(' · ');ctx.fillText(details||'DATE & TIME',80,1125);ctx.font='28px Arial';wrap(ctx,$('ann-venue').value.trim()||'VENUE / MEETING DETAILS',80,1180,900,35,2);
  ctx.font='20px Arial';ctx.fillStyle=light?palette.muted:'#e6edf1';ctx.fillText('CONSISTENT BIBLE READING & SCRIPTURAL MEDITATION',72,1312);
 }

 if(typeof FontFace!=='undefined'&&window.PATRICK_HAND_BASE64){const font=new FontFace('CBRHand',`url(data:font/woff2;base64,${window.PATRICK_HAND_BASE64})`);font.load().then(loaded=>{document.fonts.add(loaded);draw();}).catch(()=>{});}
 $('ann-background').addEventListener('change',()=>{
  const version=++backgroundVersion,file=$('ann-background').files[0];
  backgroundImage=null;if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-remove-background').hidden=true;
  if(!file){draw();return;}
  if(file.size>4*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){status('Use a background PNG, JPEG or WebP smaller than 4 MB.',true);$('ann-background').value='';draw();return;}
  backgroundURL=URL.createObjectURL(file);const image=new Image();
  image.onload=()=>{if(version!==backgroundVersion)return;if(image.naturalWidth*image.naturalHeight>16000000){status('Use a background up to 16 megapixels.',true);URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-background').value='';draw();return;}backgroundImage=image;$('ann-remove-background').hidden=false;draw();};
  image.onerror=()=>{if(version!==backgroundVersion)return;status('Could not read that background image.',true);if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-background').value='';draw();};image.src=backgroundURL;
 });
 $('ann-shuffle-typography')?.addEventListener('click',()=>{randomizeTypography();draw();});
 $('ann-shuffle-background')?.addEventListener('click',()=>{randomizeBackground();backgroundVersion++;backgroundImage=null;if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-background').value='';$('ann-remove-background').hidden=true;draw();});
 $('ann-remove-background').addEventListener('click',()=>{backgroundVersion++;backgroundImage=null;if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-background').value='';$('ann-remove-background').hidden=true;draw();});
 form.addEventListener('input',draw);form.addEventListener('change',event=>{if(event?.target?.name==='template'&&!backgroundImage)randomizeBackground();updateAudience();draw();});
 $('ann-poster').addEventListener('change',()=>{const file=$('ann-poster').files[0];if(posterURL)URL.revokeObjectURL(posterURL);posterURL=null;posterFile=null;if(file){if(file.size>4*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){status('Use a PNG, JPEG or WebP image smaller than 4 MB.',true);$('ann-poster').value='';}else{posterFile=file;posterURL=URL.createObjectURL(file);$('ann-upload-preview').src=posterURL;}}draw();});
 async function canvasBlob(){const scene=currentScene();if(scene&&!scene.ready&&!scene.failed)await scene.promise;draw();return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not prepare the poster.')),'image/png'));}
 $('ann-download-poster').addEventListener('click',async()=>{draw();const url=URL.createObjectURL(await canvasBlob());const a=document.createElement('a');a.href=url;a.download='CBR-announcement-poster.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 form.addEventListener('submit',event=>{event.preventDefault();if(!data)return;if(form.elements.audience.value==='pegs'&&!root.querySelector('[name=groups]:checked')){status('Choose at least one PEG.',true);return;}if(bodyText().length>6000){status('Please shorten your message or event details.',true);return;}draw();const image=form.elements.template.value!=='none'?canvas.toDataURL('image/png'):posterURL;$('ann-preview-content').innerHTML=`<p class="ann-scope">${esc(audienceText())}</p><h3>${esc($('ann-title').value)}</h3>${image?`<img src="${image}" alt="Poster preview">`:''}<p class="ann-post-body">${esc(bodyText())}</p>`;$('ann-publish-status').textContent='';dialog.showModal();});
 $('ann-close-preview').addEventListener('click',()=>{if(!publishing)dialog.close();});
 $('ann-confirm-publish').addEventListener('click',async()=>{if(publishing)return;publishing=true;$('ann-confirm-publish').disabled=true;try{const payload=new FormData(form);payload.set('body',bodyText());if(form.elements.template.value!=='none')payload.set('poster',await canvasBlob(),'cbr-announcement.png');else if(posterFile)payload.set('poster',posterFile);await api('/api/announcements',{method:'POST',body:payload});dialog.close();form.reset();backgroundVersion++;backgroundImage=null;if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-remove-background').hidden=true;posterFile=null;if(posterURL)URL.revokeObjectURL(posterURL);posterURL=null;if(!data.canPublishAll)form.elements.audience.value='pegs';updateAudience();draw();switchView('wall');await load();status('Announcement published.');}catch(e){$('ann-publish-status').textContent=e.message;}finally{publishing=false;$('ann-confirm-publish').disabled=false;}});
 root.addEventListener('click',async event=>{const open=event.target.closest('[data-ann-open]');if(open){await openDetail(Number(open.dataset.annOpen));return;}const tab=event.target.closest('[data-ann-view]');if(tab){switchView(tab.dataset.annView);return;}const read=event.target.closest('[data-ann-read]'),archive=event.target.closest('[data-ann-archive]'),restore=event.target.closest('[data-ann-restore]');try{if(restore){const yes=await showModal({title:'Restore announcement?',message:'It will reappear for its original audience.',confirmText:'Restore',cancelText:'Cancel'});if(yes){await api(`/api/announcements/${restore.dataset.annRestore}/restore`,{method:'POST'});await load();status('Announcement restored to its original audience.');}}if(read){await api('/api/announcements/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[Number(read.dataset.annRead)]})});await load();}if(archive){const yes=await showModal({title:'Archive announcement?',message:'It will be removed from the announcement wall.',confirmText:'Archive',cancelText:'Cancel'});if(yes){await api(`/api/announcements/${archive.dataset.annArchive}/archive`,{method:'POST'});await load();}}}catch(e){status(e.message,true);}});
 $('today-view-announcements')?.addEventListener('click',()=>{if(typeof openAppSection==='function')openAppSection('tab-notifications');switchView('wall');});
 $('today-recent-announcement-list')?.addEventListener('click',async event=>{const button=event.target.closest('[data-recent-ann-open]');if(!button)return;if(typeof openAppSection==='function')openAppSection('tab-notifications');switchView('wall');await openDetail(Number(button.dataset.recentAnnOpen));});
 $('ann-back-to-list')?.addEventListener('click',closeDetail);
 $('ann-topbar-bell')?.addEventListener('click',()=>{if(typeof openAppSection==='function')openAppSection('tab-notifications');switchView('wall');});
 $('ann-notify-nav')?.addEventListener('click',()=>{if(data?.canPublish){if(typeof openAppSection==='function')openAppSection('tab-notifications');switchView('compose');}});
 $('ann-refresh').addEventListener('click',load);if(new URLSearchParams(location.search).get('view')==='notifications'&&typeof openAppSection==='function')openAppSection('tab-notifications');load();setInterval(()=>{if(!document.hidden&&!dialog.open)load();},60000);draw();
});
