/* C2 Proficiency simulator. One task = one complete official-format task. Data: tasks.js */
const ACCESS_CODE = "C2PRO9000", STORAGE_KEY = "c2pro_exam_state_v1";
const PARTS = [
 {key:"reading_part_1_multiple_choice_cloze",paper:"rue",kind:"mcc",mark:1,label:"Reading and Use of English Part 1",name:"Multiple-choice cloze",instr:"For questions 1 to 8, read the text below and decide which answer (A, B, C or D) best fits each gap."},
 {key:"reading_part_2_open_cloze",paper:"rue",kind:"open",mark:1,label:"Reading and Use of English Part 2",name:"Open cloze",instr:"For questions 9 to 16, read the text below and think of the word which best fits each gap. Use only ONE word in each gap."},
 {key:"reading_part_3_word_formation",paper:"rue",kind:"wordform",mark:1,label:"Reading and Use of English Part 3",name:"Word formation",instr:"For questions 17 to 24, read the text below. Use the word given in capitals beside the gap to form a word that fits in the gap."},
 {key:"reading_part_4_key_word_transformation",paper:"rue",kind:"transform",mark:2,label:"Reading and Use of English Part 4",name:"Key word transformation",instr:"For questions 25 to 30, complete the second sentence so that it has a similar meaning to the first sentence, using the word given. Do not change the word given. You must use between THREE and EIGHT words, including the word given."},
 {key:"reading_part_5_multiple_choice",paper:"rue",kind:"mcqtext",mark:2,label:"Reading and Use of English Part 5",name:"Long text, multiple choice",instr:"For questions 31 to 36, read the text and choose the answer (A, B, C or D) which you think fits best according to the text."},
 {key:"reading_part_6_gapped_text",paper:"rue",kind:"gapped",mark:2,label:"Reading and Use of English Part 6",name:"Gapped text",instr:"Seven paragraphs have been removed from the text. Choose from the paragraphs A to H the one which fits each gap (37 to 43). There is one extra paragraph which you do not need to use."},
 {key:"reading_part_7_multiple_matching",paper:"rue",kind:"match8",mark:1,label:"Reading and Use of English Part 7",name:"Multiple matching",instr:"For questions 44 to 53, choose from the sections (A to D or A to E). The sections may be chosen more than once."},
 {key:"listening_part_1_short_extracts",paper:"lis",kind:"l1",mark:1,label:"Listening Part 1",name:"Three short extracts",instr:"You will hear three different extracts. For questions 1 to 6, choose the answer (A, B or C) which fits best according to what you hear. There are two questions for each extract."},
 {key:"listening_part_2_sentence_completion",paper:"lis",kind:"l2",mark:1,label:"Listening Part 2",name:"Sentence completion",instr:"You will hear a talk. For questions 7 to 15, complete the sentences with a word or short phrase."},
 {key:"listening_part_3_multiple_choice",paper:"lis",kind:"l3",mark:1,label:"Listening Part 3",name:"Interview or discussion",instr:"You will hear an interview or discussion. For questions 16 to 20, choose the answer (A, B, C or D) which fits best according to what you hear."},
 {key:"listening_part_4_multiple_matching",paper:"lis",kind:"l4",mark:1,label:"Listening Part 4",name:"Five speakers, two tasks",instr:"You will hear five short extracts. Complete BOTH tasks while you listen (questions 21 to 30). You will hear the extracts twice."},
 {key:"exam_strategy_diagnostic",paper:"diag",kind:"diag",mark:1,label:"C2 Exam Strategy Diagnostic",name:"Four standalone diagnostic items",instr:"Answer four short questions about how to handle the C2 Proficiency papers. These are additional study-guide diagnostics, not an official fifth paper."}
];
const PBY = Object.fromEntries(PARTS.map(p => [p.key, p]));
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
let S = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{"done":{},"history":[]}');
const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(S)); } catch(e){} };
let SES = null, timerId = null, curAudio = null;

// ---- gate ----
function enter(){ if ($("#code").value.trim().toUpperCase() === ACCESS_CODE){ sessionStorage.setItem("c2prook","1"); $("#gate").hidden = true; $("#app").hidden = false; home(); } else $("#gate-err").textContent = "That code is not right. Check the code in your book and try again."; }
$("#enter").onclick = enter; $("#code").addEventListener("keydown", e => { if (e.key === "Enter") enter(); });
if (sessionStorage.getItem("c2prook")) { $("#gate").hidden = true; $("#app").hidden = false; }
$("#home-btn").onclick = () => { if (!SES || SES.submitted || confirm("Leave this task? Your answers will be lost.")) home(); };

