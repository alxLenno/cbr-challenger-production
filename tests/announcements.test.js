const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(admin,missing=[],random=Math.random){
 const nodes=new Map(),listeners={},drawn=[];
 function node(id){if(!nodes.has(id))nodes.set(id,{id,hidden:false,value:'',textContent:'',innerHTML:'',dataset:{},disabled:false,style:{},events:{},addEventListener(event,fn){this.events[event]=fn;},setAttribute(){},querySelectorAll(){return [];},querySelector(){return null;}});return nodes.get(id);}
 const form=node('ann-form');form.elements={audience:{value:'all'},template:{value:'none'}};
 node('ann-date').value='2027-01-10';node('ann-time').value='11:00';node('ann-venue').value='PEG hall';
 node('ann-preview-dialog').showModal=function(){this.open=true};node('ann-preview-dialog').close=function(){this.open=false};
 node('ann-canvas').getContext=()=>({set font(value){drawn.push('font:'+value)},drawImage(...args){drawn.push('background-image');if(args.length===9)drawn.push({artDestination:args.slice(5)});},fill(){drawn.push('background-pattern')},fillRect(){},ellipse(){},moveTo(){},lineTo(){},closePath(){},beginPath(){},arc(){},stroke(){},measureText(t){return {width:t.length*25}},fillText(text){drawn.push(text)}});
 const data={csrf:'test',posts:[],unread:0,canPublish:true,canPublishAll:admin,groups:[{id:11,name:'PEG 11',cohort:'Cohort 18'}]};
 const root=node('announcement-workspace');root.querySelector=selector=>selector.includes('checked')?{checked:true}:selector.includes('value="11"')?{checked:true}:null;
 const c=vm.createContext({document:{hidden:false,getElementById:id=>missing.includes(id)?null:node(id),addEventListener(e,f){listeners[e]=f}},fetch:async()=>({ok:true,json:async()=>data}),URLSearchParams,location:{search:''},setInterval(){},setTimeout(){},URL,FormData,Image:class{constructor(){this.naturalWidth=1200;this.naturalHeight=900;}set src(value){if(this.onload)this.onload();}},console,Math:Object.assign(Object.create(Math),{random})});
 vm.runInContext(fs.readFileSync('static/js/announcements.js','utf8'),c);listeners.DOMContentLoaded();
 return {nodes,node,form,drawn,data,ready:()=>new Promise(resolve=>setImmediate(resolve))};
}
test('leader composer excludes whole-team publishing and previews escaped content',async()=>{
 const s=setup(false);await s.ready();assert.equal(s.node('ann-all-label').hidden,true);assert.equal(s.form.elements.audience.value,'pegs');
 s.node('ann-title').value='<script>alert(1)</script>';s.node('ann-body').value='Bring your cards.';
 s.form.events.submit({preventDefault(){}});
 assert.equal(s.node('ann-preview-dialog').open,true);assert.match(s.node('ann-preview-content').innerHTML,/&lt;script&gt;/);assert.doesNotMatch(s.node('ann-preview-content').innerHTML,/<script>/);
});
test('all three branded poster styles reflect editable content and event details',async()=>{
 const s=setup(true);await s.ready();assert.equal(s.node('ann-all-label').hidden,false);
 s.node('ann-title').value='Our PEG gathering';s.node('ann-body').value='Grow together in the Word.';
 for(const style of ['lesson','celebration','reminder']){
  s.form.elements.template.value=style;s.form.events.input();assert.equal(s.node('ann-canvas').hidden,false);assert.equal(s.node('ann-download-poster').hidden,false);
  assert.ok(s.drawn.includes('CBR'));assert.ok(s.drawn.includes('Our PEG gathering'));assert.ok(s.drawn.includes('PEG hall'));assert.ok(s.drawn.includes('2027-01-10 · 11:00'));
 }
});

test('background images, typography controls and background removal redraw the poster',async()=>{
 const s=setup(true);await s.ready();s.form.elements.template.value='lesson';
 s.node('ann-title').value='Custom poster';s.node('ann-font').value='serif';s.node('ann-body-font').value='hand';s.node('ann-font-weight').value='900';s.node('ann-font-size').value='80';
 s.form.events.input();assert.ok(s.drawn.includes('font:900 80px Georgia'));assert.ok(s.drawn.some(value=>/^font:\d+px CBRHand, cursive$/.test(value)));
 s.node('ann-background').files=[new Blob(['image'],{type:'image/png'})];s.node('ann-background').events.change();
 assert.ok(s.drawn.includes('background-image'));assert.equal(s.node('ann-remove-background').hidden,false);
 s.node('ann-remove-background').events.click();assert.equal(s.node('ann-remove-background').hidden,true);assert.equal(s.node('ann-background').value,'');
});

