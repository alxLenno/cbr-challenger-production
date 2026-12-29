const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('static/js/app.js','utf8');
const helper=source.slice(source.indexOf('function normalizeReadingPassage('),source.indexOf('function getReadingPassagesFromForm('));
const context=vm.createContext({CBR_DATA:{bibleBooks:[{name:'Genesis',chapters:50},{name:'Exodus',chapters:40},{name:'Revelation',chapters:22}]},addDays:(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}});vm.runInContext(helper,context);
const passage=(book,startChapter,endChapter)=>({book,startChapter,endChapter});
const state=()=>({round:1,currentCardId:2,instanceId:'active',commencingDate:'2026-12-01',days:[],savedCards:[]});
test('continues after the final passage of the latest prior day, skipping gaps and future dates',()=>{
 const s=state();s.days=[{dayNumber:1,readingPassages:[passage('Genesis',48,50),passage('Exodus',1,3)]},{dayNumber:5,readingPassages:[passage('Exodus',10,12)]}];
 const r=context.suggestReadingStart(s,4);assert.equal(r.book,'Exodus');assert.equal(r.startChapter,4);assert.equal(r.endChapter,4);
});
test('moves to the next book at the last chapter and does not restart after Revelation',()=>{
 const s=state();s.days=[{dayNumber:1,bibleBook:'Genesis',startChapter:49,endChapter:50}];assert.equal(context.suggestReadingStart(s,2).book,'Exodus');
 s.days=[{dayNumber:1,readingPassages:[passage('Revelation',21,22)]}];assert.equal(context.suggestReadingStart(s,2),null);
});
test('uses previous card readings in the same round and ignores stale active snapshots',()=>{
 const s=state();s.savedCards=[{round:1,currentCardId:1,commencingDate:'2026-11-03',days:[{dayNumber:28,readingPassages:[passage('Genesis',10,13)]}]},{...s,days:[{dayNumber:1,readingPassages:[passage('Genesis',30,40)]}]},{round:2,commencingDate:'2026-11-30',days:[{dayNumber:1,readingPassages:[passage('Exodus',1,20)]}]}];
 assert.equal(context.suggestReadingStart(s,1).startChapter,14);
});
test('missing or invalid reading references do not fabricate a continuation',()=>{
 const s=state();s.days=[{dayNumber:1,readingPassages:[passage('Genesis',1,70)]}];assert.equal(context.suggestReadingStart(s,2),null);
});