// ---- helpers ----
function norm(s){ return String(s||"").toLowerCase().replace(/[‘’]/g,"'").replace(/[.,;:!?"]+$/,"").replace(/\s+/g," ").trim(); }
function paras(t){ return String(t).split(/\n{2,}/).map(p => `<p>${esc(p.trim())}</p>`).join(""); }
function fillGaps(text, fn){ return paras(text).replace(/\[\[(\d+)\]\]/g, (_, n) => fn(+n)); }
function tasksOf(key){ return TASKS.filter(t => t.part === key); }
function itemList(t){
  const p = PBY[t.part];
  if (p.kind === "l1") return t.extracts.flatMap(e => e.items);
  if (p.kind === "l4") return [...t.task1.items, ...t.task2.items];
  return t.items;
}
function audioIds(t){ return t.part === "listening_part_1_short_extracts" ? t.extracts.map((_, i) => `${t.task_id}_e${i+1}`) : (PBY[t.part].paper === "lis" ? [t.task_id] : []); }
function getAns(tid, n){ return (SES.ans[tid] || {})[n] ?? ""; }
function grade(t, it, v){
  const p = PBY[t.part]; const val = norm(v); let ok = false, expected = "";
  if (["open","wordform","l2"].includes(p.kind)){ const a = it.answers || []; expected = a.join(" / "); ok = !!val && a.some(x => norm(x) === val); }
  else if (p.kind === "transform"){ const a = [it.answer, ...(it.alternatives || [])]; expected = a.join(" / "); ok = !!val && a.some(x => norm(x) === val); }
  else { expected = it.correct; ok = norm(v) === norm(it.correct); }
  return {ok, expected, got: ok ? p.mark : 0, max: p.mark};
}
function optLetters(t, it){ return Object.keys(it.options || {}); }

// ---- home ----
function home(){
  stopAudio(); clearInterval(timerId); SES = null; $("#timer").textContent = ""; $("#submit-btn").hidden = true; $("#bar-mid").textContent = "";
  const tile = p => { const all = tasksOf(p.key), d = S.done[p.key] || []; return `<button class="tile" data-part="${p.key}"><b>${esc(p.label)}</b><span>${esc(p.name)}<br>${all.length} tasks, ${all.length * itemList(all[0] || {part:p.key,items:[]}).length || 0} items, done ${d.length}/${all.length}</span></button>`; };
  const sum = k => TASKS.filter(t => PBY[t.part].paper === k).length;
  $("#main").innerHTML = `
  <div class="hero"><h2>Cambridge C2 Proficiency practice</h2>
  <p>${TASKS.reduce((n, t) => n + itemList(t).length, 0).toLocaleString()} items: 12 complete objective sittings in the real exam formats, plus four strategy diagnostics. Reading and Use of English has 7 parts and 53 items in 1 hour 30 minutes. Listening has 4 parts and 30 items, and every recording plays twice. Writing and Speaking cannot be scored reliably by a simple answer key, so they are taught in the book.</p>
  <div class="row"><button class="btn primary" id="full-rue">Full Reading and Use of English test (90 min)</button><button class="btn primary" id="full-lis">Full Listening test (4 parts)</button></div>
  <p class="note" style="margin-top:8px">Each full test draws one unseen task for every part. Your scores are an unofficial practice signal, not a Cambridge result.</p></div>
  <h3>Practise one part</h3><div class="grid">${PARTS.map(tile).join("")}</div>
  <div class="hero"><b>Recent sittings</b>${S.history.length ? `<table class="res"><tr><th>When</th><th>What</th><th>Marks</th></tr>${S.history.slice(-8).reverse().map(h => `<tr><td>${esc(h.when)}</td><td>${esc(h.what)}</td><td>${h.got}/${h.max} (${Math.round(100*h.got/h.max)}%)</td></tr>`).join("")}</table>` : '<p class="note">Nothing yet.</p>'}
  <button class="btn small" id="reset">Clear my progress</button></div>`;
  document.querySelectorAll(".tile").forEach(b => b.onclick = () => startPart(b.dataset.part));
  $("#full-rue").onclick = () => startFull("rue"); $("#full-lis").onclick = () => startFull("lis");
  $("#reset").onclick = () => { if (confirm("Clear all progress and history?")) { S = {done:{},history:[]}; save(); home(); } };
}
function pickUnseen(key){ const all = tasksOf(key), d = S.done[key] || []; const left = all.filter(t => !d.includes(t.task_id)); const pool = left.length ? left : all; return pool[Math.floor(Math.random() * pool.length)]; }
function startPart(key){
  const all = tasksOf(key);
  $("#main").innerHTML = `<h2>${esc(PBY[key].label)}</h2><p class="note">${esc(PBY[key].name)}. Choose a task or take the next unseen one.</p>
  <div class="hero"><div class="row"><button class="btn primary" id="next-unseen">Next unseen task</button></div>
  <div class="grid">${all.map((t, i) => `<button class="tile" data-id="${t.task_id}"><b>Task ${i+1}${(S.done[key]||[]).includes(t.task_id) ? " (done)" : ""}</b><span>${esc(t.title)}</span></button>`).join("")}</div></div>`;
  $("#next-unseen").onclick = () => begin({mode:"part", queue:[pickUnseen(key)]});
  document.querySelectorAll("[data-id]").forEach(b => b.onclick = () => begin({mode:"part", queue:[TASKS.find(t => t.task_id === b.dataset.id)]}));
}
function startFull(paper){
  const keys = PARTS.filter(p => p.paper === paper).map(p => p.key);
  begin({mode:"full", paper, queue: keys.map(pickUnseen), deadline: paper === "rue" ? Date.now() + 90*60000 : null});
}

// ---- session ----
function begin(o){
  SES = Object.assign({idx:0, ans:{}, submitted:false, plays:{}, reviewIdx:0}, o);
  $("#submit-btn").hidden = false; $("#submit-btn").textContent = SES.mode === "full" ? "Submit test" : "Check answers";
  clearInterval(timerId);
  if (SES.deadline){ timerId = setInterval(tick, 500); tick(); } else $("#timer").textContent = "";
  render();
}
function tick(){ const left = Math.max(0, SES.deadline - Date.now()); const m = Math.floor(left/60000), s = Math.floor(left%60000/1000); $("#timer").textContent = `${m}:${String(s).padStart(2,"0")}`; if (!left && !SES.submitted) { clearInterval(timerId); submit(true); } }
$("#submit-btn").onclick = () => { if (!SES) return; const un = SES.queue.reduce((n, t) => n + itemList(t).filter(i => getAns(t.task_id, i.n) === "").length, 0); if (SES.mode === "full" && un && !confirm(`${un} items are blank. Submit anyway?`)) return; submit(); };
document.addEventListener("input", collect); document.addEventListener("change", collect);
function collect(e){ if (!SES || SES.submitted || !e.target.dataset || e.target.dataset.n === undefined) return; const tid = e.target.dataset.tid; (SES.ans[tid] = SES.ans[tid] || {})[e.target.dataset.n] = e.target.value; if (e.target.type === "radio") document.querySelectorAll(`input[name="${e.target.name}"]`).forEach(r => r.closest(".opt")?.classList.toggle("sel", r.checked)); }

function render(){
  const t = SES.queue[SES.idx], p = PBY[t.part], review = SES.submitted;
  $("#bar-mid").textContent = `${p.label}${SES.queue.length > 1 ? `  |  part ${SES.idx+1} of ${SES.queue.length}` : ""}${review ? "  |  review" : ""}`;
  let body = `<div class="task-head"><b>${esc(p.label)}: ${esc(p.name)}</b><div class="instr">${esc(p.instr)}</div>${t.intro ? `<div class="instr"><i>${esc(t.intro)}</i></div>` : ""}</div>`;
  body += RENDER[p.kind](t, p, review);
  body += `<div class="nav"><button class="btn" id="prev" ${SES.idx === 0 ? "disabled" : ""}>Previous part</button>${SES.queue.length > 1 ? `<span class="note">${SES.idx+1} / ${SES.queue.length}</span>` : ""}<button class="btn" id="nxt" ${SES.idx === SES.queue.length-1 ? "disabled" : ""}>Next part</button></div>`;
  if (review && SES.mode === "part") body += `<div class="nav"><button class="btn primary" id="again">Another task in this part</button><button class="btn" id="back">Back to home</button></div>`;
  $("#main").innerHTML = body; window.scrollTo(0,0);
  $("#prev").onclick = () => { SES.idx--; stopAudio(); render(); }; $("#nxt").onclick = () => { SES.idx++; stopAudio(); render(); };
  if ($("#again")) { $("#again").onclick = () => begin({mode:"part", queue:[pickUnseen(t.part)]}); $("#back").onclick = home; }
  wireAudio(t, review);
  document.querySelectorAll("[data-tid]").forEach(el => { const v = getAns(el.dataset.tid, el.dataset.n); if (!v) return; if (el.type === "radio") { el.checked = el.value === v; el.closest(".opt")?.classList.toggle("sel", el.checked); } else el.value = v; if (review) el.disabled = true; });
}

// ---- renderers ----
function mark(t, it, review){ if (!review) return ""; const g = grade(t, it, getAns(t.task_id, it.n)); return ` <span class="gapmark ${g.ok ? "ok":"no"}">${g.ok ? "correct" : esc(g.expected)}</span>`; }
function reviewBox(t, it){ const v = getAns(t.task_id, it.n), g = grade(t, it, v); const p = PBY[t.part]; let lead = ""; if (it.options && it.correct && !["cross","match8","l4"].includes(p.kind)) lead = `The correct answer is ${it.correct} (${esc(it.options[it.correct])}). `; else if (it.correct) lead = `The correct answer is ${it.correct}. `; else lead = `Accepted: ${esc(g.expected)}. `;
  return `<div class="rev ${g.ok?"ok":"no"}"><b>${g.ok ? "Correct" : "Not quite"}${g.ok ? "" : ` (you answered: ${esc(v) || "nothing"})`}.</b> ${lead}${esc(it.explanation || "")}${PBY[t.part].kind==="transform"?`<br><span class="note">Full sentence: ${esc(it.before)} <b>${esc(it.answer)}</b> ${esc(it.after)}. In the real exam each correct half of the answer earns one mark; this practice mode awards both marks only for a full match.</span>`:""}</div>`; }
function radios(t, it, review){ return `<div class="item"><span class="qn">${it.n}</span>${it.stem ? esc(it.stem) : ""}${optLetters(t,it).map(L => `<label class="opt"><input type="radio" name="q${t.task_id}_${it.n}" data-tid="${t.task_id}" data-n="${it.n}" value="${L}"> <b>${L}</b> ${esc(it.options[L])}</label>`).join("")}${review ? reviewBox(t, it) : ""}</div>`; }
function letterSelect(t, it, letters, review, ph){ return `<select class="gap" data-tid="${t.task_id}" data-n="${it.n}"><option value="">${ph || it.n}</option>${letters.map(L => `<option value="${L}">${L}</option>`).join("")}</select>`; }
const RENDER = {
 mcc(t, p, r){ const by = Object.fromEntries(t.items.map(i => [i.n, i])); return `<div class="pane text">${fillGaps(t.text, n => { const it = by[n]; return ` <select class="gap" data-tid="${t.task_id}" data-n="${n}"><option value="">${n}</option>${optLetters(t,it).map(L => `<option value="${L}">${L}: ${esc(it.options[L])}</option>`).join("")}</select>${mark(t,it,r)} `; })}</div>${r ? t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${reviewBox(t,i)}</div>`).join("") : ""}`; },
 open(t, p, r){ const by = Object.fromEntries(t.items.map(i => [i.n, i])); return `<div class="pane text">${fillGaps(t.text, n => ` <input class="gap-input" data-tid="${t.task_id}" data-n="${n}" placeholder="${n}" autocomplete="off" spellcheck="false">${mark(t,by[n],r)} `)}</div>${r ? t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${reviewBox(t,i)}</div>`).join("") : ""}`; },
 wordform(t, p, r){ const by = Object.fromEntries(t.items.map(i => [i.n, i])); return `<div class="pane text">${fillGaps(t.text, n => ` <input class="gap-input" data-tid="${t.task_id}" data-n="${n}" placeholder="${n}" autocomplete="off" spellcheck="false"><span class="stem">${esc(by[n].stem)}</span>${mark(t,by[n],r)} `)}</div>${r ? t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${reviewBox(t,i)}</div>`).join("") : ""}`; },
 transform(t, p, r){ return `<div class="pane">${t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${esc(i.lead)}<br><span class="kw">${esc(i.keyword)}</span><div class="tx-line">${esc(i.before)} <input data-tid="${t.task_id}" data-n="${i.n}" autocomplete="off" spellcheck="false"> ${esc(i.after)}</div>${r ? reviewBox(t,i) : ""}</div>`).join("")}</div>`; },
 mcqtext(t, p, r){ return `<div class="split"><div class="pane text">${paras(t.text)}</div><div class="pane">${t.items.map(i => radios(t, i, r)).join("")}</div></div>`; },
 cross(t, p, r){ return `<div class="split"><div class="pane text">${t.intro ? `<p><i>${esc(t.intro)}</i></p>` : ""}${Object.keys(t.texts).map(k => `<div class="textlabel">Text ${k}</div>${paras(t.texts[k])}`).join("")}</div><div class="pane">${t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${esc(i.stem)}<div class="tx-line">${letterSelect(t,i,["A","B","C","D"],r,"Choose")}</div>${r ? reviewBox(t,i) : ""}</div>`).join("")}</div></div>`; },
 gapped(t, p, r){ const by = Object.fromEntries(t.items.map(i => [i.n, i])); return `<div class="split"><div class="pane text">${fillGaps(t.text, n => `<div class="item" style="padding:6px 0"><b>Gap ${n}</b> ${letterSelect(t,by[n],"ABCDEFGH".split(""),r,"Paragraph")}${mark(t,by[n],r)}</div>`)}</div><div class="pane"><div class="textlabel">Paragraphs removed from the text</div>${Object.keys(t.paragraphs).map(k => `<div class="para"><b>${k}</b>${esc(t.paragraphs[k])}</div>`).join("")}${r ? t.items.map(i => reviewBox(t,i)).join("") : ""}</div></div>`; },
 match8(t, p, r){ const L = Object.keys(t.sections); return `<div class="split"><div class="pane">${t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${esc(i.stem)}<div class="tx-line">${letterSelect(t,i,L,r,"Section")}</div>${r ? reviewBox(t,i) : ""}</div>`).join("")}</div><div class="pane text">${t.intro ? `<p><i>${esc(t.intro)}</i></p>` : ""}${L.map(k => `<div class="textlabel">${k}</div>${paras(t.sections[k])}`).join("")}</div></div>`; },
 l1(t, p, r){ return t.extracts.map((e, k) => `<div class="pane" style="margin-bottom:12px"><b>Extract ${k+1}</b> <i>${esc(e.context)}</i>${audioBox(`${t.task_id}_e${k+1}`)}${e.items.map(i => radios(t, i, r)).join("")}${r ? scriptBox(e.turns) : ""}</div>`).join(""); },
 l2(t, p, r){ return `<div class="pane">${audioBox(t.task_id)}${t.items.map(i => `<div class="item"><span class="qn">${i.n}</span>${esc(i.sentence).replace(/\[\[\d+\]\]/, `<input data-tid="${t.task_id}" data-n="${i.n}" style="width:170px;padding:3px 6px;border:1.5px solid #94A3B8;border-radius:6px" autocomplete="off" spellcheck="false">`)}${r ? reviewBox(t,i) : ""}</div>`).join("")}${r ? scriptBox(t.turns) : ""}</div>`; },
 l3(t, p, r){ return `<div class="pane">${audioBox(t.task_id)}${t.items.map(i => radios(t, i, r)).join("")}${r ? scriptBox(t.turns) : ""}</div>`; },
 l4(t, p, r){ const task = (tk) => `<h3>${esc(tk.instruction)}</h3><div class="para">${Object.keys(tk.options).map(k => `<div><b>${k}</b> ${esc(tk.options[k])}</div>`).join("")}</div>${tk.items.map((i, k) => `<div class="item"><span class="qn">${i.n}</span>Speaker ${k+1} ${letterSelect(t,i,"ABCDEFGH".split(""),r,"Choose")}${r ? reviewBox(t,i) : ""}</div>`).join("")}`; return `<div class="pane">${t.theme_line ? `<p><i>${esc(t.theme_line)}</i></p>` : ""}${audioBox(t.task_id, "Play all five speakers")}${task(t.task1)}${task(t.task2)}${r ? scriptBox(t.speakers.flatMap(s => s.turns)) : ""}</div>`; },
 diag(t, p, r){ return `<div class="pane">${t.items.map(i => radios(t, i, r)).join("")}</div>`; }
};
function audioBox(id, label){ return `<div class="audio" data-audio="${id}"><button class="btn small play">${label || "Play recording"}</button><span class="left"></span><span class="st"></span></div>`; }
function scriptBox(turns){ return `<div class="script"><b>Recording script</b>${turns.map(x => `<p><b>${esc(x.speaker)}:</b> ${esc(x.text)}</p>`).join("")}</div>`; }
function wireAudio(t, review){
  document.querySelectorAll(".audio").forEach(box => {
    const id = box.dataset.audio, btn = box.querySelector(".play"), left = box.querySelector(".left"), st = box.querySelector(".st");
    const upd = () => { const n = 2 - (SES.plays[id] || 0); left.textContent = review ? "Replay as often as you like." : `Plays left: ${Math.max(n,0)}`; btn.disabled = !review && n <= 0 && !(curAudio && curAudio.id === id); };
    upd();
    btn.onclick = () => {
      if (curAudio && curAudio.id === id) { stopAudio(); upd(); return; }
      if (!review && (SES.plays[id] || 0) >= 2) return;
      stopAudio(); const a = new Audio(`audio/${id}.m4a`); curAudio = {id, a, box}; btn.textContent = "Stop";
      a.onended = () => { if (!review) SES.plays[id] = (SES.plays[id] || 0) + 1; stopAudio(); upd(); };
      a.onerror = () => { st.textContent = " Audio could not load. Check your connection."; stopAudio(); };
      a.play().catch(() => { st.textContent = " Tap play again."; stopAudio(); });
    };
  });
}
function stopAudio(){ if (curAudio){ curAudio.a.pause(); const b = curAudio.box.querySelector(".play"); if (b) b.textContent = b.dataset.l || (curAudio.id.startsWith("lp4") ? "Play all five speakers" : "Play recording"); curAudio = null; } }