test('outdated page markup shows a refresh notice without crashing initialization',()=>{
 const s=setup(true,['ann-background']);
 assert.match(s.node('ann-status').textContent,/Refresh this page/);
 assert.equal(s.form.events.submit,undefined);
});

test('default backgrounds work without uploads and can be shuffled',async()=>{
 const s=setup(true);await s.ready();s.form.elements.template.value='lesson';
 s.form.events.input();s.node('ann-shuffle-background').events.click();
 assert.equal(s.node('ann-canvas').hidden,false);
 assert.equal(s.node('ann-background').value,'');
 assert.ok(s.drawn.includes('CBR'));
});

test('random typography stays stable during editing and uses coordinated font controls',async()=>{
 const s=setup(true);await s.ready();s.form.elements.template.value='lesson';
 s.node('ann-shuffle-typography').events.click();
 const ids=['ann-font','ann-body-font','ann-font-weight','ann-font-size'];
 const chosen=ids.map(id=>s.node(id).value);
 s.node('ann-title').value='Updated title';s.form.events.input();
 assert.deepEqual(ids.map(id=>s.node(id).value),chosen);
 assert.ok(['sans','serif','display','hand'].includes(chosen[0]));
 assert.ok(['sans','serif'].includes(chosen[1]));
});

test('poster message and supplementary information remain separate',async()=>{
 const s=setup(true);await s.ready();s.form.elements.template.value='lesson';
 s.node('ann-poster-message').value='Come celebrate together';s.node('ann-body').value='Bring your notebook. Contact the PEG leader for transport.';
 s.form.events.input();assert.ok(s.drawn.includes('Come celebrate together'));
 assert.ok(!s.drawn.includes(s.node('ann-body').value));
});

test('an older page missing the optional poster message still loads notifications',async()=>{
 const s=setup(true,['ann-poster-message']);await s.ready();
 assert.equal(s.node('ann-status').textContent,'');
 assert.equal(s.node('ann-compose-tab').hidden,false);
 s.form.elements.template.value='lesson';s.form.events.input();
 assert.ok(s.drawn.includes('Join us as we grow in the Word.'));
});

test('generated backgrounds cover all twenty illustration and pattern families',async()=>{
 const found=new Set();
 for(let seed=1;seed<=200;seed++){
  const s=setup(true,[],()=>(seed-.5)/200);await s.ready();s.form.elements.template.value='lesson';s.form.events.input();
  found.add(s.node('ann-canvas').dataset.pattern);
 }
 assert.equal(found.size,20);
 for(const family of ['avatars','readers','community','books','botanical','stars','vertical-stripes','horizontal-stripes','diagonal-stripes','pinstripes'])assert.ok(found.has(family));
});

