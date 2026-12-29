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
 let data=null,view='wall',posterFile=null,posterURL=null,publishing=false,backgroundImage=null,backgroundURL=null,backgroundVersion=0,defaultBackground=Math.floor(Math.random()*2147483646)+1;
 function status(text,error=false){$('ann-status').textContent=text;$('ann-status').dataset.error=String(error);}
 async function api(url,options={}){const r=await fetch(url,{cache:'no-store',...options,headers:{'X-CSRF-Token':data?.csrf||'',...options.headers}});const result=await r.json().catch(()=>({}));if(!r.ok)throw Error(result.error||'Could not complete this action. Refresh and try again.');return result;}
 function bodyText(){const extra=$('ann-body').value.trim();if(form.elements.template.value!=='none'||posterFile)return extra;return [extra,$('ann-date').value?`Date: ${$('ann-date').value}`:'',$('ann-time').value?`Time: ${$('ann-time').value}`:'',$('ann-venue').value.trim()?`Venue: ${$('ann-venue').value.trim()}`:''].filter(Boolean).join('\n');}

 function audienceText(){return form.elements.audience.value==='all'?'Everyone':data.groups.filter(g=>root.querySelector(`input[name="groups"][value="${g.id}"]`)?.checked).map(g=>`${g.name} · ${g.cohort}`).join(', ');}
 function updateAudience(){const all=form.elements.audience.value==='all';$('ann-groups').hidden=all;root.querySelectorAll('[name=groups]').forEach(c=>c.disabled=all);}
 function switchView(next){if(next==='compose'&&view!=='compose'&&!backgroundImage){randomizeBackground();draw();}view=next;root.querySelectorAll('[data-ann-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.annView===view)));$('ann-composer').hidden=view!=='compose';$('ann-wall').hidden=view==='compose';renderWall();}
 function renderWall(){if(!data)return;const posts=view==='archived'?(data.archivedPosts||[]):data.posts.filter(p=>view!=='new'||p.unread);$('ann-wall').innerHTML=posts.map(p=>`<article class="ann-post glass-panel ${p.unread?'unread':''}"><span class="ann-scope">${esc(p.audience==='all'?'Everyone':p.groups.join(' · '))}${p.archived?' · Archived':p.unread?' · New':''}</span><h2>${esc(p.title)}</h2><p class="ann-post-meta">${esc(p.author)} · ${esc(new Date(p.createdAt+'Z').toLocaleString())}</p>${p.posterUrl?`<a class="ann-post-poster" href="${p.posterUrl}" target="_blank" rel="noopener" aria-label="Open poster for ${esc(p.title)}"><img src="${p.posterUrl}" alt="Poster for ${esc(p.title)}" loading="lazy"></a>`:''}<p class="ann-post-body">${esc(p.body)}</p><div class="ann-post-actions">${p.unread?`<button type="button" class="btn btn-secondary btn-small" data-ann-read="${p.id}">Mark as read</button>`:''}${p.canManage?`<button type="button" class="btn btn-secondary btn-small" ${p.archived?'data-ann-restore':'data-ann-archive'}="${p.id}">${p.archived?'Restore announcement':'Archive announcement'}</button>`:''}</div></article>`).join('')||`<div class="ann-empty">${view==='archived'?'No archived announcements to manage.':view==='new'?'You’re all caught up.':'No announcements yet. Updates for your audience will appear here.'}</div>`;}
 async function load(){try{const next=await api('/api/announcements');const first=!data;data=next;$('ann-unread-count').textContent=data.unread;const badge=$('ann-topbar-count');if(badge){badge.hidden=!data.unread;badge.textContent=data.unread>99?'99+':data.unread;}const bell=$('ann-topbar-bell');if(bell)bell.setAttribute('aria-label',data.unread?`Notifications, ${data.unread} unread`:'Notifications');const notify=$('ann-notify-nav');if(notify)notify.hidden=!data.canPublish;$('ann-compose-tab').hidden=!data.canPublish;if($('ann-archived-tab'))$('ann-archived-tab').hidden=!data.canPublish;if(first){$('ann-all-label').hidden=!data.canPublishAll;if(!data.canPublishAll)form.elements.audience.value='pegs';$('ann-groups').innerHTML=data.groups.map(g=>`<label><input type="checkbox" name="groups" value="${g.id}">${esc(g.name)} · ${esc(g.cohort)}</label>`).join('')||'<p>No eligible PEGs. Create a PEG before publishing a group announcement.</p>';$('ann-role-hint').textContent=data.canPublishAll?'You can publish to everyone or selected PEGs.':'You can publish only to the PEGs you currently lead.';updateAudience();}if(!data.canPublish&&['compose','archived'].includes(view))switchView('wall');renderWall();status('');}catch(e){status(e.message,true);}}
 function wrap(ctx,text,x,y,width,line,maxLines,align='left'){ctx.textAlign=align;if(align==='center')x+=width/2;const words=String(text).split(/\s+/).flatMap(word=>{if(ctx.measureText(word).width<=width)return [word];const chunks=[];let chunk='';for(const ch of word){if(ctx.measureText(chunk+ch).width>width&&chunk){chunks.push(chunk);chunk='';}chunk+=ch;}if(chunk)chunks.push(chunk);return chunks;});let current='',count=0;for(let i=0;i<words.length;i++){const next=current?current+' '+words[i]:words[i];if(ctx.measureText(next).width>width&&current){ctx.fillText(current,x,y);y+=line;if(++count>=maxLines){ctx.fillText('…',x,y);return y+line;}current=words[i];}else current=next;}if(current){ctx.fillText(current,x,y);y+=line;}return y;}
 let textLayout=0;
 function randomizeTypography(){
  const pairs=[['sans','sans',700,66],['serif','sans',700,64],['display','sans',700,72],['hand','sans',700,72],['serif','serif',700,64],['sans','serif',800,68]];
  const choice=pairs[Math.floor(Math.random()*pairs.length)];
  ['ann-font','ann-body-font','ann-font-weight','ann-font-size'].forEach((id,i)=>$(id).value=String(choice[i]));
  textLayout=Math.floor(Math.random()*3);
 }
 function randomizeBackground(){randomizeTypography();const previous=defaultBackground;defaultBackground=(previous+1+Math.floor(Math.random()*2147483645))%2147483647;}
 function drawDefaultBackground(ctx,w,h,light){
  // Seeded drawing keeps a chosen design stable while the announcement is edited.
  let seed=defaultBackground||1;
  const random=()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646;};
  const hue=Math.floor(random()*360),accent=(hue+35+Math.floor(random()*110))%360;
  ctx.fillStyle=`hsl(${hue},${25+Math.floor(random()*35)}%,${light?84:22}%)`;ctx.fillRect(0,0,w,h);
  const pattern=Math.floor(random()*8),cx=random()*w,cy=random()*h;
  ctx.globalAlpha=light?.28:.18;
  for(let i=0;i<32;i++){
   const x=random()*w,y=random()*h,size=30+random()*300;
   ctx.fillStyle=`hsl(${(accent+i*7)%360},${35+Math.floor(random()*40)}%,${light?55:75}%)`;ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=2+random()*22;
   if(pattern===0||pattern===1){ctx.beginPath();ctx.arc(cx,cy,60+i*(22+random()*12),0,Math.PI*2);ctx.stroke();}
   else if(pattern===2){ctx.fillRect(x,0,10+random()*65,h);}
   else if(pattern===3){ctx.fillRect(0,y,w,8+random()*50);}
   else if(pattern===4||pattern===5){ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);if(pattern===4)ctx.fill();else ctx.stroke();}
   else if(pattern===6){ctx.fillRect(x,y,size,size*(.2+random()));}
   else{ctx.fillRect(x,y,3+random()*10,3+random()*10);ctx.beginPath();ctx.arc(x,y,size*.45,0,Math.PI*2);ctx.stroke();}
  }
  ctx.globalAlpha=1;
 }
 function draw(){const style=form.elements.template.value;const generated=style!=='none';canvas.hidden=!generated;$('ann-design-controls').hidden=!generated;$('ann-upload-preview').hidden=generated||!posterURL;$('ann-download-poster').hidden=!generated;if(!generated)return;
  const ctx=canvas.getContext('2d'),w=1080,h=1350;const light=style==='reminder';ctx.fillStyle=light?'#f3f7ed':style==='celebration'?'#102a35':'#073d2e';ctx.fillRect(0,0,w,h);
  if(!backgroundImage)drawDefaultBackground(ctx,w,h,light);
  if(backgroundImage){const scale=Math.max(w/backgroundImage.naturalWidth,h/backgroundImage.naturalHeight),dw=backgroundImage.naturalWidth*scale,dh=backgroundImage.naturalHeight*scale;ctx.drawImage(backgroundImage,(w-dw)/2,(h-dh)/2,dw,dh);}
  {ctx.fillStyle=light?`rgba(243,247,237,${(Number($('ann-overlay').value)||65)/100})`:`rgba(0,20,14,${(Number($('ann-overlay').value)||65)/100})`;ctx.fillRect(0,0,w,h);}
  const fonts={sans:'Arial',serif:'Georgia',display:'Impact',hand:'CBRHand, cursive'};
  const headingFont=fonts[$('ann-font').value]||'Arial',bodyFont=fonts[$('ann-body-font').value]||'Arial';
  const headingSize=Math.max(44,Math.min(80,Number($('ann-font-size').value)||66)),headingWeight=Number($('ann-font-weight').value)||700;
  ctx.textAlign='left';ctx.fillStyle=light?'#0c573c':'#f5cc63';ctx.fillRect(0,0,w,18);ctx.font='bold 66px Arial';ctx.fillText('CBR',72,118);ctx.font='bold 22px Arial';ctx.fillText('DISCIPLINE · THE WORD FEAST',72,158);
  ctx.globalAlpha=.12;ctx.strokeStyle=light?'#09583e':'#f5cc63';ctx.lineWidth=5;for(let i=0;i<5;i++){ctx.beginPath();ctx.arc(1050,290,120+i*60,0,Math.PI*2);ctx.stroke();}ctx.globalAlpha=1;
  const centered=textLayout===1,tx=textLayout===2?112:72,tw=1080-tx*2,align=centered?'center':'left';
  ctx.textAlign=align;ctx.fillStyle=light?'#126044':'#f5cc63';ctx.font='bold 24px Arial';ctx.fillText(style==='lesson'?'LEARN · READ · GROW':style==='celebration'?'TOGETHER IN THE WORD':'COMMUNITY UPDATE',centered?540:tx,270);
  ctx.fillStyle=light?'#123c2e':'#fff';ctx.font=`${headingWeight} ${headingSize}px ${headingFont}`;wrap(ctx,$('ann-title').value.trim()||'Your announcement title',tx,textLayout===2?390:365,tw,80,4,align);
  ctx.font=`32px ${bodyFont}`;ctx.fillStyle=light?'#385247':'#d6e8e1';wrap(ctx,$('ann-poster-message')?.value.trim()||'Join us as we grow in the Word.',tx,textLayout===2?750:725,tw,46,6,align);
  ctx.textAlign='left';ctx.fillStyle=light?'#e0eade':'#ffffff12';ctx.fillRect(56,1070,968,180);ctx.fillStyle=light?'#104c35':'#f5cc63';ctx.font='bold 26px Arial';const details=[$('ann-date').value,$('ann-time').value].filter(Boolean).join(' · ');ctx.fillText(details||'DATE & TIME',80,1125);ctx.font='28px Arial';wrap(ctx,$('ann-venue').value.trim()||'VENUE / MEETING DETAILS',80,1180,900,35,2);
  ctx.font='20px Arial';ctx.fillStyle=light?'#315342':'#c2d7cc';ctx.fillText('CONSISTENT BIBLE READING & SCRIPTURAL MEDITATION',72,1312);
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
 function canvasBlob(){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('Could not prepare the poster.')),'image/png'));}
 $('ann-download-poster').addEventListener('click',async()=>{draw();const url=URL.createObjectURL(await canvasBlob());const a=document.createElement('a');a.href=url;a.download='CBR-announcement-poster.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 form.addEventListener('submit',event=>{event.preventDefault();if(!data)return;if(form.elements.audience.value==='pegs'&&!root.querySelector('[name=groups]:checked')){status('Choose at least one PEG.',true);return;}if(bodyText().length>6000){status('Please shorten your message or event details.',true);return;}draw();const image=form.elements.template.value!=='none'?canvas.toDataURL('image/png'):posterURL;$('ann-preview-content').innerHTML=`<p class="ann-scope">${esc(audienceText())}</p><h3>${esc($('ann-title').value)}</h3>${image?`<img src="${image}" alt="Poster preview">`:''}<p class="ann-post-body">${esc(bodyText())}</p>`;$('ann-publish-status').textContent='';dialog.showModal();});
 $('ann-close-preview').addEventListener('click',()=>{if(!publishing)dialog.close();});
 $('ann-confirm-publish').addEventListener('click',async()=>{if(publishing)return;publishing=true;$('ann-confirm-publish').disabled=true;try{const payload=new FormData(form);payload.set('body',bodyText());if(form.elements.template.value!=='none')payload.set('poster',await canvasBlob(),'cbr-announcement.png');else if(posterFile)payload.set('poster',posterFile);await api('/api/announcements',{method:'POST',body:payload});dialog.close();form.reset();backgroundVersion++;backgroundImage=null;if(backgroundURL)URL.revokeObjectURL(backgroundURL);backgroundURL=null;$('ann-remove-background').hidden=true;posterFile=null;if(posterURL)URL.revokeObjectURL(posterURL);posterURL=null;if(!data.canPublishAll)form.elements.audience.value='pegs';updateAudience();draw();switchView('wall');await load();status('Announcement published.');}catch(e){$('ann-publish-status').textContent=e.message;}finally{publishing=false;$('ann-confirm-publish').disabled=false;}});
 root.addEventListener('click',async event=>{const tab=event.target.closest('[data-ann-view]');if(tab){switchView(tab.dataset.annView);return;}const read=event.target.closest('[data-ann-read]'),archive=event.target.closest('[data-ann-archive]'),restore=event.target.closest('[data-ann-restore]');try{if(restore){const yes=await showModal({title:'Restore announcement?',message:'It will reappear for its original audience.',confirmText:'Restore',cancelText:'Cancel'});if(yes){await api(`/api/announcements/${restore.dataset.annRestore}/restore`,{method:'POST'});await load();status('Announcement restored to its original audience.');}}if(read){await api('/api/announcements/read',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids:[Number(read.dataset.annRead)]})});await load();}if(archive){const yes=await showModal({title:'Archive announcement?',message:'It will be removed from the announcement wall.',confirmText:'Archive',cancelText:'Cancel'});if(yes){await api(`/api/announcements/${archive.dataset.annArchive}/archive`,{method:'POST'});await load();}}}catch(e){status(e.message,true);}});
 $('ann-topbar-bell')?.addEventListener('click',()=>{if(typeof openAppSection==='function')openAppSection('tab-notifications');switchView('wall');});
 $('ann-notify-nav')?.addEventListener('click',()=>{if(data?.canPublish){if(typeof openAppSection==='function')openAppSection('tab-notifications');switchView('compose');}});
 $('ann-refresh').addEventListener('click',load);if(new URLSearchParams(location.search).get('view')==='notifications'&&typeof openAppSection==='function')openAppSection('tab-notifications');load();setInterval(()=>{if(!document.hidden&&!dialog.open)load();},60000);draw();
});
