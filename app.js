/* ============================================================
   SpeakLoop — Closed-Loop Situational Dialogue Practice
   Implements the B4 plan: localStorage data model, Web Speech
   API scoring, 3-attempt rule, 70 pass mark, adaptive level.
   ============================================================ */

/* ===== 1. Lesson content bundle (static assets) ===== */
const LESSON_CONTENT = [
  { sceneId:'classroom', title:'Classroom', level:1,
    desc:'Asking a classmate for help with the science worksheet and the group project deadline.',
    lines:[
      { text:'Could you pass me the science worksheet, please?', stress:['science','worksheet'], linking:['pass me'] },
      { text:'I missed the homework instructions this morning.', stress:['missed','homework','instructions'], linking:['missed the'] },
      { text:'When is our group project due?', stress:['group','project','due'], linking:['is our'] },
      { text:'I thought it was next Friday, not this Friday.', stress:['thought','next','Friday'], linking:['thought it'] },
      { text:'Could you explain the math problem one more time?', stress:['explain','math','problem'], linking:['problem one'] },
      { text:'Thanks so much, I really appreciate your help.', stress:['thanks','really','appreciate'], linking:['appreciate your'] },
      { text:'Do you want to review the notes together after class?', stress:['review','notes','together'], linking:['notes together'] },
      { text:'Sure, let’s meet at the library during lunch.', stress:['meet','library','lunch'], linking:['meet at'] }
    ]},
  { sceneId:'canteen', title:'Canteen', level:2,
    desc:'Ordering lunch, talking about today’s menu, and making plans with friends.',
    lines:[
      { text:'What are they serving for lunch today?', stress:['serving','lunch','today'], linking:['what are'] },
      { text:'I’ll have the chicken sandwich and a bottle of water.', stress:['chicken','sandwich','bottle','water'], linking:['sandwich and'] },
      { text:'Is the pasta better than the rice bowl?', stress:['pasta','better','rice','bowl'], linking:['is the'] },
      { text:'Could I get that without cheese, please?', stress:['without','cheese','please'], linking:['could I'] },
      { text:'How much is it altogether?', stress:['how','much','altogether'], linking:['is it'] },
      { text:'Let’s sit at the table near the window.', stress:['table','near','window'], linking:['sit at'] },
      { text:'Are you going to the volleyball game after school?', stress:['volleyball','game','after','school'], linking:['going to'] },
      { text:'Yes, our team is playing against Grade Eight.', stress:['team','playing','against'], linking:['team is'] }
    ]},
  { sceneId:'library', title:'Library', level:3,
    desc:'Finding books for a research project and asking the librarian for help.',
    lines:[
      { text:'Excuse me, where can I find books about space exploration?', stress:['excuse','find','books','space','exploration'], linking:['can I'] },
      { text:'I’m doing a research project on the solar system.', stress:['research','project','solar','system'], linking:['doing a'] },
      { text:'How many books can I borrow at one time?', stress:['how','many','borrow'], linking:['borrow at'] },
      { text:'You can check them out for two weeks.', stress:['check','out','two','weeks'], linking:['check them'] },
      { text:'Is there a computer I can use for my presentation?', stress:['computer','use','presentation'], linking:['there a'] },
      { text:'The astronomy section is on the second shelf.', stress:['astronomy','section','second','shelf'], linking:['is on'] },
      { text:'Could you recommend something about black holes?', stress:['recommend','something','black','holes'], linking:['could you'] },
      { text:'That sounds perfect, thank you for your help.', stress:['sounds','perfect','thank'], linking:['for your'] }
    ]}
];

/* ===== 2. Data layer (browser localStorage) ===== */
const store = {
  get(k, d){ try{ const v = localStorage.getItem('sl_'+k); return v ? JSON.parse(v) : d }catch(e){ return d } },
  set(k, v){ localStorage.setItem('sl_'+k, JSON.stringify(v)) }
};
function todayStr(){ return new Date().toISOString().slice(0,10) }
function weekOf(dateStr){
  const d = new Date(dateStr), day = (d.getDay()+6)%7;
  d.setDate(d.getDate()-day);
  return d.toISOString().slice(0,10);
}
function loadProfile(){
  let p = store.get('userProfile', null);
  if(!p){
    p = { userId:'u'+Math.random().toString(36).slice(2,9), displayName:'Leo', level:1,
          xp:0, streakDays:0, weeklySessions:0, lastActiveDate:null,
          consecutivePassed:0, consecutivePoor:0, createdAt:Date.now() };
    store.set('userProfile', p);
  }
  // weekly reset
  if(p.lastActiveDate && weekOf(p.lastActiveDate) !== weekOf(todayStr())) p.weeklySessions = 0;
  // streak
  if(p.lastActiveDate !== todayStr()){
    const y = new Date(); y.setDate(y.getDate()-1);
    p.streakDays = (p.lastActiveDate === y.toISOString().slice(0,10)) ? p.streakDays + 1 : 1;
    p.lastActiveDate = todayStr();
  }
  store.set('userProfile', p);
  return p;
}
function loadSceneProgress(){
  const sp = store.get('sceneProgress', {});
  LESSON_CONTENT.forEach((s,i)=>{
    if(!sp[s.sceneId]) sp[s.sceneId] = { sceneId:s.sceneId, status: i===0?'unlocked':'locked', unlockedLines:0, bestScore:0, attempts:0 };
  });
  store.set('sceneProgress', sp);
  return sp;
}
function loadLineState(sceneId){
  const all = store.get('lineState', {});
  return all[sceneId] || {};
}
function saveLineState(sceneId, idx, entry){
  const all = store.get('lineState', {});
  if(!all[sceneId]) all[sceneId] = {};
  all[sceneId][idx] = entry;
  store.set('lineState', all);
}

let profile = loadProfile();
let sceneProgress = loadSceneProgress();