// ---- submit and results ----
function submit(timeout){
  SES.submitted = true; clearInterval(timerId); stopAudio(); $("#submit-btn").hidden = true; collectDom();
  const rows = []; let got = 0, max = 0;
  SES.queue.forEach(t => { const p = PBY[t.part]; let g = 0, m = 0; itemList(t).forEach(i => { const r = grade(t, i, getAns(t.task_id, i.n)); g += r.got; m += r.max; }); rows.push({p, g, m, t}); got += g; max += m;
    if (SES.mode === "part" || SES.mode === "full") { const d = S.done[t.part] = S.done[t.part] || []; if (!d.includes(t.task_id)) d.push(t.task_id); } });
  S.history.push({when: new Date().toLocaleString("en-GB",{dateStyle:"short",timeStyle:"short"}), what: SES.mode === "full" ? (SES.paper === "rue" ? "Full Reading and Use of English" : "Full Listening") : rows[0].p.label, got, max}); save();
  if (SES.mode === "part"){ SES.idx = 0; render(); $("#main").insertAdjacentHTML("afterbegin", summary(rows, got, max)); return; }
  results(rows, got, max, timeout);
}
function collectDom(){ document.querySelectorAll("[data-tid]").forEach(el => { if (el.type === "radio" && !el.checked) return; (SES.ans[el.dataset.tid] = SES.ans[el.dataset.tid] || {})[el.dataset.n] = el.value; }); }
function signal(pct){ return pct >= 75 ? "Strong practice performance at this C2 task level." : pct >= 60 ? "Developing C2 performance. Review the traps below and retry." : "Keep practising this part before a full sitting."; }
function summary(rows, got, max){ const pct = Math.round(100*got/max); return `<div class="hero"><div class="big">${got} / ${max} marks (${pct}%)</div><p>${signal(pct)} <span class="note">Unofficial practice signal, not a Cambridge score.</span></p></div>`; }
function results(rows, got, max, timeout){
  const pct = Math.round(100*got/max), paper = SES.paper === "rue" ? "Reading and Use of English" : "Listening";
  $("#bar-mid").textContent = "Results";
  $("#main").innerHTML = `<div class="hero"><h2>${paper} results</h2>${timeout ? "<p><b>Time was up and your answers were submitted.</b></p>" : ""}<div class="big">${got} / ${max} marks (${pct}%)</div><p>${signal(pct)}</p>
  <p class="note">This is an unofficial practice signal built from the marks per item in the Cambridge handbook. C2 Proficiency results are reported on the Cambridge English Scale, and the book explains how to read that scale.</p>
  <table class="res"><tr><th>Part</th><th>Marks</th></tr>${rows.map(r => `<tr><td>${esc(r.p.label)}: ${esc(r.p.name)}</td><td>${r.g} / ${r.m}</td></tr>`).join("")}</table>
  <div class="row"><button class="btn primary" id="rv">Review every answer</button><button class="btn" id="hm">Home</button></div></div>`;
  $("#rv").onclick = () => { SES.idx = 0; render(); }; $("#hm").onclick = home;
}
if (!$("#app").hidden) home();
