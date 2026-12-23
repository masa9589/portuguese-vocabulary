/* Meu Vocabulario v0.6 — independent directions, word/expression learning, expanded lexical notes. */
(() => {
  'use strict';
  const WORDS = Array.isArray(window.VOCABULARY) ? window.VOCABULARY.filter(w => w && w.id && w.pt && Array.isArray(w.meanings) && w.meanings.length) : [];
  const BY_ID = new Map(WORDS.map(w => [w.id, w]));
  const KEY = 'por_vocab_v02_progress';
  const PREF_KEY='por_vocab_v06_preferences';
  const kindOf=w=>w.kind||(/\s/.test(w.pt)?'expression':'word');
  const normDir=d=>d==='recall'?'recall':'read';
  const normKind=k=>k==='expression'?'expression':'word';
  const EVENT_KEY = 'por_vocab_v02_events';
  const CYCLE_KEY = 'por_vocab_v02_cycles';
  const SESSION_KEY = 'por_vocab_v02_session';
  const LESSON_PROGRESS_KEY = 'por_vocab_v05_lesson_progress';
  const LESSONS = Array.isArray(window.LESSONS) ? window.LESSONS : [];
  const MAX_EVENT_LOG = 18000;
  const RECOMMENDED_NEW = 12;
  const NEW_BATCH_SIZE = 20;
  const SESSION_REVIEW_MAX = 38;
  const CATEGORY_SESSION_MAX = 22;
  const STATUS = {new:'未学習',learning:'学習中',familiar:'定着途中',mastered:'習得済み'};
  const POS = {noun:'名詞',verb:'動詞',adjective:'形容詞',adverb:'副詞',phrase:'表現',numeral:'数詞'};
  const CAT_ICON = {'住居':'⌂','身体・健康':'♡','健康・医療':'✚','動詞':'↗','日常表現':'✦','仕事・ビジネス':'▣','IT・テクノロジー':'⌘','数字・数詞':'#','人・家族':'♧','交通・街':'◇','食事':'♨','衣服・持ち物':'◈','形容詞・状態':'◉','時間・頻度':'◷','生活・身の回り':'⌂'};
  const $ = id => document.getElementById(id);
  const dayKey = (ts=Date.now()) => {const d=new Date(ts);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const nextDay = n => {const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+Math.max(1,n));return d.getTime();};
  const saveJSON = (key, data) => {try {localStorage.setItem(key,JSON.stringify(data));return true;}catch(e){console.warn('Cannot save',e);return false;}};
  const readJSON = (key,fallback) => {try {const v=JSON.parse(localStorage.getItem(key));return v==null?fallback:v;}catch(e){return fallback;}};
  const copy = v => JSON.parse(JSON.stringify(v));
  const setText = (id,t) => {const e=$(id);if(e)e.textContent=String(t);};
  const setStat = (id,big,small) => {const e=$(id);if(!e)return;e.replaceChildren(document.createTextNode(String(big)),el('span','',small));};
  const toggle = (id,hide) => {const e=$(id);if(e)e.classList.toggle('hidden',!!hide);};
  const el = (tag,className,text) => {const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=String(text);return e;};
  const signedHash = s => {let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619);}return h>>>0;};
  const shuffled = (words,seed) => words.slice().sort((a,b)=>signedHash(seed+a.id)-signedHash(seed+b.id));

  function modeModel() {return {passedDates:[],dueAt:0,intervalDays:0,streak:0,lastGrade:null,lastSuccessDate:'',lastPracticeDate:'',failedDate:'',lapses:0,ease:2.3};}
  function normalizeMode(x) {
    const m={...modeModel(),...(x&&typeof x==='object'?x:{})};
    if (!Array.isArray(m.passedDates))m.passedDates=[];
    m.passedDates=[...new Set(m.passedDates.filter(v=>typeof v==='string'))].slice(-50);
    return m;
  }
  function migrateOld() {
    const old=readJSON('por_vocab_v01_progress',{});
    const next={};
    if(old&&typeof old==='object'&&!Array.isArray(old))for(const [id,r] of Object.entries(old)) {
      if(!BY_ID.has(id)||!r||typeof r!=='object')continue;
      const dates=Array.isArray(r.successDates)?r.successDates.filter(v=>typeof v==='string'):[];
      const m=normalizeMode({passedDates:dates,dueAt:Number(r.nextDueAt)||0,intervalDays:Number(r.intervalDays)||1,streak:dates.length,lastGrade:r.lastGrade??null,lapses:Number(r.lapses)||0,lastSuccessDate:dates.at(-1)||''});
      next[id]={firstSeenDate:r.firstSeenDate||dates[0]||dayKey(),read:m,recall:null};
    }
    return next;
  }
  let progress=readJSON(KEY,null);
  let events=readJSON(EVENT_KEY,null);
  let cycles=readJSON(CYCLE_KEY,{});
  let lessonProgress=readJSON(LESSON_PROGRESS_KEY,{});
  if(!progress||typeof progress!=='object'||Array.isArray(progress))progress=migrateOld();
  if(!Array.isArray(events))events=readJSON('por_vocab_v01_events',[]).map(e=>({...e,direction:'read'}));
  if(!cycles||typeof cycles!=='object'||Array.isArray(cycles))cycles={};
  if(!lessonProgress||typeof lessonProgress!=='object'||Array.isArray(lessonProgress))lessonProgress={};
  function persist() {saveJSON(KEY,progress);saveJSON(EVENT_KEY,events.slice(-MAX_EVENT_LOG));saveJSON(CYCLE_KEY,cycles);saveJSON(LESSON_PROGRESS_KEY,lessonProgress);}
  let prefs=readJSON(PREF_KEY,{direction:'read',kind:'word',newCategory:'all'});
  if(!prefs||typeof prefs!=='object')prefs={};
  const selectedDir=()=>normDir(prefs.direction);
  const selectedKind=()=>normKind(prefs.kind);
  const selectedCategory=()=>prefs.newCategory||'all';
  const dirLabel=d=>d==='recall'?'日 → 葡':'葡 → 日';
  const kindLabel=k=>k==='expression'?'熟語・複数語表現':'単語';
  const matches=(w,cat,kind)=>kindOf(w)===kind&&(cat==='all'||(cat.startsWith('root:')?(w.relatedRoots||[]).includes(cat.slice(5)):w.category===cat));
  const getRec = w => progress[w.id]||null;
  function ensureRec(w){if(!progress[w.id])progress[w.id]={firstSeenDate:dayKey(),read:null,recall:null};return progress[w.id];}
  function readMode(rec,dir){return rec&&rec[dir]?normalizeMode(rec[dir]):null;}
  function modeDue(rec,dir) {
    const m=readMode(rec,dir);
    return !!m && (!m.dueAt||m.dueAt<=Date.now()) && !(m.lastSuccessDate===dayKey()&&m.lastGrade===2);
  }
  function statusOf(w){
    const r=getRec(w);if(!r)return 'new';
    const a=readMode(r,'read'),b=readMode(r,'recall');
    if(a&&b&&a.passedDates.length>=2&&b.passedDates.length>=4&&b.intervalDays>=14)return 'mastered';
    if((a&&a.passedDates.length>=2)||(b&&b.passedDates.length>=1))return 'familiar';
    return 'learning';
  }
  function card(w,direction){return {id:w.id,direction,isRetry:false};}
  function dueCards(category='all',dir=selectedDir(),kind=selectedKind()){
    return WORDS.filter(w=>matches(w,category,kind)&&modeDue(getRec(w),dir)).map(w=>card(w,dir)).sort((a,b)=>Number(progress[a.id]?.[dir]?.dueAt||0)-Number(progress[b.id]?.[dir]?.dueAt||0));
  }
  function allDueCards(){return ['read','recall'].flatMap(d=>['word','expression'].flatMap(k=>dueCards('all',d,k)));}
  function rootsOf(c){return BY_ID.get(c.id)?.relatedRoots||[];}
  function spread(list){
    const pending=list.slice(),out=[],recent=[];
    while(pending.length){
      let i=pending.findIndex(c=>!rootsOf(c).some(r=>recent.includes(r)));
      if(i<0)i=pending.findIndex(c=>!rootsOf(c).some(r=>rootsOf(out.at(-1)||{}).includes(r)));
      if(i<0)i=0;
      const c=pending.splice(i,1)[0];out.push(c);
      recent.splice(0,recent.length,...out.slice(-3).flatMap(rootsOf));
    }
    return out;
  }
  function newCandidates(category='all',dir=selectedDir(),kind=selectedKind()){
    const words=WORDS.filter(w=>matches(w,category,kind)&&!readMode(getRec(w),dir));
    const sorted=shuffled(words,dayKey()+'|'+dir+'|'+kind+'|'+category).sort((a,b)=>(Number(a.level)||2)-(Number(b.level)||2));
    if(category!=='all'||kind==='expression')return sorted;
    // Thematic blocks for new words, not a forced daily limit.
    const groups=new Map();for(const w of sorted){if(!groups.has(w.category))groups.set(w.category,[]);groups.get(w.category).push(w);}
    const out=[];while(groups.size){for(const [k,items] of groups){out.push(...items.splice(0,7));if(!items.length)groups.delete(k);}}return out;
  }
  function introducedToday(dir=selectedDir(),kind=selectedKind()){const first=new Map();for(const e of events){if(e.direction===dir&&!first.has(e.id))first.set(e.id,e.date);}return WORDS.filter(w=>kindOf(w)===kind&&first.get(w.id)===dayKey()).length;}
  function newBudget(nDue,dir=selectedDir(),kind=selectedKind()){const recommended=nDue>24?0:nDue>12?5:RECOMMENDED_NEW;return Math.max(0,recommended-introducedToday(dir,kind));}
  function lessonModel(){return {passedDates:[],dueAt:0,intervalDays:0,streak:0,lastGrade:null,lastPracticeDate:'',lapses:0};}
  function migrateLessonEvents(){
    // Older backups omit lessonProgress. Reconstruct missing entries conservatively from dated answers.
    const known=new Map(LESSONS.flatMap(l=>l.cards.map(c=>[c.id,l.id+'::'+c.id])));
    const byCard=new Map();for(const e of events){const key=known.get(e.id);if(e.direction!=='lesson'||!key||lessonProgress[key])continue;if(!byCard.has(key))byCard.set(key,[]);byCard.get(key).push(e);}
    for(const [key,es] of byCard){
      const dates=new Map();for(const e of es.sort((a,b)=>a.timestamp-b.timestamp)){const d=e.date||dayKey(e.timestamp);if(!dates.has(d))dates.set(d,[]);dates.get(d).push(e);}
      const m=lessonModel(),stages=[1,3,7,14,30,60,120];
      for(const [day,rows] of dates){const g=Number(rows.at(-1).grade);m.lastGrade=g;m.lastPracticeDate=day;m.lapses+=rows.filter(x=>Number(x.grade)===0).length;
        if(g===2&&!rows.some(e=>Number(e.grade)!==2)){m.passedDates.push(day);m.streak++;m.intervalDays=stages[Math.min(m.streak-1,stages.length-1)];}else{m.streak=0;m.intervalDays=1;}
        const d=new Date(day+'T12:00:00');d.setDate(d.getDate()+Math.max(1,m.intervalDays));d.setHours(0,0,0,0);m.dueAt=d.getTime();
      }lessonProgress[key]=m;
    }
    if(byCard.size)saveJSON(LESSON_PROGRESS_KEY,lessonProgress);
  }
  migrateLessonEvents();
  function lessonRecord(id){return lessonProgress[id]||null;}
  function ensureLessonRecord(id){if(!lessonProgress[id])lessonProgress[id]=lessonModel();return lessonProgress[id];}
  function lessonCards(){return LESSONS.flatMap(l=>l.cards.map(c=>({lessonId:l.id,cardId:c.id,key:l.id+'::'+c.id})));}
  function lessonDueItems(lessonId=null){return lessonCards().filter(c=>(!lessonId||c.lessonId===lessonId)&&lessonRecord(c.key)&&Number(lessonRecord(c.key).dueAt)<=Date.now());}
  function lessonDueCount(lessonId=null){return lessonDueItems(lessonId).length;}
  function overdueCount(){const midnight=new Date();midnight.setHours(0,0,0,0);const cutoff=midnight.getTime();
    const vocab=allDueCards().filter(c=>{const m=progress[c.id]?.[c.direction];return m&&Number(m.dueAt)<cutoff;}).length;
    const lesson=lessonCards().filter(c=>{const m=lessonRecord(c.key);return m&&Number(m.dueAt)<cutoff;}).length;
    return vocab+lesson;
  }
  function nextDueDate(){const future=[];
    for(const r of Object.values(progress))for(const direction of ['read','recall']){const m=r?.[direction];if(m&&Number(m.dueAt)>Date.now())future.push(Number(m.dueAt));}
    for(const r of Object.values(lessonProgress))if(r&&Number(r.dueAt)>Date.now())future.push(Number(r.dueAt));
    if(!future.length)return '未定';const d=new Date(Math.min(...future));return `${d.getMonth()+1}/${d.getDate()}`;
  }
  function markLessonGrade(card,grade){const key=session.lessonId+'::'+card.id;const m=ensureLessonRecord(key);const today=dayKey();
    if(grade===2){
      if(!card.isRetry&&!m.passedDates.includes(today)){
        m.passedDates.push(today);m.streak=(m.streak||0)+1;
        const stages=[1,3,7,14,30,60,120];m.intervalDays=stages[Math.min(m.streak-1,stages.length-1)];
      }
      m.dueAt=nextDay(Math.max(1,m.intervalDays||1));
    }else{
      m.streak=0;m.intervalDays=1;m.dueAt=nextDay(1);
      if(grade===0)m.lapses=(m.lapses||0)+1;
    }
    m.lastGrade=grade;m.lastPracticeDate=today;
  }
  function counts(){const c={new:0,learning:0,familiar:0,mastered:0};for(const w of WORDS)c[statusOf(w)]++;return c;}
  function getStreak(){const days=new Set(events.map(e=>e.date));const d=new Date();d.setHours(12,0,0,0);if(!days.has(dayKey(d.getTime())))d.setDate(d.getDate()-1);let n=0;for(let i=0;i<600;i++){if(!days.has(dayKey(d.getTime())))break;n++;d.setDate(d.getDate()-1);}return n;}
  function genderText(w){
    if(w.pos==='noun'){
      if(w.pluralOnly)return w.gender==='m'?'男性名詞・複数形 · os '+w.pt:'女性名詞・複数形 · as '+w.pt;
      return w.gender==='m'?'男性名詞 · o '+w.pt:w.gender==='f'?'女性名詞 · a '+w.pt:w.gender==='both'?'男性・女性共通名詞 · o/a '+w.pt:'名詞';
    }
    if(w.pos==='adjective'){
      const irregular={bom:'boa',mau:'má'};
      const fem=irregular[w.pt]||(w.pt.endsWith('o')?w.pt.slice(0,-1)+'a':w.pt);
      return `形容詞 · 男性 ${w.pt} / 女性 ${fem}`;
    }
    return POS[w.pos]||w.pos;
  }
  function sourceOf(w){return Array.isArray(w.sources)?w.sources.join(' / '):(w.source||'');}

  const irregular = {
    ser:{present:['sou','é','somos','são'],past:['fui','foi','fomos','foram'],imperfect:['era','era','éramos','eram']},
    estar:{present:['estou','está','estamos','estão'],past:['estive','esteve','estivemos','estiveram'],imperfect:['estava','estava','estávamos','estavam']},
    ter:{present:['tenho','tem','temos','têm'],past:['tive','teve','tivemos','tiveram'],imperfect:['tinha','tinha','tínhamos','tinham']},
    ir:{present:['vou','vai','vamos','vão'],past:['fui','foi','fomos','foram'],imperfect:['ia','ia','íamos','iam']},
    poder:{present:['posso','pode','podemos','podem'],past:['pude','pôde','pudemos','puderam'],imperfect:['podia','podia','podíamos','podiam']},
    querer:{present:['quero','quer','queremos','querem'],past:['quis','quis','quisemos','quiseram'],imperfect:['queria','queria','queríamos','queriam']},
    fazer:{present:['faço','faz','fazemos','fazem'],past:['fiz','fez','fizemos','fizeram'],imperfect:['fazia','fazia','fazíamos','faziam']},
    saber:{present:['sei','sabe','sabemos','sabem'],past:['soube','soube','soubemos','souberam'],imperfect:['sabia','sabia','sabíamos','sabiam']},
    ver:{present:['vejo','vê','vemos','veem'],past:['vi','viu','vimos','viram'],imperfect:['via','via','víamos','viam']},
    vir:{present:['venho','vem','vimos','vêm'],past:['vim','veio','viemos','vieram'],imperfect:['vinha','vinha','vínhamos','vinham']},
    dar:{present:['dou','dá','damos','dão'],past:['dei','deu','demos','deram'],imperfect:['dava','dava','dávamos','davam']},
    dizer:{present:['digo','diz','dizemos','dizem'],past:['disse','disse','dissemos','disseram'],imperfect:['dizia','dizia','dizíamos','diziam']},
    trazer:{present:['trago','traz','trazemos','trazem'],past:['trouxe','trouxe','trouxemos','trouxeram'],imperfect:['trazia','trazia','trazíamos','traziam']},
    manter:{present:['mantenho','mantém','mantemos','mantêm'],past:['mantive','manteve','mantivemos','mantiveram'],imperfect:['mantinha','mantinha','mantínhamos','mantinham']},
    reduzir:{present:['reduzo','reduz','reduzimos','reduzem'],past:['reduzi','reduziu','reduzimos','reduziram'],imperfect:['reduzia','reduzia','reduzíamos','reduziam']},
    descer:{present:['desço','desce','descemos','descem']},
    esquecer:{present:['esqueço','esquece','esquecemos','esquecem']},
    desaparecer:{present:['desapareço','desaparece','desaparecemos','desaparecem']},
    conseguir:{present:['consigo','consegue','conseguimos','conseguem']},
    conhecer:{present:['conheço','conhece','conhecemos','conhecem']},
    oferecer:{present:['ofereço','oferece','oferecemos','oferecem']},
    esclarecer:{present:['esclareço','esclarece','esclarecemos','esclarecem']},
    acontecer:{present:['aconteço','acontece','acontecemos','acontecem']},
    ouvir:{present:['ouço','ouve','ouvimos','ouvem']},
    sentir:{present:['sinto','sente','sentimos','sentem']},
    preferir:{present:['prefiro','prefere','preferimos','preferem']},
    dormir:{present:['durmo','dorme','dormimos','dormem']},
    medir:{present:['meço','mede','medimos','medem']},
    pedir:{present:['peço','pede','pedimos','pedem']},
    perder:{present:['perco','perde','perdemos','perdem']},
    sair:{present:['saio','sai','saímos','saem'],past:['saí','saiu','saímos','saíram'],imperfect:['saía','saía','saíamos','saíam']},
    cair:{present:['caio','cai','caímos','caem'],past:['caí','caiu','caímos','caíram'],imperfect:['caía','caía','caíamos','caíam']},
    ler:{present:['leio','lê','lemos','leem'],past:['li','leu','lemos','leram']},
    começar:{present:['começo','começa','começamos','começam'],past:['comecei','começou','começamos','começaram']},
    chegar:{past:['cheguei','chegou','chegamos','chegaram']},
    pagar:{past:['paguei','pagou','pagamos','pagaram']},
    ligar:{past:['liguei','ligou','ligamos','ligaram']},
    alugar:{past:['aluguei','alugou','alugamos','alugaram']},
    trocar:{past:['troquei','trocou','trocamos','trocaram']},
    ficar:{past:['fiquei','ficou','ficamos','ficaram']},
    colocar:{past:['coloquei','colocou','colocamos','colocaram']},
    procurar:{past:['procurei','procurou','procuramos','procuraram']},
    repetir:{present:['repito','repete','repetimos','repetem']},
    seguir:{present:['sigo','segue','seguimos','seguem']},
    descobrir:{present:['descubro','descobre','descobrimos','descobrem']},
    construir:{present:['construo','constrói','construímos','constroem']},
    decidir:{present:['decido','decide','decidimos','decidem']},
    dirigir:{present:['dirijo','dirige','dirigimos','dirigem']},
    atingir:{present:['atinjo','atinge','atingimos','atingem']},
    dividir:{present:['divido','divide','dividimos','dividem']}
  };
  function regularConj(v){
    const last=v.slice(-2),stem=v.slice(0,-2);
    if(!['ar','er','ir'].includes(last))return null;
    if(last==='ar'){
      let first=stem+'ei';
      if(stem.endsWith('c'))first=stem.slice(0,-1)+'quei';
      else if(stem.endsWith('g'))first=stem.slice(0,-1)+'guei';
      else if(stem.endsWith('ç'))first=stem.slice(0,-1)+'cei';
      return {present:[stem+'o',stem+'a',stem+'amos',stem+'am'],past:[first,stem+'ou',stem+'amos',stem+'aram'],imperfect:[stem+'ava',stem+'ava',stem+'ávamos',stem+'avam']};
    }
    if(last==='er')return {present:[stem+'o',stem+'e',stem+'emos',stem+'em'],past:[stem+'i',stem+'eu',stem+'emos',stem+'eram'],imperfect:[stem+'ia',stem+'ia',stem+'íamos',stem+'iam']};
    return {present:[stem+'o',stem+'e',stem+'imos',stem+'em'],past:[stem+'i',stem+'iu',stem+'imos',stem+'iram'],imperfect:[stem+'ia',stem+'ia',stem+'íamos',stem+'iam']};
  }
  function conjugations(w){if(w.pos!=='verb')return null;const v=w.pt.trim().toLowerCase();const regular=regularConj(v);const exceptions=irregular[v]||{};const fromData=w.conjugations||{};
    if(!regular&&!Object.keys(exceptions).length)return null;
    let base={...(regular||{}),...exceptions,...fromData};
    // A present-only irregular entry may have predictable past but non-standard first person; avoid asserting guessed forms.
    if(['conseguir','conhecer','oferecer','esclarecer','acontecer','ouvir','sentir','preferir','dormir','medir','pedir','perder','repetir','seguir','descobrir','construir','dirigir','atingir'].includes(v)){
      // Keep ordinary -er/-ir past only where the pattern is regular.
      if(['construir'].includes(v)){delete base.past;delete base.imperfect;}
    }
    if(['sair','cair','ler','ver','vir','ir','ser'].includes(v))base={...base};
    // For orthography changes, explicit past above overrides regular.
    return base;
  }
  function renderConjugation(container,w){container.replaceChildren();const forms=conjugations(w);if(!forms)return false;
    const labels={present:'現在形',past:'過去形（完了過去）',imperfect:'過去形（不完全過去）'};
    for(const key of ['present','past','imperfect']){
      const arr=forms[key];if(!Array.isArray(arr)||arr.length!==4)continue;
      const div=el('div','conj-row'),head=el('strong','',labels[key]),body=el('span','conj-forms',arr.map((v,i)=>['eu','você','nós','eles'][i]+' '+v).join(' / '));
      div.append(head,body);container.append(div);
    }
    return !!container.childElementCount;
  }

  let page='home';
  let session=null;
  let queue=[];
  let current=null;
  let revealed=false;
  let answerStartedAt=Date.now();
  let snapshots=[];
  let detailId=null;
  let dictShown=60;

  function saveSession(){saveJSON(SESSION_KEY,session?{session,queue,current,revealed,ts:Date.now()}:null);}
  function restoreSession(){const s=readJSON(SESSION_KEY,null);if(!s||!s.session||!Array.isArray(s.queue)||Date.now()-s.ts>16*3600*1000)return;
    const ss=s.session,cards=[...(s.current?[s.current]:[]),...s.queue];
    if(ss.mode==='lesson'){const ids=new Set((LESSONS.find(l=>l.id===ss.lessonId)?.cards||[]).map(c=>c.id));if(!cards.every(c=>ids.has(c.id)))return;}
    else if(!ss.direction||!ss.kind||!cards.every(c=>BY_ID.has(c.id)&&c.direction===ss.direction&&kindOf(BY_ID.get(c.id))===ss.kind))return;
    session=ss;queue=s.queue;current=s.current;revealed=!!s.revealed;
  }
  restoreSession();
  function setPage(name){page=name;for(const n of ['home','study','dictionary','audio'])toggle('page-'+n,n!==name);
    for(const btn of document.querySelectorAll('.tab'))btn.classList.toggle('active',btn.dataset.page===name);
    toggle('actionDock',name!=='study'||!current);
    if(name==='home')renderHome();if(name==='study')renderStudy();if(name==='dictionary')renderDictionary();if(name==='audio'&&window.refreshAudioLibrary)window.refreshAudioLibrary();
    window.scrollTo({top:0,behavior:'instant'});
  }
  function cycleKey(cat,dir=selectedDir(),kind=selectedKind()){return 'v06|'+dir+'|'+kind+'|'+cat;}
  function getCycle(cat,dir=selectedDir(),kind=selectedKind()){
    const key=cycleKey(cat,dir,kind);
    if(!cycles[key]||!Array.isArray(cycles[key].seen)){
      const legacy=cycles[cat];const legacyIds=new Set(legacy?.seen||[]);
      const seen=[...new Set(events.filter(e=>e.mode==='category'&&e.direction===dir&&legacyIds.has(e.id)&&BY_ID.has(e.id)&&matches(BY_ID.get(e.id),cat,kind)).map(e=>e.id))];
      cycles[key]={round:Math.max(1,Number(legacy?.round)||1),seen};
    }return cycles[key];
  }
  function getRemainingCycle(cat,dir=selectedDir(),kind=selectedKind()){const c=getCycle(cat,dir,kind),seen=new Set(c.seen);return WORDS.filter(w=>matches(w,cat,kind)&&!seen.has(w.id));}
  function weakCandidates(dir=selectedDir(),kind=selectedKind()){
    return WORDS.filter(w=>kindOf(w)===kind&&getRec(w)).filter(w=>{const m=readMode(getRec(w),dir);return m&&!(m.lastSuccessDate===dayKey()&&m.lastGrade===2)&&(m.lastGrade!==2||m.lapses>0||(!m.dueAt||m.dueAt<=Date.now()));}).sort((a,b)=>(progress[b.id]?.[dir]?.lapses||0)-(progress[a.id]?.[dir]?.lapses||0));
  }
  function startLessonSession(lessonId,onlyDue=false){
    const lesson=LESSONS.find(x=>x.id===lessonId)||LESSONS[0];
    if(!lesson)return;
    const dueIds=new Set(onlyDue?lessonDueItems(lesson.id).map(x=>x.cardId):[]);const list=lesson.cards.filter(card=>!onlyDue||dueIds.has(card.id)).map(card=>({id:card.id,direction:'lesson',isRetry:false}));if(lesson.id.startsWith('grammar-')&&!onlyDue)list.sort((a,b)=>Number(!!lessonRecord(lesson.id+'::'+a.id))-Number(!!lessonRecord(lesson.id+'::'+b.id)));
    session={mode:'lesson',cat:lesson.id,label:lesson.title,lessonId:lesson.id,onlyDue,initialTotal:list.length,completed:0,attempts:{},grades:[0,0,0],startedAt:Date.now()};
    queue=list;current=queue.shift()||null;revealed=false;answerStartedAt=Date.now();snapshots=[];saveSession();setPage('study');
  }
  function startSession(mode='today',cat='all',forceReset=true,dir=selectedDir(),kind=selectedKind()){
    if(mode==='today'&&!forceReset&&session?.mode==='today'&&current){setPage('study');return;}
    if(mode==='today'){const due=allDueCards().filter(c=>kindOf(BY_ID.get(c.id))===kind);const bridge=WORDS.filter(w=>kindOf(w)===kind&&progress[w.id]?.read?.lastGrade===2&&!progress[w.id]?.recall).map(w=>card(w,'recall'));const fresh=newCandidates(selectedCategory(),'read',kind).slice(0,12).map(w=>card(w,'read'));const r=[...due.filter(c=>c.direction==='recall'),...bridge],p=[...due.filter(c=>c.direction==='read'),...fresh],list=[];while((r.length||p.length)&&list.length<38){const next=(list.length%2?r.shift()||p.shift():p.shift()||r.shift());if(next&&!list.some(c=>c.id===next.id&&c.direction===next.direction))list.push(next);}session={mode:'today',cat:'all',direction:dir,kind,label:'今日の学習 · 両方向',initialTotal:list.length,completed:0,attempts:{},grades:[0,0,0],startedAt:Date.now()};queue=spread(list);current=queue.shift()||null;revealed=false;answerStartedAt=Date.now();snapshots=[];saveSession();setPage('study');return;}
    if(mode==='today'&&!forceReset&&session&&current&&session.mode!=='lesson'&&session.direction===dir&&session.kind===kind){setPage('study');return;}
    let list=[];
    const due=dueCards(cat,dir,kind);
    if(mode==='today'||mode==='review'){
      list=(kind==='expression'?spread(due):due).slice(0,SESSION_REVIEW_MAX);
      const n=mode==='today'?Math.min(newBudget(due.length,dir,kind),Math.max(0,SESSION_REVIEW_MAX-list.length)):0;
      const fresh=newCandidates(selectedCategory(),dir,kind).slice(0,n).map(w=>card(w,dir));
      list.push(...fresh);
    } else if(mode==='new'){
      list=newCandidates(cat==='all'?selectedCategory():cat,dir,kind).slice(0,NEW_BATCH_SIZE).map(w=>card(w,dir));
    } else if(mode==='weak'){
      list=weakCandidates(dir,kind).slice(0,35).map(w=>card(w,dir));
    } else if(mode==='category'){
      const c=getCycle(cat,dir,kind);let remain=getRemainingCycle(cat,dir,kind);
      if(!remain.length){c.round++;c.seen=[];remain=getRemainingCycle(cat,dir,kind);}
      list=shuffled(remain,cat+'|'+c.round+'|'+dir+'|'+kind).slice(0,CATEGORY_SESSION_MAX).map(w=>card(w,dir));
    }
    if(kind==='expression'&&!cat.startsWith('root:'))list=spread(list);
    const label=(mode==='today'?'今日の学習':mode==='review'?'期限が来た復習':mode==='new'?'新しい語彙':mode==='weak'?'苦手語彙':cat.startsWith('root:')?cat.slice(5)+' の関連表現':cat)+' · '+dirLabel(dir);
    session={mode,cat,direction:dir,kind,cycleKey:cycleKey(cat,dir,kind),label,initialTotal:list.length,completed:0,attempts:{},grades:[0,0,0],startedAt:Date.now()};
    queue=list;current=queue.shift()||null;revealed=false;answerStartedAt=Date.now();snapshots=[];saveSession();setPage('study');
  }
  function showAnswer(){if(!current||revealed)return;revealed=true;renderStudy();saveSession();}
  function estimateTime(){return Math.max(1,Math.min(180,Math.round((Date.now()-answerStartedAt)/1000)));}
  function markGrade(card,grade,isRetry){
    const w=BY_ID.get(card.id),rec=ensureRec(w),today=dayKey();
    const m=normalizeMode(rec[card.direction]);
    let extraRepeat=false;
    const oldDue=Number(m.dueAt)||0;
    if(grade===2){
      if(!isRetry&&m.failedDate!==today&&!m.passedDates.includes(today)&&oldDue<=Date.now()){
        m.passedDates.push(today);m.streak++;
        const stages=[1,3,7,14,30,60,120];
        const base=stages[Math.min(m.streak-1,stages.length-1)];
        m.intervalDays=Math.max(1,Math.round(base*Math.max(.8,Math.min(1.25,(m.ease||2.3)/2.3))));
      }else if(!m.intervalDays)m.intervalDays=1;
      const futureDue=Number(m.dueAt)||0;
      m.lastSuccessDate=today;
      m.dueAt=futureDue>Date.now()?futureDue:nextDay(Math.max(1,m.intervalDays));
      m.ease=Math.min(2.7,(m.ease||2.3)+.04);
    }else{
      m.streak=0;m.intervalDays=1;m.dueAt=nextDay(1);m.failedDate=today;
      if(grade===0){m.lapses++;m.ease=Math.max(1.65,(m.ease||2.3)-.21);}
      else m.ease=Math.max(1.75,(m.ease||2.3)-.1);
      if(!isRetry&&session.mode!=='category')extraRepeat=true;
    }
    m.lastGrade=grade;m.lastPracticeDate=today;
    rec[card.direction]=m;rec.lastTouchedDate=today;
    return extraRepeat;
  }
  function gradeCard(score){if(!current||!revealed||!session)return;
    const card=current;
    if(session.mode==='lesson'){
      snapshots.push({card:copy(card),queue:copy(queue),prevSession:copy(session),oldLessonRec:lessonRecord(session.lessonId+'::'+card.id)?copy(lessonRecord(session.lessonId+'::'+card.id)):null,eventLength:events.length});
      events.push({id:card.id,date:dayKey(),timestamp:Date.now(),grade:score,direction:'lesson',seconds:estimateTime(),mode:'lesson'});
      if(events.length>MAX_EVENT_LOG)events=events.slice(-MAX_EVENT_LOG);
      markLessonGrade(card,score);
      session.completed++;session.grades[score]++;session.attempts[card.id]=(session.attempts[card.id]||0)+1;
      if((score===0||score===1)&&!card.isRetry)queue.splice(Math.min(queue.length,4),0,{id:card.id,direction:'lesson',isRetry:true});
      current=queue.shift()||null;revealed=false;answerStartedAt=Date.now();persist();saveSession();renderStudy();return;
    }
    const w=BY_ID.get(card.id);
    snapshots.push({card:copy(card),oldRec:progress[w.id]?copy(progress[w.id]):null,oldCycles:session.mode==='category'?copy(getCycle(session.cat,session.direction,session.kind)):null,queue:copy(queue),prevSession:copy(session),eventLength:events.length});
    if(snapshots.length>15)snapshots.shift();
    const needRepeat=markGrade(card,score,!!card.isRetry);if(session.mode==='today'&&card.direction==='read'&&score===2&&!progress[w.id].recall&&!queue.some(c=>c.id===w.id&&c.direction==='recall'))queue.splice(Math.min(5,queue.length),0,{id:w.id,direction:'recall',isRetry:false});
    if(session.mode==='category'&&!card.isRetry){const c=getCycle(session.cat,session.direction,session.kind);if(!c.seen.includes(card.id))c.seen.push(card.id);}
    events.push({id:card.id,date:dayKey(),timestamp:Date.now(),grade:score,direction:card.direction,seconds:estimateTime(),mode:session.mode});
    if(events.length>MAX_EVENT_LOG)events=events.slice(-MAX_EVENT_LOG);
    session.completed++;session.grades[score]++;session.attempts[card.id]=(session.attempts[card.id]||0)+1;
    if(needRepeat&&!queue.some(c=>c.id===card.id)){
      const offset=Math.min(queue.length,score===0?5:8);
      queue.splice(offset,0,{id:card.id,direction:card.direction,isRetry:true});
    }
    current=queue.shift()||null;revealed=false;answerStartedAt=Date.now();persist();saveSession();renderStudy();
  }
  function undo(){if(!snapshots.length||!session)return;const s=snapshots.pop();
    if(session.mode==='lesson'){const key=session.lessonId+'::'+s.card.id;if(s.oldLessonRec)lessonProgress[key]=s.oldLessonRec;else delete lessonProgress[key];events=events.slice(0,s.eventLength);queue=s.queue;current=s.card;session=s.prevSession;revealed=true;answerStartedAt=Date.now();persist();saveSession();renderStudy();return;}
    const id=s.card.id;
    if(s.oldRec)progress[id]=s.oldRec;else delete progress[id];
    if(s.oldCycles)cycles[session.cycleKey]=s.oldCycles;
    events=events.slice(0,s.eventLength);queue=s.queue;current=s.card;session=s.prevSession;revealed=true;answerStartedAt=Date.now();persist();saveSession();renderStudy();
  }
  function renderHome(){const c=counts(),due=dueCards().length,lessonDue=lessonDueCount(),allDue=allDueCards().length;
    setStat('statMastered',c.mastered,` / ${WORDS.length}語`);setStat('statDue',allDue,'方向別カード');setStat('statLearning',c.learning+c.familiar,'語');
    setText('dueVocabCount',`${allDue}件`);setText('directionDue',`単語：葡→日 ${dueCards('all','read','word').length}／日→葡 ${dueCards('all','recall','word').length}　｜　表現：葡→日 ${dueCards('all','read','expression').length}／日→葡 ${dueCards('all','recall','expression').length}`);setText('dueLessonCount',`${lessonDue}問`);setText('overdueCount',`${overdueCount()}件`);
    setText('nextDue',allDue+lessonDue?'今すぐ復習できます':`次回の復習予定：${nextDueDate()}`);
    $('startReview').disabled=!due;
    $('startReview').textContent=due?`語彙の復習を始める（${due}語待ち） →`:'選択中の種類・方向の復習は完了';
    const week=lastWeek();const n=week.reduce((a,b)=>a+b.count,0),minutes=Math.floor(week.reduce((a,b)=>a+b.seconds,0)/60);
    setStat('statWeek',n,`問 / ${minutes}分`);setText('streakBadge',`${getStreak()}日継続`);setText('totalWords',`全${WORDS.length}語`);
    for(const key of ['mastered','familiar','learning','new'])setText('count'+key[0].toUpperCase()+key.slice(1),c[key]);
    for(const key of ['mastered','familiar','learning'])$('bar'+key[0].toUpperCase()+key.slice(1)).style.width=(WORDS.length?100*c[key]/WORDS.length:0)+'%';
    const budget=newBudget(due);
    setText('planSummary',`今日の学習は葡→日・日→葡を自動選択。復習 ${allDue}問、授業復習 ${lessonDue}問。学習上限なし。`);
    setText('startToday',session&&current&&session.direction===selectedDir()&&session.kind===selectedKind()?'学習を続ける →':'今日の学習を始める →');
    const lessonId=$('lessonSelect')?.value;
    const lesson=LESSONS.find(x=>x.id===lessonId)||LESSONS[0];
    setText('lessonTitle','授業復習');
    setText('lessonSubtitle',lesson?.subtitle||'授業内容を復習');
    setText('lessonCount',lesson?`${lesson.cards.length}問`:'');
    setText('lessonSummary',lesson?`${lesson.title}：復習期限 ${lessonDueCount(lesson.id)}問／全${lesson.cards.length}問。初回は全問を学び、その後は期限が来た問題を復習します。`:'授業復習はありません。');
    $('startLesson').textContent=lessonDueCount(lesson?.id)?`この授業の復習待ち ${lessonDueCount(lesson.id)}問を解く →`:'この授業の全問を学習する →';
    $('startLesson').disabled=!lesson;
    renderWeek(week);renderCategories();
  }
  function lastWeek(){const a=[];const cur=new Date();cur.setHours(12,0,0,0);for(let i=6;i>=0;i--){const d=new Date(cur);d.setDate(cur.getDate()-i);const key=dayKey(d.getTime()),es=events.filter(e=>e.date===key);a.push({key,short:`${d.getMonth()+1}/${d.getDate()}`,count:es.length,seconds:es.reduce((s,e)=>s+(Number(e.seconds)||0),0)});}return a;}
  function renderWeek(items){const box=$('weekGrid');box.replaceChildren();const today=dayKey();for(const item of items){const d=el('div','day-cell'+(today===item.key?' today':''));d.append(el('span','day-label',item.short),el('strong','day-count',item.count+'問'),el('span','day-time',Math.floor(item.seconds/60)+'分'));box.append(d);}}
  function renderCategories(){const wrap=$('categoryGrid');wrap.replaceChildren();const cat={};for(const w of WORDS.filter(w=>kindOf(w)===selectedKind()))cat[w.category]=(cat[w.category]||0)+1;
    for(const [name,n] of Object.entries(cat)){
      const button=el('button','category');button.type='button';const cycle=getCycle(name),done=cycle.seen.filter(id=>BY_ID.has(id)&&matches(BY_ID.get(id),name,selectedKind())).length;
      button.append(el('span','',`${CAT_ICON[name]||'•'}  ${name}`),el('small','',`${done}/${n}問`));
      button.title=`${dirLabel(selectedDir())} · ${cycle.round}周目`;button.addEventListener('click',()=>startSession('category',name));wrap.append(button);
    }
    const roots=new Map();for(const w of WORDS.filter(w=>kindOf(w)==='expression'))for(const root of w.relatedRoots||[]){roots.set(root,(roots.get(root)||0)+1);}
    const group=$('relatedGrid');group.replaceChildren();toggle('relatedPanel',selectedKind()!=='expression');
    for(const [r,n] of [...roots].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'pt-BR'))){const btn=el('button','category');btn.type='button';const cycle=getCycle('root:'+r,selectedDir(),'expression');btn.append(el('span','',r),el('small','',`${cycle.seen.length}/${n}問`));btn.onclick=()=>startSession('category','root:'+r,true,selectedDir(),'expression');group.append(btn);}
    const select=$('dictCategory');if(select.options.length===1)for(const catName of [...new Set(WORDS.map(w=>w.category))]){const option=el('option','',catName);option.value=catName;select.append(option);}
    const sc=$('newCategory');sc.replaceChildren();const all=el('option','','分野自動選択');all.value='all';sc.append(all);for(const name of Object.keys(cat)){const o=el('option','',name);o.value=name;sc.append(o);}sc.value=Object.keys(cat).includes(selectedCategory())?selectedCategory():'all';if(sc.value==='all')prefs.newCategory='all';
  }
  function appendLexicalNotes(container,w){
    container.replaceChildren();
    if(w.components?.length){const h=el('h4','','構成語の意味');container.append(h);const table=el('dl','component-list');for(const item of w.components){table.append(el('dt','',item.pt),el('dd','',item.ja));}container.append(table);container.append(el('p','core-note',w.core));}
    if(w.extraExamples?.length){const box=el('div','extra-examples');box.append(el('h4','','別の意味・用法の例文'));for(const e of w.extraExamples){box.append(el('p','example-pt',e.pt),el('p','example-ja',e.ja));}container.append(box);}
    if(w.comparison?.length){const det=el('details','lex-details');det.append(el('summary','','類義語・使い分け'));for(const note of w.comparison){const group=el('div','compare-group');for(const term of note.split(' ／ ')){group.append(el('p','',term));}det.append(group);}container.append(det);}
    const det=el('details','lex-details');det.append(el('summary','','語源・コアイメージ'));
    if(!w.components?.length)det.append(el('h4','','コアイメージ'),el('p','core-note',w.core||'意味と例文から用法を確認。'));
    det.append(el('h4','','語源・語形成'),el('p','',w.origin||'未確認'),el('small','muted',w.originStatus||'未確認'));
    if(w.originSource){const link=el('a','dict-source','参照辞書（オンライン）');link.href=w.originSource;link.target='_blank';link.rel='noopener noreferrer';const p=el('p');p.append(link);det.append(p);}
    det.append(el('p','muted',w.meaningReview||''));container.append(det);
  }
  function renderStudy(){if(page!=='study')return;
    if(!session){toggle('studyCard',true);toggle('actionDock',true);toggle('studyFinished',false);setText('finishTitle','まだ学習を開始していません');setText('finishSummary','ホームの「今日の学習を始める」を押してください。');toggle('finishMore',true);return;}
    const finished=!current;toggle('studyCard',finished);toggle('actionDock',finished);toggle('studyFinished',!finished);toggle('studyHint',finished);
    setText('studyMode',session.label);
    if(finished){
      const c=session.grades||[0,0,0];const total=session.completed||0;
      let msg=total?`${total}回学習 ・ 覚えた ${c[2]}回 / あやふや ${c[1]}回 / 知らない ${c[0]}回`:'現在の条件で出題できる語彙がありません。';
      let title='今回の学習は完了です';toggle('finishMore',session.mode==='lesson');
      if(session.mode==='lesson'){msg+='\n授業復習を完了しました。回答に応じて翌日以降の復習予定を設定しました。';}
      else if(session.mode==='today'){setText('finishMore','さらに学習する');toggle('finishMore',false);}else if(session.mode!=='category'){const left=dueCards('all',session.direction,session.kind).length;setText('finishMore',session.mode==='new'?'新規学習をさらに続ける':left?'残りの復習を続ける':'新しい語彙をさらに学ぶ');toggle('finishMore',!(session.mode!=='new'&&left)&&!newCandidates(selectedCategory(),session.direction,session.kind).length);}
      else if(session.mode==='category'){
        const cycle=getCycle(session.cat,session.direction,session.kind),left=getRemainingCycle(session.cat,session.direction,session.kind).length;
        if(left===0){title=`${session.cat}：${cycle.round}周目を完了！`;msg+=`\nこのカテゴリの全${cycle.seen.length}語を一巡しました。次の周回を手動で始められます。`;setText('finishMore','次の周回へ');}
        else{msg+=`\n残り ${left}語でこのカテゴリを一巡します。`;setText('finishMore','同じカテゴリを続ける');}
        toggle('finishMore',false);
      }
      setText('finishTitle',title);setText('finishSummary',msg);setText('studyCounter',`${total}回`);$('studyProgressFill').style.width='100%';return;
    }
    if(session.mode==='lesson'){
      const lesson=LESSONS.find(x=>x.id===session.lessonId);
      const item=lesson?.cards.find(x=>x.id===current.id);
      if(!item){current=queue.shift()||null;renderStudy();return;}
      setText('studyCategory','授業復習'+(current.isRetry?' · もう一度':''));
      setText('studyDirection',item.type==='fill'?'穴埋め':'翻訳');
      setText('studyInstruction',item.instruction||'答えてください');
      setText('studyPrompt',item.prompt);toggle('promptContext',true);
      setText('answerMain',item.answer);
      setText('answerMeta','');
      const add=$('answerAdditional');add.replaceChildren();
      if(item.note)add.append(el('span','',item.note));
      toggle('answerAdditional',!add.childElementCount);
      toggle('answerCollocations',true);toggle('answerConjugations',true);toggle('answerExample',true);toggle('lexicalNotes',true);
      setText('answerSource',`出典：${lesson?.source||lesson?.title||'授業資料'}`);
      toggle('studyAnswer',!revealed);toggle('revealBtn',revealed);toggle('ratingButtons',!revealed);
      $('sayWord').disabled=!revealed;
      $('sayWord').title=revealed?'答えのポルトガル語を読み上げ':'答えを見ると発音を聞けます';
      $('previousBtn').disabled=!snapshots.length;
      setText('dockTip',revealed?'自己評価して次へ':'頭の中で答える');
      const done=session.completed,remain=queue.length+1;
      setText('studyCounter',`${done+1} / ${done+remain}`);
      $('studyProgressFill').style.width=(100*done/Math.max(1,done+remain))+'%';
      return;
    }
    const w=BY_ID.get(current.id);if(!w){current=queue.shift()||null;renderStudy();return;}
    const recall=current.direction==='recall';
    setText('studyCategory',w.category+(current.isRetry?' · もう一度':''));
    setText('studyDirection',recall?'日 → 葡':'葡 → 日');
    setText('studyInstruction',recall?'ポルトガル語を思い出してください':'日本語の意味を思い出してください');
    const ambiguous=recall&&WORDS.some(other=>other.id!==w.id&&(other.promptMeanings||other.meanings).some(m=>(w.promptMeanings||w.meanings).includes(m)));
    setText('promptContext',ambiguous?`文脈：${w.exampleJa}（${w.category}）`:'');toggle('promptContext',!ambiguous);
    setText('studyPrompt',recall?(w.promptMeanings||w.meanings).join('、'):w.pt);
    setText('answerMain',recall?w.pt:w.meanings.join('、'));
    setText('answerMeta',genderText(w));
    const add=$('answerAdditional');add.replaceChildren();
    if(recall){const additional=w.meanings.filter(x=>!(w.promptMeanings||w.meanings).includes(x));if(additional.length)add.append(el('p','','その他の主な意味：'+additional.join('、')));}
    if(w.pos==='noun'&&w.pluralOnly)add.append(el('span','',`通常は複数形で使う名詞です。`));
    toggle('answerAdditional',!add.childElementCount);
    const coll=$('collocationList');coll.replaceChildren();for(const text of (w.collocations||[]).filter(x=>!x.startsWith('現在形：')).slice(0,5))coll.append(el('span','chip',text));
    toggle('answerCollocations',!coll.childElementCount);
    toggle('answerConjugations',!renderConjugation($('conjugationBody'),w));
    const conjDetails=$('answerConjugations').querySelector('details');if(conjDetails)conjDetails.open=false;
    setText('examplePt',w.examplePt||'');setText('exampleJa',w.exampleJa||'');toggle('answerExample',!w.examplePt);appendLexicalNotes($('lexicalNotes'),w);toggle('lexicalNotes',false);
    setText('answerSource',(sourceOf(w)?'教材分類・出典：'+sourceOf(w)+'。':'')+(w.exampleSource||''));
    toggle('studyAnswer',!revealed);toggle('revealBtn',revealed);toggle('ratingButtons',!revealed);
    $('sayWord').disabled=!revealed&&recall;
    $('sayWord').title=(!revealed&&recall)?'答えを表示すると再生できます':'ポルトガル語の発音';
    $('previousBtn').disabled=!snapshots.length;
    setText('dockTip',revealed?'自己評価して次へ':'頭の中で答える');
    const done=session.completed||0,remain=queue.length+1;
    setText('studyCounter',`${done+1} / ${done+remain}`);
    $('studyProgressFill').style.width=(100*done/Math.max(1,done+remain))+'%';
  }
  function continueCategory(){if(!session)return;const {mode,cat,direction,kind}=session;if(mode==='today'){startSession('today');return;}if(mode!=='category'){startSession(mode==='new'?'new':dueCards('all',direction,kind).length?'review':'new','all',true,direction,kind);return;}startSession('category',cat,true,direction,kind);}
  function say(pt){if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){alert('このブラウザでは読み上げを利用できません。');return;}
    try{window.speechSynthesis.cancel();const msg=new SpeechSynthesisUtterance(pt);msg.lang='pt-BR';const voices=speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().replace('_','-')==='pt-br');msg.voice=voices.find(v=>/natural|premium|enhanced|google/i.test(v.name))||voices[0]||null;msg.rate=.88;window.speechSynthesis.speak(msg);}catch(e){alert('読み上げを開始できませんでした。');}
  }
  function renderDictionary(){if(page!=='dictionary')return;
    const query=$('dictSearch').value.trim().toLocaleLowerCase('pt-BR');const cat=$('dictCategory').value,stage=$('dictStage').value,kind=$('dictKind').value;
    const results=WORDS.filter(w=>(kind==='all'||kindOf(w)===kind)&&(cat==='all'||w.category===cat)&&(stage==='all'||statusOf(w)===stage)&&(!query||[w.pt,...w.meanings,...(w.collocations||[])].join(' ').toLocaleLowerCase('pt-BR').includes(query)));
    results.sort((a,b)=>a.pt.localeCompare(b.pt,'pt-BR'));
    setText('dictCount',`${results.length}語（全${WORDS.length}語）`);const wrap=$('dictResults');wrap.replaceChildren();
    for(const w of results.slice(0,dictShown)){
      const button=el('button','word-row');button.type='button';const left=el('div');left.append(el('strong','',w.pt),el('p','',w.meanings.join('、')+' · '+genderText(w)));
      button.append(left,el('span','word-state '+statusOf(w),STATUS[statusOf(w)]));button.addEventListener('click',()=>openDetail(w.id));wrap.append(button);
    }
    toggle('dictMore',results.length<=dictShown);if(!results.length)wrap.append(el('p','muted','該当する語彙はありません。'));
  }
  function openDetail(id){const w=BY_ID.get(id);if(!w)return;detailId=id;const dlg=$('detailDialog'),body=$('detailBody');body.replaceChildren();
    body.append(el('h2','',w.pt),el('p','detail-meanings',w.meanings.join('、')),el('p','detail-meta',`${genderText(w)} ・ ${w.category} ・ ${STATUS[statusOf(w)]}`));
    if(w.collocations?.length){body.append(el('h3','detail-title','よく使う形・関連表現'));const chips=el('div','chips');for(const x of w.collocations.slice(0,10))chips.append(el('span','chip',x));body.append(chips);}
    if(w.pos==='verb'){const wrap=el('div');if(renderConjugation(wrap,w)){body.append(el('h3','detail-title','活用（eu / você / nós / eles）'));body.append(wrap);}}
    if(w.examplePt){body.append(el('h3','detail-title','例文'),el('p','example-pt',w.examplePt),el('p','example-ja',w.exampleJa||''));}
    const notes=el('div','lexical-notes');appendLexicalNotes(notes,w);body.append(notes);
    body.append(el('p','answer-source',sourceOf(w)?'教材分類・出典：'+sourceOf(w):''));
    const snd=el('button','primary-btn','🔊 発音を聞く');snd.addEventListener('click',()=>say(w.pt));body.append(snd);
    if(!dlg.open)dlg.showModal();
  }
  function exportProgress(){const data={app:'meu-vocabulario',schema:2,exportedAt:new Date().toISOString(),progress,events,cycles,lessonProgress};
    const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`meu-vocabulario-backup-${dayKey()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async function importProgress(file){if(!file)return;
    try{if(file.size>12*1024*1024)throw Error('ファイルが大きすぎます。');const content=JSON.parse(await file.text());
      if(content.app!=='meu-vocabulario'||content.schema!==2||!content.progress||!Array.isArray(content.events)||!content.cycles)throw Error('このアプリのバックアップではありません。');
      if(!confirm('現在の学習履歴をバックアップファイルの内容で置き換えます。よろしいですか？'))return;
      const valid={};for(const [id,r] of Object.entries(content.progress))if(BY_ID.has(id)&&r&&typeof r==='object')valid[id]=r;
      progress=valid;events=content.events.slice(-MAX_EVENT_LOG);cycles=content.cycles;lessonProgress=content.lessonProgress&&typeof content.lessonProgress==='object'&&!Array.isArray(content.lessonProgress)?content.lessonProgress:{};migrateLessonEvents();session=null;current=null;queue=[];snapshots=[];persist();saveSession();renderHome();setText('importStatus','学習履歴を復元しました。');
    }catch(e){setText('importStatus','読み込みできませんでした：'+e.message);}finally{$('importFile').value='';}
  }
  function init(){
    if(!WORDS.length){setText('planSummary','語彙データを読み込めません。vocabulary.js の配置を確認してください。');$('startToday').disabled=true;return;}
    const ids=WORDS.map(w=>w.id);if(new Set(ids).size!==ids.length)console.error('語彙ID重複');
    document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{
      if(b.dataset.page==='study'&&!session)startSession('today');else setPage(b.dataset.page);
    }));
    $('studyDirectionSelect').value=selectedDir();$('studyKindSelect').value=selectedKind();
    $('studyDirectionSelect').addEventListener('change',()=>{prefs.direction=normDir($('studyDirectionSelect').value);saveJSON(PREF_KEY,prefs);renderHome();});
    $('studyKindSelect').addEventListener('change',()=>{prefs.kind=normKind($('studyKindSelect').value);prefs.newCategory='all';saveJSON(PREF_KEY,prefs);renderHome();});
    $('newCategory').addEventListener('change',()=>{prefs.newCategory=$('newCategory').value;saveJSON(PREF_KEY,prefs);});
    $('sayExample').onclick=()=>{if(revealed&&current&&BY_ID.has(current.id))say(BY_ID.get(current.id).examplePt);};
    $('startToday').addEventListener('click',()=>startSession('today','all',false));
    $('grammarToday').onclick=()=>{const groups=LESSONS.filter(l=>l.id.startsWith('grammar-'));const due=groups.find(l=>lessonDueCount(l.id)>0);const next=due||groups.find(l=>l.cards.some(c=>!lessonRecord(l.id+'::'+c.id)))||groups[0];if(next){startLessonSession(next.id,!!due);queue=queue.slice(0,19);session.initialTotal=queue.length+1;saveSession();renderStudy();}};
    $('startNew').addEventListener('click',()=>startSession('new'));
    $('startReview').addEventListener('click',()=>startSession('review'));
    $('startWeak').addEventListener('click',()=>startSession('weak'));
    const lessonSelect=$('lessonSelect');
    if(lessonSelect){
      lessonSelect.replaceChildren();
      for(const lesson of LESSONS){const option=el('option','',`${lesson.title}（${lesson.cards.length}問）`);option.value=lesson.id;lessonSelect.append(option);}
      lessonSelect.addEventListener('change',renderHome);
    }
    $('startLesson').addEventListener('click',()=>{const id=$('lessonSelect')?.value||LESSONS[0]?.id;startLessonSession(id,lessonDueCount(id)>0);});
    $('startLessonAll').addEventListener('click',()=>startLessonSession($('lessonSelect')?.value||LESSONS[0]?.id,false));
    $('studyBack').addEventListener('click',()=>setPage('home'));
    $('finishHome').addEventListener('click',()=>setPage('home'));
    $('finishMore').addEventListener('click',continueCategory);
    $('revealBtn').addEventListener('click',showAnswer);
    $('previousBtn').addEventListener('click',undo);
    $('sayWord').addEventListener('click',()=>{if(!current)return;if(session?.mode==='lesson'){if(!revealed)return;const item=LESSONS.find(l=>l.id===session.lessonId)?.cards.find(c=>c.id===current.id);if(item)say(item.answer);return;}const w=BY_ID.get(current.id);if(w&&(!(!revealed&&current.direction==='recall')))say(w.pt);});
    document.querySelectorAll('[data-grade]').forEach(b=>b.addEventListener('click',()=>gradeCard(Number(b.dataset.grade))));
    for(const key of ['dictSearch','dictCategory','dictStage','dictKind'])$(key).addEventListener(key==='dictSearch'?'input':'change',()=>{dictShown=60;renderDictionary();});
    $('dictMore').addEventListener('click',()=>{dictShown+=60;renderDictionary();});
    $('detailClose').addEventListener('click',()=>$('detailDialog').close());
    $('detailDialog').addEventListener('click',e=>{if(e.target===$('detailDialog'))$('detailDialog').close();});
    $('exportData').addEventListener('click',exportProgress);
    $('importTrigger').addEventListener('click',()=>$('importFile').click());
    $('importFile').addEventListener('change',e=>importProgress(e.target.files[0]));
    renderHome();
  }
  init();
})();
