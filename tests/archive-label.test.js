const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('static/js/app.js','utf8');
const fn=source.slice(source.indexOf('function syncActiveCardToArchiveIfNeeded()'),source.indexOf('\n}',source.indexOf('function syncActiveCardToArchiveIfNeeded()'))+2);
test('autosaving corrected Card 7 preserves its label, identity and entries',()=>{
 const state={currentCardId:6,displayCardNumber:7,activeInstanceId:'sep28',commencingDate:'2026-09-28',days:[{dayNumber:1,morningChapters:6}],weeks:[],savedCards:[{instanceId:'sep28',displayCardNumber:7}]};
 const c=vm.createContext({appState:state,isViewingHistory:false,calculateScores:()=>({totalScore:14,totalLaxity:26})});vm.runInContext(fn,c);c.syncActiveCardToArchiveIfNeeded();
 assert.equal(state.savedCards[0].displayCardNumber,7);assert.equal(state.savedCards[0].currentCardId,6);assert.equal(state.savedCards[0].instanceId,'sep28');assert.equal(state.savedCards[0].days[0].morningChapters,6);
 delete state.displayCardNumber;c.syncActiveCardToArchiveIfNeeded();assert.equal(state.savedCards[0].displayCardNumber,7);
});