/* ===== 3. Helpers ===== */
const $ = id => document.getElementById(id);
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.add('show'); clearTimeout(t._h); t._h=setTimeout(()=>t.classList.remove('show'),2600); }
function normWords(s){ return s.toLowerCase().replace(/[’]/g,"'").replace(/[^a-z'\s]/g,' ').split(/\s+/).filter(Boolean); }
function lev(a,b){
  const m=a.length,n=b.length,dp=Array.from({length:m+1},(_,i)=>[i,...Array(n).fill(0)]);
  for(let j=1;j<=n;j++)dp[0][j]=j;
  for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)
    dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
  return dp[m][n];
}
function wordSim(a,b){ if(a===b)return 1; const m=Math.max(a.length,b.length); return Math.max(0,1-lev(a,b)/m); }

/* ===== 4. Text-to-speech (plays dialogue audio) ===== */
let speechRate = 1;
function speak(text){
  try{
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang='en-US'; u.rate=speechRate;
    const v = speechSynthesis.getVoices().find(v=>v.lang.startsWith('en'));
    if(v) u.voice=v;
    speechSynthesis.speak(u);
  }catch(e){ toast('Audio playback is not available in this browser.'); }
}
$('speed-group').addEventListener('click',e=>{
  const b=e.target.closest('button'); if(!b)return;
  speechRate=parseFloat(b.dataset.rate);
  document.querySelectorAll('#speed-group button').forEach(x=>x.classList.toggle('on',x===b));
});

/* ===== 5. Speech recognition ===== */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const srSupported = !!SR;
let recog=null, recStart=0, recActive=false;

/* ===== 6. App state ===== */
const state = {
  scene:null, lineIdx:0, attempts:0, scores:null,
  results:[], passedCount:0, xpEarned:0, weakWords:[]
};

/* ===== 7. View router ===== */
function go(view){
  document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
  $('view-'+view).classList.add('active');
  window.scrollTo(0,0);
  if(view==='library') renderLibrary();
  if(view==='wordbank') renderWordBank();
}

/* ===== 8. Top bar ===== */
function renderTopbar(){
  $('tb-name').textContent = profile.displayName;
  $('tb-streak-n').textContent = profile.streakDays;
  $('tb-xp-n').textContent = profile.xp;
  $('tb-week-n').textContent = profile.weeklySessions;
  const wb = $('tb-wb-n'); if(wb) wb.textContent = Object.keys(getBank()).length;
}

/* ===== 9. Scene Library screen ===== */
const SCENE_ICONS = {
  classroom:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V6a2 2 0 0 1 2-2h13v13H6a2 2 0 0 0-2 2zm0 0a2 2 0 0 0 2 2h13"/></svg>',
  canteen:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 3v7a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V3M6 3v18M18 3c-2 0-3 2-3 5v4h3v9"/></svg>',
  library:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7z"/></svg>'
};
function renderLibrary(){
  renderTopbar();
  const grid = $('scene-grid'); grid.innerHTML='';
  LESSON_CONTENT.forEach(s=>{
    const p = sceneProgress[s.sceneId];
    const locked = p.status==='locked';
    const card = document.createElement('div');
    card.className='scene-card'+(locked?' locked':'');
    card.innerHTML = `
      <div class="scene-icon">${SCENE_ICONS[s.sceneId]||''}</div>
      <h3>${s.title}</h3>
      <div class="scene-meta">
        <span class="badge level">Level ${s.level}</span>
        <span class="badge">${s.lines.length} lines</span>
        ${p.status==='completed'?'<span class="badge done">Completed</span>':locked?'<span class="badge lock">Locked</span>':'<span class="badge">Unlocked</span>'}
      </div>
      <div class="scene-score">Best score: <b>${p.bestScore||'—'}</b></div>
      ${locked?'<div class="lock-note">Complete the previous scene to unlock.</div>':''}
      <button class="card-cta" ${locked?'disabled':''}>${p.status==='completed'?'Practise again':(p.unlockedLines>0?'Continue':'Start')}</button>`;
    if(!locked) card.querySelector('.card-cta').onclick = ()=>openIntro(s);
    grid.appendChild(card);
  });
  renderReviewBanner();
}

/* --- Daily review banner: yesterday's words wait for you --- */
function renderReviewBanner(){
  const el = $('review-banner'); if(!el) return;
  const bank = Object.values(getBank());
  const reps = store.get('reports', []);
  const last = reps[0];
  const reviewWords = bank.filter(w=>!w.mastered);
  if(!bank.length && !last){ el.style.display='none'; return; }
  el.style.display='flex';
  el.innerHTML = `
    <div class="rb-left">
      <div class="rb-title">Daily review</div>
      <div class="rb-sub">${last ? 'Last session: <b>'+last.scene+'</b> · speaking '+last.speaking+'/100 · quiz '+last.quiz
        : 'Start a scene to build your first report.'}</div>
      ${reviewWords.length ? '<div class="rb-words">'+reviewWords.slice(0,5).map(w=>'<span class="tag">'+w.word+'</span>').join('')+(reviewWords.length>5?'<span class="tag">+'+(reviewWords.length-5)+' more</span>':'')+'</div>' : ''}
    </div>
    <div class="rb-right">
      <div class="rb-count"><b>${reviewWords.length}</b><span>words to review</span></div>
      <button class="btn btn-primary" id="rb-open">Review now</button>
    </div>`;
  $('rb-open').onclick = ()=>go('wordbank');
}

/* ===== 10. Scene Intro screen ===== */
function openIntro(scene){
  state.scene = scene;
  $('intro-title').textContent = scene.title + ' Scene';
  $('intro-desc').textContent = scene.desc;
  const p = sceneProgress[scene.sceneId];
  $('intro-meta').innerHTML = `<span class="badge level">Level ${scene.level}</span>
    <span class="badge">${scene.lines.length} sentences</span>
    <span class="badge">≈ 10 min session</span>
    ${p.bestScore?`<span class="badge done">Best ${p.bestScore}</span>`:''}`;
  $('intro-start').onclick = ()=>startPractice();
  go('intro');
}

/* ===== 11. Practice screen ===== */
function startPractice(){
  state.lineIdx = 0; state.results=[]; state.passedCount=0; state.xpEarned=0; state.weakWords=[];
  $('pr-title').textContent = state.scene.title + ' Scene';
  $('pr-level').textContent = 'Level '+state.scene.level;
  $('rec-normal').style.display = srSupported ? 'flex' : 'none';
  $('rec-typed').style.display = srSupported ? 'none' : 'flex';
  loadLine();
  go('practice');
}
function loadLine(){
  const s = state.scene, line = s.lines[state.lineIdx];
  state.attempts = 0; state.scores = null;
  $('pr-line-pos').textContent = `Line ${state.lineIdx+1} / ${s.lines.length}`;
  $('pr-progress').style.width = ((state.lineIdx)/s.lines.length*100)+'%';
  // sentence words
  $('pr-sentence').innerHTML = line.text.split(/\s+/).map(w=>`<span class="w" data-w="${w.replace(/["<>&]/g,'')}">${w}</span>`).join(' ');
  // pre-marked points
  $('pr-marks').innerHTML =
    `<span>Stress: ${line.stress.join(', ')}</span><span>Linking: ${line.linking.join(', ')}</span>`;
  renderSpotlight(line);
  // reset feedback
  ['sc-words','sc-flu','sc-acc'].forEach(id=>{ $(id).style.width='0%'; });
  ['sc-words-n','sc-flu-n','sc-acc-n'].forEach(id=>{ $(id).textContent='—'; });
  $('pr-tags').innerHTML=''; $('pr-verdict').style.display='none';
  $('pr-transcript').innerHTML='Recognised speech will appear here…';
  $('typed-text').value='';
  updateAttemptUI();
  $('btn-next').disabled = true;
  $('btn-skip').disabled = true;
  $('btn-record').disabled = false;
  // auto play the sentence once
  speak(line.text);
}
function updateAttemptUI(){
  document.querySelectorAll('#att-dots i').forEach((d,i)=>d.classList.toggle('used', i<state.attempts));
  $('att-text').textContent = `${state.attempts} / 3 used`;
}

/* --- recording --- */
$('btn-record').onclick = ()=>{
  if(recActive){ stopRecording(); return; }
  startRecording();
};
function startRecording(){
  try{
    recog = new SR();
    recog.lang='en-US'; recog.interimResults=true; recog.maxAlternatives=1;
    let finalText='';
    recStart = Date.now(); recActive = true;
    $('btn-record').classList.add('recording');
    $('btn-record-label').textContent='Listening… tap to stop';
    recog.onresult = e=>{
      let interim='';
      for(let i=e.resultIndex;i<e.results.length;i++){
        if(e.results[i].isFinal) finalText += e.results[i][0].transcript+' ';
        else interim += e.results[i][0].transcript;
      }
      $('pr-transcript').innerHTML='<b>You said:</b> '+(finalText+interim).trim();
    };
    recog.onerror = e=>{
      stopRecordingUI();
      if(e.error==='not-allowed'||e.error==='service-not-allowed'){
        toast('Microphone blocked — switching to typing mode.');
        $('rec-normal').style.display='none'; $('rec-typed').style.display='flex';
      } else if(e.error!=='aborted'){ toast('Recognition error: '+e.error); }
    };
    recog.onend = ()=>{
      if(!recActive) return;
      const dur=(Date.now()-recStart)/1000;
      stopRecordingUI();
      if(finalText.trim()) scoreAttempt(finalText.trim(), dur);
      else { toast('Nothing recognised — please try again.'); }
    };
    recog.start();
  }catch(e){ toast('Speech recognition failed to start.'); stopRecordingUI(); }
}
function stopRecording(){ recActive=false; try{ recog && recog.stop(); }catch(e){} }
function stopRecordingUI(){
  recActive=false;
  $('btn-record').classList.remove('recording');
  $('btn-record-label').textContent='Record your version';
}
$('btn-typed-score').onclick = ()=>{
  const t=$('typed-text').value.trim();
  if(!t){ toast('Type your answer first.'); return; }
  const words=normWords(t).length;
  scoreAttempt(t, words/2.5); // estimated duration for typing mode
};

/* --- scoring (words / fluency / accuracy) --- */
function scoreAttempt(transcript, durationSec){
  state.attempts++;
  updateAttemptUI();
  const line = state.scene.lines[state.lineIdx];
  const target = normWords(line.text);
  const said = normWords(transcript);

  // per-word alignment: match each target word to best nearby said word
  const used = new Array(said.length).fill(false);
  const wordScores = target.map((tw,ti)=>{
    let best=0, bj=-1;
    for(let j=0;j<said.length;j++){
      if(used[j]||Math.abs(j-ti)>3) continue;
      const sim=wordSim(tw,said[j]);
      if(sim>best){best=sim;bj=j;}
    }
    if(bj>=0) used[bj]=true;
    return { word:line.text.split(/\s+/)[ti]||tw, key:tw, score:best };
  });

  const wordsScore = Math.round(wordScores.reduce((a,w)=>a+w.score,0)/target.length*100);
  const matched = wordScores.filter(w=>w.score>=0.8).length;
  const accuracy = Math.round(matched/target.length*100);
  // fluency: expected ~2.5 words/sec at 1x rate, scaled by playback rate
  const expected = target.length/(2.5*speechRate);
  const ratio = Math.min(durationSec,expected)/Math.max(durationSec,expected);
  const fluency = Math.round(Math.max(30, ratio*100 - (100-accuracy)*0.3));

  state.scores = { words:wordsScore, fluency, accuracy, wordScores };
  renderScores();
}
function renderScores(){
  const sc = state.scores;
  const set=(bar,numId,val)=>{
    const el=$(bar); el.style.width=val+'%';
    el.className='fill '+(val>=70?'g':val>=50?'a':'r');
    $(numId).textContent=val+' / 70 to pass';
  };
  set('sc-words','sc-words-n',sc.words);
  set('sc-flu','sc-flu-n',sc.fluency);
  set('sc-acc','sc-acc-n',sc.accuracy);

  // colour words in the sentence box
  const spans = document.querySelectorAll('#pr-sentence .w');
  sc.wordScores.forEach((ws,i)=>{
    if(spans[i]) spans[i].className = 'w '+(ws.score>=0.8?'good':ws.score>=0.5?'mid':'weak');
  });

  // feedback tags (pre-marked points flagged when weak)
  const line = state.scene.lines[state.lineIdx];
  const weak = sc.wordScores.filter(w=>w.score<0.6);
  const tags=[];
  weak.forEach(w=>{
    if(line.linking.some(l=>l.toLowerCase().includes(w.key))) tags.push('weak linking: '+w.word);
    else if(line.stress.some(s=>w.key.includes(s.toLowerCase()))) tags.push('misplaced stress: '+w.word);
    else tags.push('weak form: '+w.word);
  });
  $('pr-tags').innerHTML = tags.length
    ? tags.map(t=>`<span class="tag">${t}</span>`).join('')
    : '<span class="tag ok">All words clearly spoken</span>';

  const passed = sc.words>=70 && sc.fluency>=70 && sc.accuracy>=70;
  const v=$('pr-verdict'); v.style.display='block';
  if(passed){
    v.className='verdict pass';
    v.textContent='Line passed! Every area reached 70. Move to the next sentence.';
    $('btn-next').disabled=false; $('btn-skip').disabled=false; $('btn-record').disabled=true;
    state.passedCount++; state.xpEarned += 40;
    weak.forEach(w=>{ if(!state.weakWords.some(x=>x.word===w.word)) state.weakWords.push(w); });
    saveLineState(state.scene.sceneId, state.lineIdx, {
      sceneId:state.scene.sceneId, lineIndex:state.lineIdx,
      wordScores:sc.wordScores.map(w=>Math.round(w.score*100)),
      fluencyScore:sc.fluency, accuracyScore:sc.accuracy, checklistDone:true, timeSeconds:0
    });
    state.results[state.lineIdx]={passed:true, scores:sc};
  }else{
    v.className='verdict fail';
    const failing=[];
    if(sc.words<70)failing.push('Words'); if(sc.fluency<70)failing.push('Fluency'); if(sc.accuracy<70)failing.push('Accuracy');
    if(state.attempts>=3){
      v.textContent = failing.join(' & ')+' below 70 after 3 attempts. You can skip this line and review it later.';
      $('btn-skip').disabled=false; $('btn-record').disabled=true;
      state.results[state.lineIdx]={passed:false, scores:sc};
      weak.forEach(w=>{ if(!state.weakWords.some(x=>x.word===w.word)) state.weakWords.push(w); });
    }else{
      v.textContent = failing.join(' & ')+' below 70. Listen again and try once more ('+(3-state.attempts)+' attempts left).';
      state.results[state.lineIdx]={passed:false, scores:sc};
    }
  }
}
$('btn-skip').onclick = ()=>{
  if(!state.results[state.lineIdx]) state.results[state.lineIdx]={passed:false, scores:null};
  nextLine();
};
$('btn-next').onclick = ()=>nextLine();
function nextLine(){
  if(state.lineIdx < state.scene.lines.length-1){
    state.lineIdx++; loadLine();
  }else{
    finishScene();
  }
}
$('btn-play-line').onclick = ()=>speak(state.scene.lines[state.lineIdx].text);
$('btn-play-dialogue').onclick = ()=>speak(state.scene.lines.map(l=>l.text).join(' '));

/* ===== 12. Result Summary screen ===== */
function finishScene(){
  const s=state.scene, total=s.lines.length;
  const done=state.results.filter(Boolean);
  const scores=done.filter(r=>r.scores).map(r=>Math.round((r.scores.words+r.scores.fluency+r.scores.accuracy)/3));
  const overall=scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length):0;
  state.overall = overall;
  state.weakWords.forEach(w=>addToBank(w.word,'practice'));

  // --- update sceneProgress ---
  const p=sceneProgress[s.sceneId];
  p.attempts++;
  if(overall>p.bestScore) p.bestScore=overall;
  p.unlockedLines=total;
  const scenePassed = overall>=70;
  if(scenePassed) p.status='completed';
  // unlock next scene
  const idx=LESSON_CONTENT.findIndex(x=>x.sceneId===s.sceneId);
  if(scenePassed && idx<LESSON_CONTENT.length-1){
    const nxt=sceneProgress[LESSON_CONTENT[idx+1].sceneId];
    if(nxt.status==='locked') nxt.status='unlocked';
  }
  store.set('sceneProgress', sceneProgress);

  // --- update userProfile: xp, weekly sessions, adaptive counters ---
  profile.xp += state.xpEarned + (scenePassed?60:10);
  profile.weeklySessions++;
  let levelNote='same';
  if(scenePassed){
    profile.consecutivePassed++; profile.consecutivePoor=0;
    if(profile.consecutivePassed>=3 && profile.level<3){ profile.level++; profile.consecutivePassed=0; levelNote='up'; }
  }else{
    profile.consecutivePoor++; profile.consecutivePassed=0;
    if(profile.consecutivePoor>=2 && profile.level>1){ profile.level--; profile.consecutivePoor=0; levelNote='down'; }
  }
  store.set('userProfile', profile);

  // --- render result ---
  $('rs-title').textContent = scenePassed ? 'Dialogue Complete!' : 'Good Effort — Keep Practising!';
  $('rs-score').textContent = overall;
  const stars = overall>=90?3:overall>=70?2:overall>=50?1:0;
  $('rs-stars').innerHTML = [0,1,2].map(i=>
    `<svg viewBox="0 0 24 24" class="${i<stars?'on':''}" fill="currentColor"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2 5.9 20.6l1.4-6.8L2.2 9.1l6.9-.8z"/></svg>`).join('');
  const ln=$('rs-level');
  if(levelNote==='up'){ ln.className='level-note up'; ln.textContent='Level up! Now at Level '+profile.level; }
  else if(levelNote==='down'){ ln.className='level-note down'; ln.textContent='Level adjusted to '+profile.level+' — review and try again'; }
  else { ln.className='level-note same'; ln.textContent='Current level: '+profile.level+' (3 passed sessions in a row to level up)'; }
  $('rs-lines').textContent = state.passedCount+'/'+total;
  $('rs-xp').textContent = '+'+(state.xpEarned + (scenePassed?60:10));
  $('rs-week').textContent = profile.weeklySessions+'/3';
  const wrap=$('rs-weak-wrap'), list=$('rs-weak');
  if(state.weakWords.length){
    wrap.style.display='block';
    list.innerHTML = state.weakWords.slice(0,6).map(w=>
      `<div class="weak-item"><b>${w.word}</b><span style="color:var(--ink-soft);font-size:12.5px">score ${Math.round(w.score*100)} — review in practice</span></div>`).join('');
  }else{
    wrap.style.display='none';
  }
  $('rs-hub').onclick=()=>go('library');
  $('rs-retry').onclick=()=>openIntro(s);
  renderTopbar();
  go('result');
}

/* ===== 13. Init ===== */
if(!srSupported){
  // still functional via typing mode; banner shown on practice screen
}
renderTopbar();
renderLibrary();

/* ============================================================
   Criterion C additions
   - Model source: 本机 Ollama or 在线 API (key stays in browser)
   - Practice records saved to data/attempts.json via server.py
   ============================================================ */

/* ===== C1. model settings state (persisted in this browser only) ===== */
const SETTING_KEYS = {
  source: "speakable.source",
  apiKey: "speakable.apiKey",
  baseUrl: "speakable.baseUrl",
  onlineModel: "speakable.onlineModel",
};
const DEFAULT_BASE_URL = "https://api.openai.com/v1";
function loadSetting(key, allowed, fallback){
  const v = localStorage.getItem(key);
  return allowed.includes(v) ? v : fallback;
}
const modelState = {
  source: loadSetting(SETTING_KEYS.source, ["local","online"], "local"),
  apiKey: localStorage.getItem(SETTING_KEYS.apiKey) || "",
  baseUrl: localStorage.getItem(SETTING_KEYS.baseUrl) || DEFAULT_BASE_URL,
  onlineModel: localStorage.getItem(SETTING_KEYS.onlineModel) || "gpt-4o-mini",
  model: "",           // chosen local ollama model name
  localModels: [],     // names from /ollama/api/tags
};

/* ===== C2. Model & Storage panel wiring ===== */
function refreshModelPanel(){
  $('tab-local').classList.toggle('on', modelState.source==='local');
  $('tab-online').classList.toggle('on', modelState.source==='online');
  $('local-form').style.display = modelState.source==='local' ? 'block' : 'none';
  $('online-form').style.display = modelState.source==='online' ? 'block' : 'none';
  updateCoachButton();
}
$('tab-local').onclick = ()=>{ modelState.source='local'; localStorage.setItem(SETTING_KEYS.source,'local'); refreshModelPanel(); };
$('tab-online').onclick = ()=>{ modelState.source='online'; localStorage.setItem(SETTING_KEYS.source,'online'); refreshModelPanel(); };

$('online-key').value = modelState.apiKey;
$('online-model').value = modelState.onlineModel;
$('online-base').value = modelState.baseUrl;
$('online-key').addEventListener('input', e=>{ modelState.apiKey=e.target.value; localStorage.setItem(SETTING_KEYS.apiKey, modelState.apiKey); updateCoachButton(); });
$('online-model').addEventListener('input', e=>{ modelState.onlineModel=e.target.value; localStorage.setItem(SETTING_KEYS.onlineModel, modelState.onlineModel); updateCoachButton(); });
$('online-base').addEventListener('input', e=>{ modelState.baseUrl=e.target.value; localStorage.setItem(SETTING_KEYS.baseUrl, modelState.baseUrl); });

$('local-model-select').addEventListener('change', e=>{ modelState.model = e.target.value; updateCoachButton(); });

/* detect local ollama models */
async function detectLocalModels(){
  const sel = $('local-model-select'), status = $('local-status');
  try{
    const res = await fetch('/ollama/api/tags');
    if(!res.ok) throw new Error('no');
    const data = await res.json().catch(()=>({}));
    const names = (data.models||[]).map(m=>m.name||m.model).filter(Boolean);
    modelState.localModels = names;
    if(names.length===0){
      sel.innerHTML = '<option value="">还没有可用的模型，先在 Ollama 里安装一个</option>';
      status.textContent = '连上 Ollama 了，但还没有模型。';
    }else{
      sel.innerHTML = names.map(n=>`<option value="${n}">${n}</option>`).join('');
      const remembered = names.includes(modelState.model) ? modelState.model : names[0];
      modelState.model = remembered;
      sel.value = remembered;
      status.textContent = '已连上本机 Ollama，共 ' + names.length + ' 个模型。';
    }
  }catch(e){
    sel.innerHTML = '<option value="">还没有连上 Ollama</option>';
    status.textContent = '本机 Ollama 没有打开。安装并打开 Ollama 后再刷新，或改选「在线模型」。';
  }
  updateCoachButton();
}

/* ===== C3. coach button label + enabled state ===== */
function updateCoachButton(){
  const btn = $('btn-ask-coach'), note = $('coach-model-note');
  if(modelState.source==='online'){
    btn.textContent = '让在线模型看';
    note.textContent = '使用在线模型 ' + (modelState.onlineModel || '（未填名字）');
    btn.disabled = !state.scores || !modelState.apiKey.trim() || !modelState.onlineModel.trim();
  }else{
    btn.textContent = '让本机模型看';
    note.textContent = modelState.model ? '使用本机模型 ' + modelState.model : '还没有可用的本机模型';
    btn.disabled = !state.scores || !modelState.model;
  }
}

/* ===== C4. ask the model (one set of messages, two routes) ===== */
function buildCoachMessages(){
  const line = state.scene.lines[state.lineIdx];
  const sc = state.scores;
  const said = state.lastTranscript || '';
  const weak = sc.wordScores.filter(w=>w.score<0.6).map(w=>w.word);
  const sys = {
    role:'system',
    content:'You are an encouraging English pronunciation coach for a Grade 7 student named Leo. '+
      'Give short, friendly feedback in simple English. Reply ONLY as JSON with keys: '+
      '"praise" (one sentence), "tips" (array of up to 3 short tips), "focus_words" (array of words to practise).'
  };
  const usr = {
    role:'user',
    content:`Target sentence: "${line.text}"\nWhat I said: "${said}"\n`+
      `Scores — words:${sc.words}, fluency:${sc.fluency}, accuracy:${sc.accuracy} (pass mark 70 each).\n`+
      `Weak words detected: ${weak.join(', ') || 'none'}.`
  };
  return [sys, usr];
}
function parseFeedback(content){
  try{
    const j = JSON.parse(content);
    return {
      praise: String(j.praise||'Good effort!'),
      tips: Array.isArray(j.tips)?j.tips.map(String):[],
      focus_words: Array.isArray(j.focus_words)?j.focus_words.map(String):[]
    };
  }catch(e){
    // model did not return clean JSON; show raw text as a single tip
    return { praise:'Feedback', tips:[String(content).slice(0,300)], focus_words:[] };
  }
}

async function askLocal(messages){
  if(!modelState.model) throw new Error('还没有可用的本机模型。打开 Ollama 后再试，或改用在线模型。');
  const res = await fetch('/ollama/api/chat', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({
      model: modelState.model, stream:false,
      format:{ type:'object',
        properties:{ praise:{type:'string'}, tips:{type:'array',items:{type:'string'}}, focus_words:{type:'array',items:{type:'string'}} },
        required:['praise','tips','focus_words'] },
      options:{ temperature:0.3, num_predict:1000 },
      messages
    })
  });
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || '模型没有完成这次检查。');
  return (data.message && data.message.content) || '';
}

