const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(width=390,overflow=''){
 const nodes=new Map(),docEvents={},winEvents={},mediaEvents={};
 const document={activeElement:null,body:{style:{overflow}},getElementById:id=>node(id),querySelector:selector=>selector==='.left-column'?node('content'):null,addEventListener:(name,fn)=>docEvents[name]=fn};
 function node(id){if(!nodes.has(id)){const classes=new Set();nodes.set(id,{id,inert:false,attrs:{},events:{},textContent:'',classList:{contains:c=>classes.has(c),add:c=>classes.add(c),remove:c=>classes.delete(c)},setAttribute(k,v){this.attrs[k]=v;},removeAttribute(k){delete this.attrs[k];},addEventListener(k,f){this.events[k]=f;},focus(){document.activeElement=this;},contains(target){return target===this||(id==='sidebar-section'&&['sidebar-close','sidebar-profile-shortcut','nav','logout'].includes(target?.id));},getClientRects(){return [1];},querySelectorAll(selector){return selector.startsWith('.tab-btn')?[node('nav'),node('sidebar-profile-shortcut')]:[node('sidebar-close'),node('nav'),node('sidebar-profile-shortcut'),node('logout')];}});}return nodes.get(id);}
 const media={matches:width<=900,addEventListener:(name,fn)=>mediaEvents[name]=fn};
 const window={innerWidth:width,matchMedia:()=>media,addEventListener:(name,fn)=>winEvents[name]=fn};
 const context=vm.createContext({document,window,MutationObserver:class{observe(){}}});
 const html=fs.readFileSync('templates/index.html','utf8');
 vm.runInContext(html.slice(html.indexOf("    const hamburger = document.getElementById('hamburger-btn');"),html.indexOf('    // Sync theme toggle')),context);
 vm.runInContext(fs.readFileSync('static/js/sidebar.js','utf8'),context);docEvents.DOMContentLoaded();
 return {node,document,window,media,docEvents,open:()=>vm.runInContext('openSidebar()',context),close:()=>window.closeSidebar(),resize:w=>{window.innerWidth=w;media.matches=w<=900;mediaEvents.change();}};
}
test('mobile drawer isolates background, locks scrolling and restores previous state on close',()=>{
 const s=setup(390,'clip');s.node('content').inert=true;
 s.open();assert.equal(s.node('main-header').inert,true);assert.equal(s.node('content').inert,true);assert.equal(s.document.body.style.overflow,'hidden');assert.equal(s.document.activeElement.id,'sidebar-close');assert.equal(s.node('sidebar-section').attrs['aria-modal'],'true');
 s.open();s.close();assert.equal(s.document.body.style.overflow,'clip');assert.equal(s.node('main-header').inert,false);assert.equal(s.node('content').inert,true);assert.equal(s.document.activeElement.id,'hamburger-btn');assert.equal(s.node('sidebar-section').inert,true);
});
test('backdrop and close button dismiss drawer and restore navigation state',()=>{
 const s=setup();for(const dismiss of [()=>s.node('mobile-sidebar-overlay').events.click(),()=>s.node('sidebar-close').events.click()]){s.open();dismiss();assert.equal(s.node('sidebar-section').classList.contains('open'),false);assert.equal(s.node('hamburger-btn').attrs['aria-expanded'],'false');assert.equal(s.document.body.style.overflow,'');}
});
test('keyboard focus stays inside drawer and Escape closes it',()=>{
 const s=setup();s.open();let prevented=false;s.node('logout').focus();s.docEvents.keydown({key:'Tab',shiftKey:false,preventDefault(){prevented=true;}});assert.equal(prevented,true);assert.equal(s.document.activeElement.id,'sidebar-close');
 s.docEvents.keydown({key:'Tab',shiftKey:true,preventDefault(){}});assert.equal(s.document.activeElement.id,'logout');
 s.docEvents.keydown({key:'Escape',preventDefault(){}});assert.equal(s.node('sidebar-section').classList.contains('open'),false);
});
test('desktop transition clears mobile overlay and restores content access and scroll state',()=>{
 const s=setup();s.open();s.resize(1200);assert.equal(s.node('sidebar-section').inert,false);assert.equal(s.node('main-header').inert,false);assert.equal(s.node('content').inert,false);assert.equal(s.node('mobile-sidebar-overlay').classList.contains('open'),false);assert.equal(s.document.body.style.overflow,'');assert.equal(s.document.activeElement.id,'sidebar-profile-shortcut');
 s.resize(390);assert.equal(s.node('sidebar-section').inert,true);
});
test('desktop does not activate the mobile scroll lock or dialog role',()=>{
 const s=setup(1200);s.open();assert.equal(s.document.body.style.overflow,'');assert.equal(s.node('main-header').inert,false);assert.equal(s.node('sidebar-section').attrs['aria-modal'],undefined);
});
