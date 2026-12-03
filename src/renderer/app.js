const $ = (s) => document.querySelector(s);
const chat = $("#chat"), view = $("#view"), input = $("#input"), composer = $("#composer"), sendBtn = $("#send");
const modal = $("#modal"), statusEl = $("#status"), modelNameEl = $("#modelName");
const provMenu = $("#provMenu"), provSel = $("#provSel");

let cfg = { active: 0, system: "", providers: [], jobs: [] };
let editIdx = 0, current = "capabilities";
let messages = [];
let streaming = false, curBody = null, curTurn = null, acc = "", t0 = 0;

/* ---------- persisted local state (usage / artifacts / activity) ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem("mx_" + k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem("mx_" + k, JSON.stringify(v)); } catch {} };
const state = {
  usage: load("usage", { requests: 0, tokens: 0, byProv: {} }),
  artifacts: load("artifacts", []),
  activity: load("activity", [])
};

/* ---------- providers ---------- */
function active() { return (cfg.providers && cfg.providers[cfg.active]) || {}; }
function shortModel(m) { return m ? m.split("/").pop() : "no model"; }
function esc(s){ return (s==null?"":String(s)).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;"); }
function timeStr(ts){ const d=new Date(ts); return d.toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}); }

async function loadConfig() {
  cfg = await window.mythicals.getConfig();
  if (!Array.isArray(cfg.providers)) cfg.providers = [];
  if (typeof cfg.active !== "number") cfg.active = 0;
  if (!Array.isArray(cfg.jobs)) cfg.jobs = [];
  buildProvSelect(); fillProviderFields(cfg.active); $("#system").value = cfg.system || "";
  refresh();
}
function persistCfg(){ return window.mythicals.setConfig(cfg); }
function refresh() {
  const p = active(), ready = !!p.baseUrl;
  statusEl.textContent = ready ? `Mythicals is ready · ${p.name || "provider"}` : "not configured — open settings";
  statusEl.classList.toggle("ok", ready);
  modelNameEl.textContent = shortModel(p.model);
}
function buildProvSelect() {
  provSel.innerHTML = "";
  cfg.providers.forEach((p, i) => { const o=document.createElement("option"); o.value=i; o.textContent=p.name||`Provider ${i+1}`; provSel.appendChild(o); });
  provSel.value = cfg.active;
}
function fillProviderFields(i) {
  editIdx = i; provSel.value = i; const p = cfg.providers[i] || {};
  $("#pName").value=p.name||""; $("#baseUrl").value=p.baseUrl||""; $("#apiKey").value=p.apiKey||""; $("#model").value=p.model||"";
}
provSel.addEventListener("change", () => fillProviderFields(+provSel.value));
$("#setBtn").onclick = () => { modal.hidden = false; };
$("#closeSet").onclick = () => { modal.hidden = true; };
document.addEventListener("keydown",(e)=>{ if(e.key==="Escape"){ modal.hidden=true; provMenu.hidden=true; } });
$("#saveSet").onclick = async () => {
  const p = cfg.providers[editIdx] || (cfg.providers[editIdx]={});
  p.name=$("#pName").value.trim()||`Provider ${editIdx+1}`; p.baseUrl=$("#baseUrl").value.trim();
  p.apiKey=$("#apiKey").value.trim(); p.model=$("#model").value.trim(); cfg.system=$("#system").value;
  await persistCfg(); buildProvSelect(); refresh();
  const h=$("#setHint"); h.textContent="Saved ✓"; h.classList.add("ok"); setTimeout(()=>{h.textContent="";},900);
};
$("#modelSel").onclick = (e) => {
  e.stopPropagation();
  if (!provMenu.hidden){ provMenu.hidden=true; return; }
  provMenu.innerHTML="";
  cfg.providers.forEach((p,i)=>{
    const row=document.createElement("div");
    row.className="pm"+(i===cfg.active?" on":"")+(p.baseUrl?"":" dis");
    row.innerHTML=`<svg class="i sm ck" viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg><span class="nm">${esc(p.name||"Provider")}</span><span class="md">${esc(shortModel(p.model))}</span>`;
    row.onclick=async()=>{ cfg.active=i; await persistCfg(); refresh(); provMenu.hidden=true; };
    provMenu.appendChild(row);
  });
  const ed=document.createElement("div"); ed.className="pm edit";
  ed.innerHTML=`<svg class="i sm" viewBox="0 0 24 24" style="opacity:.6"><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/></svg><span class="nm" style="color:var(--text3)">Edit providers…</span>`;
  ed.onclick=()=>{ provMenu.hidden=true; modal.hidden=false; }; provMenu.appendChild(ed);
  provMenu.hidden=false;
};
document.addEventListener("click",()=>{ provMenu.hidden=true; });
provMenu.addEventListener("click",(e)=>e.stopPropagation());