async function askOnline(messages){
  if(!modelState.apiKey.trim()) throw new Error('先在首页填上 API key。');
  if(!modelState.onlineModel.trim()) throw new Error('先在首页填上在线模型的名字。');
  const res = await fetch('/api/chat', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({
      apiKey: modelState.apiKey.trim(),
      baseUrl: (modelState.baseUrl.trim() || DEFAULT_BASE_URL),
      model: modelState.onlineModel.trim(),
      messages
    })
  });
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || '在线模型没有完成这次检查。');
  return data.content || '';
}

$('btn-ask-coach').onclick = async ()=>{
  const btn = $('btn-ask-coach'), out = $('coach-result');
  btn.disabled = true; btn.textContent = '正在看…';
  out.classList.remove('show');
  try{
    const messages = buildCoachMessages();
    const content = modelState.source==='online' ? await askOnline(messages) : await askLocal(messages);
    const fb = parseFeedback(content);
    state.lastFeedback = fb;
    out.innerHTML = `<div class="praise">${fb.praise}</div>`+
      (fb.tips.length?`<ul>${fb.tips.map(t=>`<li>${t}</li>`).join('')}</ul>`:'')+
      (fb.focus_words.length?`<div style="margin-top:6px">练习单词：${fb.focus_words.join(', ')}</div>`:'');
    out.classList.add('show');
    // save record (never includes apiKey)
    saveRecord({
      scene: state.scene.sceneId,
      lineIndex: state.lineIdx,
      target: state.scene.lines[state.lineIdx].text,
      said: state.lastTranscript || '',
      scores: { words:state.scores.words, fluency:state.scores.fluency, accuracy:state.scores.accuracy },
      modelSource: modelState.source,
      modelName: modelState.source==='online' ? modelState.onlineModel : modelState.model,
      feedback: fb
    }).catch(()=>{ toast('记录没有保存成功（服务器可能在运行中出了点问题）。'); });
  }catch(e){
    out.innerHTML = `<div class="praise" style="color:var(--red)">${e.message}</div>`;
    out.classList.add('show');
  }
  updateCoachButton();
};

