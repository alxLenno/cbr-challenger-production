const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
const {bibleJourneyProgress}=require('../static/js/tabs/bible-journey.js');
const source=fs.readFileSync('static/js/app.js','utf8');
const helper=source.slice(source.indexOf('function readingContinuation('),source.indexOf('async function archiveActiveCard('));
const c=vm.createContext({bibleJourneyProgress,cardDisplayNumber:s=>Number(s.displayCardNumber||s.currentCardId),CBR_DATA:{bibleBooks:[{name:'Genesis',chapters:1},{name:'Revelation',chapters:22}]}});vm.runInContext(helper,c);
test('Card 8 continues to Card 9, never a new round while the Bible is incomplete',()=>{
 const result=c.readingContinuation({round:1,currentCardId:8,commencingDate:'2026-10-26',days:[],savedCards:[]});assert.equal(result.complete,false);assert.equal(result.nextCard,9);
});
test('completion requires the final chapter and excludes previous rounds',()=>{
 const state={round:2,currentCardId:12,commencingDate:'2026-10-26',days:[{readingPassages:[{book:'Genesis',startChapter:1,endChapter:1},{book:'Revelation',startChapter:1,endChapter:21}]}],savedCards:[{round:1,instanceId:'old',commencingDate:'2026-01-01',days:[{readingPassages:[{book:'Revelation',startChapter:22,endChapter:22}]}]}]};
 assert.equal(c.readingContinuation(state).complete,false);state.days[0].readingPassages[1].endChapter=22;assert.equal(c.readingContinuation(state).complete,true);
});