/* ---------- chat rendering ---------- */
function mdish(t){ let h=esc(t); h=h.replace(/```([\s\S]*?)```/g,(_,c)=>`<pre>${c.replace(/^\n/,"")}</pre>`); h=h.replace(/`([^`\n]+)`/g,(_,c)=>`<code>${c}</code>`); return h; }
function clearEmpty(){ const e=$("#empty"); if(e) e.remove(); }
function scrollDown(){ chat.scrollTop=chat.scrollHeight; }
function addTurn(role,text){
  clearEmpty();
  const el=document.createElement("div"); el.className="turn "+role;
  if(role==="user") el.innerHTML=`<div class="who">You</div><div class="body"></div>`;
  else el.innerHTML=`<div class="who"><span class="mdl">${esc(shortModel(active().model))}</span><span class="nm">Mythicals</span></div><div class="body"></div>`;
  el.querySelector(".body").textContent=text||""; chat.appendChild(el); scrollDown(); return el;
}
function newSessionItem(title){
  const list=$("#sessList"); document.querySelectorAll(".sess-item.on").forEach(x=>x.classList.remove("on"));
  const it=document.createElement("div"); it.className="sess-item on";
  it.innerHTML=`<span class="dot"></span><span class="t">${esc(title)}</span>`;
  it.onclick=()=>{ document.querySelectorAll(".sess-item.on").forEach(x=>x.classList.remove("on")); it.classList.add("on"); };
  list.prepend(it);
}

/* ---------- send / stream ---------- */
function send(text){
  if(streaming) return;
  const t=(text||"").trim(); if(!t) return;
  if(!active().baseUrl){ modal.hidden=false; return; }
  if(current!=="capabilities") setView("capabilities");
  if(messages.length===0) newSessionItem(t.slice(0,42));
  addTurn("user",t); messages.push({role:"user",content:t});
  state.activity.unshift({role:"user",text:t,ts:Date.now()}); trimActivity();
  curTurn=addTurn("ai",""); curBody=curTurn.querySelector(".body");
  const think=document.createElement("div"); think.className="thinking"; think.innerHTML=`<span class="sp"></span>Thinking…`; curBody.appendChild(think);
  streaming=true; sendBtn.disabled=true; acc=""; t0=performance.now();
  window.mythicals.sendChat(messages);
}
function trimActivity(){ if(state.activity.length>200) state.activity.length=200; save("activity",state.activity); }
window.mythicals.onChunk((d)=>{ if(!curBody)return; if(!acc)curBody.innerHTML=""; acc+=d; curBody.innerHTML=mdish(acc)+'<span class="cursor"></span>'; scrollDown(); });
window.mythicals.onDone(()=>{
  if(curBody){
    curBody.innerHTML=mdish(acc);
    const secs=Math.max(0.1,(performance.now()-t0)/1000), toks=Math.max(1,Math.round(acc.length/4));
    const st=document.createElement("div"); st.className="stats";
    st.innerHTML=`<span>${toks} tok · ${(toks/secs).toFixed(1)} tok/s · ${secs.toFixed(1)}s</span><span class="cp" title="Copy">copy</span>`;
    st.querySelector(".cp").onclick=()=>navigator.clipboard&&navigator.clipboard.writeText(acc);
    curTurn.appendChild(st);
    // track usage
    const pv=active().name||"provider";
    state.usage.requests++; state.usage.tokens+=toks; state.usage.byProv[pv]=(state.usage.byProv[pv]||0)+toks; save("usage",state.usage);
    // extract artifacts (code blocks)
    const blocks=[...acc.matchAll(/```([\w+-]*)\n?([\s\S]*?)```/g)];
    blocks.forEach(b=>{ state.artifacts.unshift({lang:b[1]||"text",code:b[2].trim(),ts:Date.now(),prov:pv}); });
    if(blocks.length){ if(state.artifacts.length>100) state.artifacts.length=100; save("artifacts",state.artifacts); }
    state.activity.unshift({role:"assistant",text:acc.slice(0,180),ts:Date.now(),toks}); trimActivity();
  }
  if(acc) messages.push({role:"assistant",content:acc});
  acc="";curBody=null;curTurn=null;streaming=false;sendBtn.disabled=false;input.focus();
});
window.mythicals.onError((msg)=>{ if(curBody)curBody.innerHTML=`<span style="color:var(--err)">⚠ ${esc(msg)}</span>`; acc="";curBody=null;curTurn=null;streaming=false;sendBtn.disabled=false; });

/* ---------- views (router) ---------- */
function setView(v){
  current=v;
  document.querySelectorAll(".side-nav a").forEach(a=>a.classList.toggle("on",a.getAttribute("data-v")===v));
  const isChat = v==="capabilities";
  chat.style.display=isChat?"":"none";
  composer.style.display=isChat?"":"none";
  view.hidden=isChat;
  if(!isChat) renderView(v);
}
function viewShell(title,sub,body){
  return `<div class="vwrap"><div class="vhead"><h2>${esc(title)}</h2><p>${esc(sub)}</p></div>${body}</div>`;
}
function emptyBox(txt){ return `<div class="vempty">${esc(txt)}</div>`; }
function renderView(v){
  if(v==="activity"){
    const rows = state.activity.length ? state.activity.map(a=>`
      <div class="arow"><span class="at">${timeStr(a.ts)}</span><span class="aw ${a.role}">${a.role==="user"?"You":"Mythicals"}</span>
      <span class="ax">${esc(a.text||"")}</span>${a.toks?`<span class="atk">${a.toks} tok</span>`:""}</div>`).join("")
      : emptyBox("No activity yet. Start a chat and it logs here — real turns, timestamps, token counts.");
    view.innerHTML=viewShell("Activity","Every turn this app has run, newest first.",`<div class="alist">${rows}</div>`);
  }
  else if(v==="artifacts"){
    const cards = state.artifacts.length ? state.artifacts.map((a,i)=>`
      <div class="acard"><div class="ach"><span class="lang">${esc(a.lang)}</span><span class="am">${esc(a.prov)} · ${timeStr(a.ts)}</span>
      <button class="acopy" data-i="${i}">copy</button></div><pre>${esc(a.code.slice(0,1200))}${a.code.length>1200?"\n…":""}</pre></div>`).join("")
      : emptyBox("No artifacts yet. Code blocks the agent produces are collected here automatically.");
    view.innerHTML=viewShell("Artifacts","Code and files extracted from the agent’s replies.",`<div class="acards">${cards}</div>`);
    view.querySelectorAll(".acopy").forEach(b=>b.onclick=()=>{ const a=state.artifacts[+b.dataset.i]; navigator.clipboard&&navigator.clipboard.writeText(a.code); b.textContent="copied ✓"; setTimeout(()=>b.textContent="copy",1200); });
  }
  else if(v==="wallet"){
    const u=state.usage; const prov=Object.entries(u.byProv).sort((a,b)=>b[1]-a[1]);
    const rows=prov.length?prov.map(([n,t])=>`<div class="wrow"><span>${esc(n)}</span><span>${t.toLocaleString()} tok</span></div>`).join(""):emptyBox("No usage yet.");
    view.innerHTML=viewShell("Wallet","Real usage tracked on this machine. NVIDIA & local run free; your RunPod endpoint bills per second.",`
      <div class="wgrid">
        <div class="wcard"><div class="wn">${u.requests.toLocaleString()}</div><div class="wl">Requests</div></div>
        <div class="wcard"><div class="wn">${u.tokens.toLocaleString()}</div><div class="wl">Tokens generated</div></div>
        <div class="wcard"><div class="wn">${cfg.providers.length}</div><div class="wl">Providers</div></div>
      </div>
      <div class="vsub">By provider</div><div class="wlist">${rows}</div>
      <button class="vbtn ghost" id="wreset">Reset counters</button>`);
    $("#wreset").onclick=()=>{ state.usage={requests:0,tokens:0,byProv:{}}; save("usage",state.usage); renderView("wallet"); };
  }
  else if(v==="plugins"){
    const rows=cfg.providers.map((p,i)=>`<div class="prow"><span class="pn">${esc(p.name)}</span><span class="pm2">${esc(shortModel(p.model))}</span>
      ${i===cfg.active?'<span class="pbadge">active</span>':`<button class="vbtn sm" data-use="${i}">use</button>`}</div>`).join("");
    view.innerHTML=viewShell("Plugins & providers","Switch the model backend, or bring your own. Tool plugins (shell, browser, files) need the agent runtime — not enabled in this build.",`
      <div class="plist">${rows}</div>
      <button class="vbtn" id="popen">Open provider settings</button>`);
    $("#popen").onclick=()=>{ modal.hidden=false; };
    view.querySelectorAll("[data-use]").forEach(b=>b.onclick=async()=>{ cfg.active=+b.dataset.use; await persistCfg(); refresh(); renderView("plugins"); });
  }
  else if(v==="jobs"){
    const rows=cfg.jobs.length?cfg.jobs.map((j,i)=>`<div class="jrow"><div><div class="jn">${esc(j.name)}</div><div class="jp">${esc(j.prompt)}</div></div>
      <span class="jev">every ${j.everyMin}m</span><button class="vbtn sm" data-run="${i}">run</button><button class="vbtn sm ghost" data-del="${i}">del</button></div>`).join(""):emptyBox("No scheduled jobs. Create one — it runs on its interval while Mythicals is open.");
    view.innerHTML=viewShell("Scheduled jobs","Prompts that fire on a timer while the app is running. Stored locally.",`
      <div class="jform"><input id="jName" placeholder="Name (e.g. Daily digest)"/><input id="jPrompt" placeholder="Prompt to run"/>
      <input id="jEvery" type="number" min="1" value="60" title="minutes"/><button class="vbtn" id="jAdd">Add</button></div>
      <div class="jlist">${rows}</div>`);
    $("#jAdd").onclick=async()=>{ const n=$("#jName").value.trim(),p=$("#jPrompt").value.trim(),e=Math.max(1,+$("#jEvery").value||60);
      if(!n||!p)return; cfg.jobs.push({name:n,prompt:p,everyMin:e,lastRun:0}); await persistCfg(); renderView("jobs"); };
    view.querySelectorAll("[data-run]").forEach(b=>b.onclick=()=>{ const j=cfg.jobs[+b.dataset.run]; j.lastRun=Date.now(); persistCfg(); send(j.prompt); });
    view.querySelectorAll("[data-del]").forEach(b=>b.onclick=async()=>{ cfg.jobs.splice(+b.dataset.del,1); await persistCfg(); renderView("jobs"); });
  }
  else if(v==="messaging"){
    view.innerHTML=viewShell("Messaging","Connect a channel so the agent can reach you outside the app.",
      emptyBox("Not connected. Channel integrations (Telegram, email, webhooks) require the agent runtime and a bot token — not wired in this build. No placeholder data is shown on purpose."));
  }
  else view.innerHTML=viewShell(v,"","");
}

/* scheduler — fires jobs while app is open */
setInterval(()=>{
  if(streaming) return;
  const now=Date.now();
  for(const j of cfg.jobs){ if(now-(j.lastRun||0) >= j.everyMin*60000){ j.lastRun=now; persistCfg(); send(j.prompt); break; } }
}, 20000);

/* ---------- composer events ---------- */
composer.addEventListener("submit",(e)=>{ e.preventDefault(); const v=input.value; input.value=""; grow(); send(v); });
input.addEventListener("keydown",(e)=>{ if(e.key==="Enter"&&!e.shiftKey){ e.preventDefault(); composer.requestSubmit(); } });
input.addEventListener("input", grow);
function grow(){ input.style.height="auto"; input.style.height=Math.min(input.scrollHeight,170)+"px"; }
document.addEventListener("click",(e)=>{ const c=e.target.closest(".chip"); if(c) send(c.getAttribute("data-p")); });
function resetEmpty(){ messages=[]; setView("capabilities"); chat.innerHTML=`<div class="empty" id="empty"><div class="empty-art"></div><h1>Intelligence in motion.</h1><p>Your agent — its own cloud, its own wallet. Start a session.</p><div class="chips"><button class="chip" data-p="Find the bugs in calculator.py and fix them.">Find & fix bugs in a file</button><button class="chip" data-p="Write a Python script that watches a folder and backs up new files.">Watch a folder & back up</button><button class="chip" data-p="Explain how an agent with its own wallet pays for API calls.">How the wallet works</button><button class="chip" data-p="Summarize pros and cons of local vs hosted models.">Local vs hosted models</button></div></div>`; }
$("#newBtn").onclick = resetEmpty;
document.addEventListener("keydown",(e)=>{ if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="n"){ e.preventDefault(); resetEmpty(); } });
$("#sideNav").addEventListener("click",(e)=>{ const a=e.target.closest("a"); if(!a)return; setView(a.getAttribute("data-v")); });

loadConfig().then(()=>{ setView("capabilities"); input.focus(); });