/* ===== C5. records storage (JSON via local python server) ===== */
async function saveRecord(entry){
  const res = await fetch('/api/records', {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify(entry)
  });
  if(!res.ok){ const d=await res.json().catch(()=>({})); throw new Error(d.error||'save failed'); }
}
$('btn-load-records').onclick = async ()=>{
  if(!IS_LOCAL_HOST) return;
  const wrap = $('records-wrap'), list = $('records-list');
  try{
    const res = await fetch('/api/records');
    const items = await res.json().catch(()=>[]);
    wrap.style.display='block';
    if(!Array.isArray(items) || items.length===0){
      list.innerHTML = '<div class="record-item">还没有保存的练习记录。先在练习页里点「让模型看」一次。</div>';
      return;
    }
    list.innerHTML = items.slice().reverse().map(r=>`
      <div class="record-item">
        <div class="when">${r.created||''}</div>
        <div class="target">${r.target||''}</div>
        <div class="fb">said: ${(r.said||'').slice(0,120)}</div>
        <div class="fb">scores: words ${r.scores?.words ?? '-'}, fluency ${r.scores?.fluency ?? '-'}, accuracy ${r.scores?.accuracy ?? '-'}</div>
        <div class="fb">${r.feedback?.praise || ''}</div>
      </div>`).join('');
  }catch(e){
    list.innerHTML = '<div class="record-item">读取失败，请确认 server.py 正在运行。</div>';
    wrap.style.display='block';
  }
};