test('random palettes keep text contrast and layout stable while editing',async()=>{
 const luminance=hex=>{const v=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return v[0]*.2126+v[1]*.7152+v[2]*.0722;};
 const contrast=(a,b)=>(Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
 for(let seed=1;seed<=6;seed++){
  const s=setup(true,[],()=>seed/7);await s.ready();s.form.elements.template.value='reminder';s.node('ann-shuffle-typography').events.click();
  const c=s.node('ann-canvas'),palette=JSON.parse(c.dataset.palette),layout=c.dataset.layout;
  assert.ok(contrast(palette.ink,palette.light)>=4.5);assert.ok(contrast(palette.muted,palette.light)>=4.5);
  assert.ok(contrast(palette.accentDark,palette.dark)>=4.5);assert.ok(contrast(palette.accentLight,palette.light)>=4.5);
  s.form.events.input();assert.equal(c.dataset.layout,layout);assert.deepEqual(JSON.parse(c.dataset.palette),palette);
 }
});

test('creative compositions preserve CBR colours and keep message text below the headline',async()=>{
 const compositions=new Set();
 for(let seed=1;seed<=12;seed++){
  const s=setup(true,[],()=>seed/13);await s.ready();s.form.elements.template.value='reminder';
  s.node('ann-title').value='Our Community Bible Reading Celebration';s.node('ann-poster-message').value='Come together to celebrate growth and share what you have learned.';
  s.node('ann-shuffle-typography').events.click();
  const c=s.node('ann-canvas'),bounds=JSON.parse(c.dataset.textBounds),palette=JSON.parse(c.dataset.palette);
  compositions.add(c.dataset.composition);assert.match(palette.name,/^CBR /);
  assert.ok(bounds.bodyY>bounds.titleEnd+30);assert.ok(bounds.messageEnd<1070);
 }
 assert.equal(compositions.size,6);
});

test('illustration fills its focal panel rather than becoming a small inset thumbnail',async()=>{
 const s=setup(true,[],()=>.05);await s.ready();s.form.elements.template.value='reminder';
 s.form.events.input();const box=JSON.parse(s.node('ann-canvas').dataset.artBox);
 const draws=s.drawn.filter(v=>v&&typeof v==='object'&&v.artDestination);
 assert.ok(draws.length);assert.deepEqual(draws.at(-1).artDestination,[box.x,box.y,box.w,box.h]);
 assert.ok(box.h>=400);assert.ok(box.w>=900);
});

test('stripe patterns can combine with scene illustrations independently',async()=>{
 let call=0;const values=[.12,.82,.1];
 const s=setup(true,[],()=>values[call++%values.length]);await s.ready();s.form.elements.template.value='lesson';s.form.events.input();
 assert.equal(s.node('ann-canvas').dataset.pattern,'vertical-stripes');
 assert.match(s.node('ann-canvas').dataset.artwork,/biblical-gathering/);
});

test('announcements open from compact list into focused detail and return to the list',async()=>{
 const s=setup(true);await s.ready();
 s.data.posts=[{id:42,title:'Reading gathering',body:'Bring a notebook. <script>unsafe</script>',audience:'all',groups:[],author:'Course team',createdAt:'2026-12-01T10:00:00',unread:false,canManage:true,posterUrl:'/api/announcements/42/poster'}];
 await s.node('ann-refresh').events.click();
 assert.match(s.node('ann-wall').innerHTML,/ann-list-item/);assert.match(s.node('ann-wall').innerHTML,/data-ann-open="42"/);
 const target={closest:selector=>selector==='[data-ann-open]'?{dataset:{annOpen:'42'}}:null};
 await s.node('announcement-workspace').events.click({target});
 assert.equal(s.node('ann-wall').hidden,true);assert.equal(s.node('ann-detail').hidden,false);
 assert.match(s.node('ann-detail-content').innerHTML,/ann-reader-poster/);assert.match(s.node('ann-detail-content').innerHTML,/Additional information/);
 assert.match(s.node('ann-detail-content').innerHTML,/&lt;script&gt;/);assert.doesNotMatch(s.node('ann-detail-content').innerHTML,/<script>/);
 s.node('ann-back-to-list').events.click();assert.equal(s.node('ann-detail').hidden,true);assert.equal(s.node('ann-wall').hidden,false);
});

test('empty unread list provides a route back to all announcements',async()=>{
 const s=setup(true);await s.ready();
 await s.node('announcement-workspace').events.click({target:{closest:selector=>selector==='[data-ann-view]'?{dataset:{annView:'new'}}:null}});
 assert.match(s.node('ann-wall').innerHTML,/You’re all caught up/);
 assert.match(s.node('ann-wall').innerHTML,/View all announcements/);
 assert.match(s.node('ann-wall').innerHTML,/data-ann-view="wall"/);
});

test('Today shows only three recent audience-visible posts and opens their detail',async()=>{
 const s=setup(true);await s.ready();
 assert.equal(s.node('today-recent-announcements').hidden,true);
 s.data.posts=[1,2,3,4].map(id=>({id,title:`Update ${id}`,body:'Helpful details',audience:'all',groups:[],author:'Team',createdAt:'2026-12-01T10:00:00',unread:false,canManage:false}));
 s.data.archivedPosts=[{id:99,title:'Archived post'}];
 await s.node('ann-refresh').events.click();
 const html=s.node('today-recent-announcement-list').innerHTML;
 assert.equal(s.node('today-recent-announcements').hidden,false);
 assert.match(html,/Update 3/);assert.doesNotMatch(html,/Update 4|Archived post/);
 await s.node('today-recent-announcement-list').events.click({target:{closest:()=>({dataset:{recentAnnOpen:'2'}})}});
 assert.equal(s.node('ann-detail').hidden,false);assert.match(s.node('ann-detail-content').innerHTML,/Update 2/);
});