/* ===== C6. hook into existing scoring flow ===== */
const _renderScores = renderScores;
renderScores = function(){
  _renderScores();
  state.lastTranscript = $('pr-transcript').textContent.replace(/^You said:\s*/,'').replace(/^Recognised speech will appear here…/,'').trim();
  $('coach-result').classList.remove('show');
  updateCoachButton();
};
// when a new line loads, hide old coach output
const _loadLine = loadLine;
loadLine = function(){
  _loadLine();
  $('coach-result').classList.remove('show');
  updateCoachButton();
};

/* ===== C7. detect where the page is running =====
   On GitHub Pages (static hosting) there is no server.py, so the model
   coach and the JSON record store cannot work. Show the demo note instead
   of error messages; everything else (scenes, speaking practice) still works. */
const IS_LOCAL_HOST = ['127.0.0.1','localhost'].includes(location.hostname);
function applyHostingMode(){
  if(IS_LOCAL_HOST) return;
  $('local-status').textContent = '在线演示版：模型功能需要在本地运行 server.py（见项目说明）。';
  $('btn-load-records').style.display = 'none';
  $('btn-ask-coach').style.display = 'none';
  $('coach-model-note').textContent = '静态演示版：练习功能可用，AI 反馈与记录存储仅在本地运行时可用。';
}

/* ===== C8. init model panel ===== */
refreshModelPanel();
applyHostingMode();
if(IS_LOCAL_HOST) detectLocalModels();
else{ const sel=$('local-model-select'); sel.innerHTML='<option value="">在线演示版不可用</option>'; }

/* ============================================================
   C.5 — Review loop: challenge words, daily quiz, report, Word Bank
   ============================================================ */

/* --- Vocabulary data: the hard words hidden inside the dialogues --- */
const VOCAB = {
  worksheet:{pos:'noun',def:'a paper with questions or exercises for students',cn:'（课堂）练习纸，学习单',tip:'WORK-sheet — the first part is strongest.'},
  instructions:{pos:'noun (pl.)',def:'words that tell you what to do',cn:'指示；说明',tip:'in-STRUC-tions — the middle beat is strongest.'},
  due:{pos:'adjective',def:'must be finished by a certain time',cn:'到期的；截止的',tip:'"When is it due?" = "When must I finish it?"'},
  appreciate:{pos:'verb',def:'to be thankful for something someone did',cn:'感激；感谢',tip:'a-PRE-ci-ate — four beats, stress the second.'},
  review:{pos:'verb',def:'to look at something again so you remember it',cn:'复习；回顾',tip:'re-VIEW — also means writing your opinion about a book.'},
  serving:{pos:'verb',def:'giving food to people',cn:'供应（食物）',tip:'"What are they serving?" = "What food can I get today?"'},
  altogether:{pos:'adverb',def:'in total, when you add everything',cn:'总共；一共',tip:'al-to-GETH-er — stress the third beat.'},
  against:{pos:'preposition',def:'playing versus another team or person',cn:'对阵；与……比赛',tip:'"play against Grade Eight" = play versus them.'},
  exploration:{pos:'noun',def:'travelling to learn about new places',cn:'探索；探险',tip:'ex-plo-RA-tion — from the verb "explore".'},
  research:{pos:'noun',def:'careful study to find out facts',cn:'研究；调查',tip:'"do research on…" is the common phrase.'},
  borrow:{pos:'verb',def:'to take and use something, then give it back',cn:'借入；借用',tip:'borrow FROM the library; lend TO a friend — opposite ways!'},
  recommend:{pos:'verb',def:'to say something is good and worth trying',cn:'推荐；建议',tip:'rec-om-MEND — the last beat is strongest.'},
  astronomy:{pos:'noun',def:'the science of stars, planets and space',cn:'天文学',tip:'as-TRO-no-my. An astronomer studies the sky.'},
  presentation:{pos:'noun',def:'a talk where you show information to others',cn:'（口头）展示；演示',tip:'pre-sen-TA-tion — five beats, stress the fourth.'},
  section:{pos:'noun',def:'one part of something bigger',cn:'区域；部分',tip:'The astronomy section = the space-books area.'},
  cheese:{pos:'noun',def:'a yellow or white food made from milk',cn:'奶酪；芝士',tip:'"without cheese, please" is a polite way to order.'}
};
function vocabKey(w){ return (w||'').toLowerCase().replace(/[^a-z']/g,''); }
function findExample(word){
  for(const s of LESSON_CONTENT) for(const l of s.lines)
    if(normWords(l.text).includes(word)) return {sentence:l.text, scene:s.title};
  return {};
}

/* --- Word Bank (localStorage, survives between sessions) --- */
function getBank(){ return store.get('wordBank', {}); }
function saveBank(b){ store.set('wordBank', b); }
function addToBank(word, source){
  word = vocabKey(word);
  if(!word) return false;
  const b = getBank();
  if(b[word]){ b[word].wrong = (b[word].wrong||0)+1; saveBank(b); return false; }
  const v = VOCAB[word] || {};
  const ex = findExample(word);
  b[word] = { word, pos:v.pos||'word', def:v.def||'a word from your practice', cn:v.cn||'（可查词典补充）',
    tip:v.tip||'', example:ex.sentence||'', scene:ex.scene||'', source:source||'practice',
    wrong:0, mastered:false, addedAt:Date.now() };
  saveBank(b); return true;
}

/* --- Challenge-word spotlight on the practice screen --- */
function renderSpotlight(line){
  const box = $('pr-vocab'); if(!box) return;
  const keys = [...new Set(line.stress.map(vocabKey))].filter(k=>VOCAB[k]);
  if(!keys.length){ box.style.display='none'; box.innerHTML=''; return; }
  const bank = getBank();
  box.style.display='block';
  box.innerHTML = '<div class="spot-head">Challenge words in this line</div>' + keys.map(k=>{
    const v = VOCAB[k], inBank = !!bank[k];
    return `<div class="spot-item">
      <div class="spot-info"><b>${k}</b> <span class="spot-pos">${v.pos}</span>
        <div class="spot-def">${v.def} · ${v.cn}</div>
      </div>
      <button class="spot-add" data-w="${k}" ${inBank?'disabled':''}>${inBank?'In bank':'+ Word Bank'}</button>
    </div>`;
  }).join('');
  box.querySelectorAll('.spot-add').forEach(btn=>btn.onclick=()=>{
    if(addToBank(btn.dataset.w,'spotlight')){
      btn.textContent='In bank'; btn.disabled=true;
      toast('"'+btn.dataset.w+'" saved to your Word Bank'); renderTopbar();
    }
  });
}

/* --- Daily Quiz: built from the scene you just practised --- */
const quiz = { items:[], idx:0, correct:0, wrong:[] };
function shuffle(a){ return a.map(x=>[Math.random(),x]).sort((p,q)=>p[0]-q[0]).map(p=>p[1]); }
function buildQuiz(scene){
  const items=[];
  const vocabOfScene = [...new Set(scene.lines.flatMap(l=>l.stress.map(vocabKey)))].filter(k=>VOCAB[k]);
  // 2 × fill in the blank
  shuffle(scene.lines.filter(l=>l.stress.some(w=>VOCAB[vocabKey(w)]))).slice(0,2).forEach(l=>{
    const target = l.stress.map(vocabKey).find(k=>VOCAB[k]);
    items.push({ type:'blank', note:'Fill in the missing word from the dialogue.',
      prompt:l.text.replace(new RegExp('\\b'+target,'i'),'________'), answer:target });
  });
  // 2 × multiple choice (meaning)
  shuffle(vocabOfScene).slice(0,2).forEach(w=>{
    const others = shuffle(Object.keys(VOCAB).filter(k=>k!==w)).slice(0,3);
    const opts = shuffle([w,...others]);
    items.push({ type:'mc', note:'Choose the best meaning.', word:w,
      prompt:'What does “'+w+'” mean?', options:opts.map(k=>VOCAB[k].def), answer:opts.indexOf(w) });
  });
  // 1 × short answer (retell a line)
  const line = scene.lines[Math.floor(Math.random()*scene.lines.length)];
  const keys = line.stress.map(vocabKey);
  items.push({ type:'short', note:'Retell the idea in your own English (4+ words, use the key words).',
    prompt:'Say this idea your own way:', hint:'“'+line.text+'”', keys });
  return items;
}
function startQuiz(){
  if(!state.scene){ toast('Finish a dialogue first'); return; }
  quiz.items = buildQuiz(state.scene); quiz.idx = 0; quiz.correct = 0; quiz.wrong = [];
  renderQuiz(); go('quiz');
}
function renderQuiz(){
  const q = quiz.items[quiz.idx], total = quiz.items.length;
  $('qz-pos').textContent = 'Question '+(quiz.idx+1)+' / '+total;
  $('qz-progress').style.width = (quiz.idx/total*100)+'%';
  $('qz-note').textContent = q.note;
  $('qz-prompt').textContent = q.prompt;
  const body=$('qz-body'), fb=$('qz-feedback');
  body.innerHTML=''; fb.className='quiz-feedback'; fb.textContent='';
  $('qz-submit').style.display=''; $('qz-next').style.display='none';
  if(q.type==='blank'){
    body.innerHTML='<input class="typed-input" id="qz-answer" placeholder="Type the missing word…" autocomplete="off">';
    setTimeout(()=>{ const a=$('qz-answer'); if(a) a.focus(); },60);
  }else if(q.type==='mc'){
    body.innerHTML = q.options.map((o,i)=>`<button class="quiz-opt" data-i="${i}"><span class="opt-letter">${'ABCD'[i]}</span>${o}</button>`).join('');
    body.querySelectorAll('.quiz-opt').forEach(b=>b.onclick=()=>{
      body.querySelectorAll('.quiz-opt').forEach(x=>x.classList.remove('sel'));
      b.classList.add('sel'); q._sel=+b.dataset.i;
    });
  }else{
    body.innerHTML = `<div class="quiz-hint">Idea: ${q.hint}</div>
      <textarea class="typed-input" id="qz-answer" rows="3" placeholder="Type your own sentence…"></textarea>`;
  }
}
function checkQuiz(){
  const q = quiz.items[quiz.idx], fb = $('qz-feedback');
  let ok=false;
  if(q.type==='blank'){
    const got = vocabKey(($('qz-answer').value||'').trim());
    ok = got===q.answer;
  }else if(q.type==='mc'){
    ok = (q._sel===q.answer);
  }else{
    const words = normWords($('qz-answer').value||'');
    const hits = q.keys.filter(k=>words.some(w=>wordSim(w,k)>=0.85));
    q._hits = hits;
    ok = words.length>=4 && hits.length>=Math.ceil(q.keys.length/2);
  }
  if(ok){
    quiz.correct++;
    fb.classList.add('ok'); fb.textContent='Correct! +10 XP';
  }else{
    fb.classList.add('bad');
    if(q.type==='mc'){ fb.textContent='Not quite — the answer is: '+q.options[q.answer]; quiz.wrong.push(q.word); addToBank(q.word,'quiz'); }
    else if(q.type==='blank'){ fb.textContent='Not quite — the word is “'+q.answer+'”.'; quiz.wrong.push(q.answer); addToBank(q.answer,'quiz'); }
    else{
      const missed = q.keys.filter(k=>!(q._hits||[]).includes(k));
      fb.textContent = missed.length ? 'Good try — next time include: '+missed.join(', ') : 'Good try — write a little more (4+ words).';
      missed.forEach(k=>{ if(VOCAB[k]){ quiz.wrong.push(k); addToBank(k,'quiz'); } });
    }
  }
  renderTopbar();
  $('qz-submit').style.display='none'; $('qz-next').style.display='';
}
$('qz-submit').onclick = checkQuiz;
$('qz-next').onclick = ()=>{ if(quiz.idx<quiz.items.length-1){ quiz.idx++; renderQuiz(); } else showReport(); };
$('rs-quiz').onclick = startQuiz;

/* --- Final Report: speaking + quiz, saved for review next time --- */
function showReport(){
  const total = quiz.items.length;
  profile.xp += quiz.correct*10; store.set('userProfile', profile);
  const speaking = state.overall||0;
  const daily = Math.round(speaking*0.6 + (quiz.correct/total*100)*0.4);
  const reps = store.get('reports', []);
  reps.unshift({ date:todayStr(), scene:state.scene?state.scene.title:'-', speaking, quiz:quiz.correct+'/'+total, missed:[...new Set(quiz.wrong)] });
  store.set('reports', reps.slice(0,20));
  $('rp-score').textContent = daily;
  $('rp-speaking').textContent = speaking+'/100';
  $('rp-quiz').textContent = quiz.correct+'/'+total;
  $('rp-bank').textContent = Object.keys(getBank()).length+' words';
  const missed = [...new Set(quiz.wrong)];
  $('rp-wrong').innerHTML = missed.length ? missed.map(w=>`<span class="tag">${w}</span>`).join('') : '<span class="tag ok">Nothing missed today — great job</span>';
  $('rp-note').textContent = 'Report saved. Your Word Bank keeps every missed word — open it tomorrow to review before the next practice.';
  renderTopbar();
  go('report');
}
$('rp-hub').onclick = ()=>go('library');
$('rp-bank-btn').onclick = ()=>go('wordbank');

/* --- Word Bank screen --- */
let bankHideMeanings = false;
function renderWordBank(){
  renderTopbar();
  const words = Object.values(getBank()).sort((a,b)=>b.addedAt-a.addedAt);
  $('wb-count').textContent = words.length;
  $('wb-toggle').textContent = bankHideMeanings ? 'Show meanings' : 'Hide meanings (review mode)';
  const grid = $('wb-grid'); grid.innerHTML='';
  if(!words.length){
    grid.innerHTML = '<div class="panel hint" style="padding:22px">No words yet. Finish a dialogue, tap “+ Word Bank” on challenge words, or miss a quiz question — words will appear here as cards.</div>';
    return;
  }
  words.forEach(w=>{
    const card = document.createElement('div');
    card.className = 'word-card'+(w.mastered?' mastered':'');
    card.innerHTML = `
      <div class="wc-top"><b>${w.word}</b><span class="spot-pos">${w.pos}</span>${w.mastered?'<span class="badge done">mastered</span>':''}</div>
      <div class="wc-meaning ${bankHideMeanings?'blur':''}" title="Tap to ${bankHideMeanings?'reveal':'hide'}">
        <div class="wc-def">${w.def}</div>
        <div class="wc-cn">${w.cn}</div>
      </div>
      ${w.example?`<div class="wc-ex">“${w.example}”<span> — ${w.scene} scene</span></div>`:''}
      ${w.tip?`<div class="wc-tip">Say it right: ${w.tip}</div>`:''}
      <div class="wc-meta">
        <span class="tag ${w.source==='practice'?'':'ok'}">${w.source==='practice'?'weak in speaking':w.source==='quiz'?'missed in quiz':'saved by you'}</span>
        ${w.wrong?`<span class="tag">missed ×${w.wrong}</span>`:''}
      </div>
      <div class="wc-actions">
        <button class="btn btn-outline wc-say">Listen</button>
        <button class="btn btn-outline wc-master">${w.mastered?'Unmark':'Mark mastered'}</button>
        <button class="btn btn-danger-soft wc-del">Remove</button>
      </div>`;
    card.querySelector('.wc-say').onclick = ()=>speak(w.word+(w.example?'. '+w.example:''));
    card.querySelector('.wc-master').onclick = ()=>{ const b=getBank(); b[w.word].mastered=!b[w.word].mastered; saveBank(b); renderWordBank(); };
    card.querySelector('.wc-del').onclick = ()=>{ const b=getBank(); delete b[w.word]; saveBank(b); renderWordBank(); };
    card.querySelector('.wc-meaning').onclick = e=>e.currentTarget.classList.toggle('blur');
    grid.appendChild(card);
  });
}
$('tb-wordbank').onclick = ()=>go('wordbank');
$('wb-toggle').onclick = ()=>{ bankHideMeanings=!bankHideMeanings; renderWordBank(); };
$('wb-back').onclick = ()=>go('library');
