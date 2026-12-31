{

const EIGENAAR='daan.woerdman@gmail.com';
const DEF={wage:0,tax:0,rest:'Sparen',pots:[
 {n:'Vakantie Anna',a:100,s:0},{n:'Vakantie jongens',a:100,s:0},{n:'Peaks',a:100,s:0},{n:'Andere vakanties',a:0,s:0},
 {n:'Abonnementen',a:75,s:0},{n:'Ziekte',a:50,s:0},{n:'Verzekeringen',a:50,s:0},{n:'Uitgeven',a:100,s:0},
 {n:'Kleding',a:50,s:0},{n:'School',a:75,s:0},{n:'Sparen',a:100,s:0}],shifts:[]};
const $=id=>document.getElementById(id);
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(String(v??'').replace(',','.'));return isFinite(n)?n:0};
const eur=new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'});
const E=n=>eur.format(n);
const hrs=n=>n.toLocaleString('nl-NL',{maximumFractionDigits:2});
const dec=n=>String(n).replace('.',',');
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())};

function cleanDone(d){
  const out={};if(!d||typeof d!=='object')return out;
  for(const m of Object.keys(d))if(/^\d{4}-\d{2}$/.test(m)&&d[m]&&typeof d[m]==='object'){out[m]={};for(const n of Object.keys(d[m]))if(d[m][n]===true)out[m][String(n).slice(0,40)]=true}
  return out;
}
function clean(o){
  o=o&&typeof o==='object'?o:{};
  const pots=Array.isArray(o.pots)?o.pots.map(p=>({n:String(p&&p.n||'Potje').slice(0,40),a:num(p&&p.a),s:num(p&&p.s),p:[1,2,3].includes(p&&p.p)?p.p:2})):DEF.pots.map(p=>({...p,p:2}));
  const shifts=Array.isArray(o.shifts)?o.shifts.filter(s=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s.d)).map(s=>({id:String(s.id||Math.random().toString(36).slice(2)),d:s.d,h:num(s.h),...(/^\d{2}:\d{2}$/.test(s.van)&&/^\d{2}:\d{2}$/.test(s.tot)?{van:s.van,tot:s.tot,pz:Math.max(0,Math.round(num(s.pz)))}:{})})):[];
  return {wage:num(o.wage),tax:num(o.tax),payDay:Math.min(31,Math.max(0,Math.round(num(o.payDay)))),cutoff:o.cutoff==null?20:Math.min(31,Math.max(1,Math.round(num(o.cutoff))||20)),theme:['light','dark'].includes(o.theme)?o.theme:'auto',rest:String(o.rest||'Sparen'),pots,shifts,done:cleanDone(o.done)};
}
const CK='uren-potjes-v1';
let S=clean(null),cur=today().slice(0,7);

/* opslaan: lokaal direct, in je account na een korte pauze */
let syncT=null;
function save(){
  try{localStorage.setItem(CK,JSON.stringify(S))}catch(e){}
  $('status').textContent='Opslaan...';
  clearTimeout(syncT);
  syncT=setTimeout(async()=>{await bewaarAccountData('uren',S);$('status').textContent='Opgeslagen in je account'},800);
}
/* rekenen */
const net=()=>S.wage*(1-Math.min(Math.max(S.tax,0),100)/100);
/* uitbetaling: vaste dag in de maand, ook in het weekend */
const ds=(y,m,d)=>{const t=new Date(y,m,d);return t.getFullYear()+'-'+pad(t.getMonth()+1)+'-'+pad(t.getDate())};
const lastDay=(y,mo)=>new Date(y,mo,0).getDate();
function payDate(m){
  if(!S.payDay)return null;
  const[y,mo]=m.split('-').map(Number);
  return ds(y,mo-1,Math.min(S.payDay,lastDay(y,mo)));
}
/* periode van maand m: dag na de grens vorige maand t/m de grens deze maand (grens 20: 21 nov t/m 20 dec) */
function period(m){
  const[y,mo]=m.split('-').map(Number);
  const pm=mo===1?[y-1,12]:[y,mo-1];
  return {from:ds(pm[0],pm[1]-1,Math.min(S.cutoff,lastDay(pm[0],pm[1]))+1),to:ds(y,mo-1,Math.min(S.cutoff,lastDay(y,mo)))};
}
/* bij welke maand hoort een datum */
function periodKey(d){
  const[y,mo,da]=d.split('-').map(Number);
  if(da>Math.min(S.cutoff,lastDay(y,mo))){const t=new Date(y,mo,1);return t.getFullYear()+'-'+pad(t.getMonth()+1)}
  return d.slice(0,7);
}
const monthShifts=m=>{const P=period(m);return S.shifts.filter(s=>s.d>=P.from&&s.d<=P.to)};
const earnOf=m=>monthShifts(m).reduce((t,s)=>t+s.h,0)*net();
/* verdelen: eerst voorrang 1 helemaal vullen, dan 2, dan 3; binnen een niveau naar verhouding */
const PRIO={1:'Eerst',2:'Daarna',3:'Als laatste'};
function alloc(m){
  const earn=earnOf(m),need=S.pots.reduce((t,p)=>t+Math.max(p.a,0),0);
  const out=S.pots.map(p=>({n:p.n,v:0}));
  let over=Math.max(earn,0);
  for(const lv of [1,2,3]){
    const idx=S.pots.map((p,i)=>i).filter(i=>S.pots[i].p===lv),nl=idx.reduce((t,i)=>t+Math.max(S.pots[i].a,0),0);
    if(!nl)continue;
    const f=Math.max(0,Math.min(1,over/nl));
    idx.forEach(i=>out[i].v=Math.max(S.pots[i].a,0)*f);
    over=Math.max(0,over-nl*f);if(over<0.005)over=0;
  }
  const rest=earn-need;
  if(rest>0){const ri=S.pots.findIndex(p=>p.n===S.rest);if(ri>=0)out[ri].v+=rest}
  return {out,earn,need,rest:earn<=0?-need:rest};
}
function mlabel(m){const[y,mo]=m.split('-').map(Number);return new Date(y,mo-1,1).toLocaleDateString('nl-NL',{month:'long',year:'numeric'})}
function shiftM(m,d){const[y,mo]=m.split('-').map(Number);const t=new Date(y,mo-1+d,1);return t.getFullYear()+'-'+pad(t.getMonth()+1)}

/* tekenen */
function render(){
  const ms=monthShifts(cur).sort((a,b)=>b.d.localeCompare(a.d));
  const h=ms.reduce((t,s)=>t+s.h,0),A=alloc(cur);
  $('mlabel').textContent=mlabel(cur);
  $('earn').textContent=E(A.earn);
  const P=period(cur),kort=d=>new Date(d+'T12:00').toLocaleDateString('nl-NL',{day:'numeric',month:'short'});
  $('earnsub').textContent=S.wage>0?`${hrs(h)} uur · ${kort(P.from)} t/m ${kort(P.to)}`:'Stel je uurloon in';
  $('krl').textContent=A.rest<0?'Tekort':'Over';
  $('kr').textContent=E(Math.abs(A.rest));
  /* hoeveel uur nog nodig om het tekort weg te werken, afgerond op een half uur */
  const nodig=A.rest<0&&net()>0?Math.ceil(-A.rest/net()*2)/2:0;
  $('krh').textContent=nodig?`nog ${hrs(nodig)} uur werken`:'';
  $('krh').hidden=!nodig;
  $('chip').classList.toggle('neg',A.rest<0);
  $('nowage').hidden=S.wage>0;
  $('shh').textContent=`Diensten ${kort(P.from)} t/m ${kort(P.to)}`;
  $('shifts').innerHTML=ms.length?ms.map(s=>{
    const dt=new Date(s.d+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
    return `<li><span>${esc(dt)}${s.van?`<small class="tijd">${esc(s.van)} tot ${esc(s.tot)}${s.pz?` · ${s.pz} min pauze`:''}</small>`:''}</span><span class="num mute">${hrs(s.h)} u</span><b class="num">${E(s.h*net())}</b><button class="x" data-del="${esc(s.id)}" aria-label="Verwijder dienst ${esc(dt)}">×</button></li>`}).join('')
    :'<li class="empty" style="display:block">Nog geen uren in deze maand.</li>';
  /* elke balk laat zien hoe vol dat potje is ten opzichte van zijn bedrag per maand */
  const potHtml=i=>{const o=A.out[i];
    const doel=Math.max(S.pots[i].a,0),isRest=S.pots[i].n===S.rest&&A.rest>0,extra=isRest?A.rest:0;
    const basis=o.v-extra,pct=doel>0?Math.min(100,basis/doel*100):(o.v>0?100:0),vol=doel>0&&basis>=doel-0.005;
    return `<div class="pot${vol?' vol':''}${isRest?' rest':''}"><div class="pr"><span>${esc(o.n)}</span><span class="num">${E(o.v)} <small class="mute">van ${E(doel)}</small></span></div><div class="track"><i style="width:${pct.toFixed(1)}%"></i></div>${isRest?`<small class="mute">+ ${esc(E(extra))} rest erbij</small>`:''}</div>`};
  const lvls=[1,2,3].filter(lv=>S.pots.some(p=>p.p===lv));
  $('alloc').innerHTML=lvls.map(lv=>{const idx=S.pots.map((p,i)=>i).filter(i=>S.pots[i].p===lv);
    return `${lvls.length>1?`<h3 class="lvl"><span class="pb p${lv}">${lv}</span>${PRIO[lv]}</h3>`:''}<div class="lvlgrid">${idx.map(potHtml).join('')}</div>`}).join('');
  renderChecks(A);
  $('allocnote').innerHTML=A.earn<=0?(nodig?`Je hebt nog niets verdiend deze maand. Voor al je potjes (${esc(E(A.need))}) moet je nog <b>${esc(hrs(nodig))} uur</b> werken.`:'Voeg uren toe om te zien hoe je geld verdeeld wordt.')
    :A.rest<0?`<span class="warn">Je komt ${esc(E(-A.rest))} tekort</span> voor je vaste bedragen (${esc(E(A.need))}). Dat is nog <b>${esc(hrs(nodig))} uur</b> werken. ${lvls.length>1?'De potjes met voorrang 1 worden eerst gevuld.':`Nu krijgt elk potje ${Math.round(A.earn/A.need*100)}% van zijn bedrag.`}`
    :`Vaste bedragen samen ${esc(E(A.need))}. De rest van ${esc(E(A.rest))} gaat naar ${esc(S.rest)}.`;
  const months=[...new Set(S.shifts.map(s=>periodKey(s.d)))].filter(m=>m<=cur);
  const tot=S.pots.map(p=>p.s);
  months.forEach(m=>alloc(m).out.forEach((o,i)=>tot[i]+=o.v));
  $('saldotot').textContent=E(tot.reduce((a,b)=>a+b,0));
  $('saldom').textContent=mlabel(cur);
  $('saldo').innerHTML=S.pots.map((p,i)=>`<div class="pot"><div class="pr"><span>${esc(p.n)}</span><b class="num">${E(tot[i])}</b></div></div>`).join('');
  $('ptot').textContent=E(S.pots.reduce((t,p)=>t+Math.max(p.a,0),0))+' per maand';
  renderCal();preview();renderSettings();applyTheme();
}
function renderCal(){
  const P=period(cur),pd=payDate(cur),pays=[payDate(shiftM(cur,-1)),pd,payDate(shiftM(cur,1))],td=today(),sel=$('fd').value,per={};
  monthShifts(cur).forEach(s=>per[s.d]=(per[s.d]||0)+s.h);
  const start=new Date(P.from+'T12:00'),end=new Date(P.to+'T12:00');
  let html='';
  for(let i=0;i<(start.getDay()+6)%7;i++)html+='<button class="leeg" tabindex="-1" aria-hidden="true"></button>';
  for(const d=new Date(start);d<=end;d.setDate(d.getDate()+1)){
    const day=ds(d.getFullYear(),d.getMonth(),d.getDate()),h=per[day],vorig=day.slice(0,7)!==cur;
    const c=[h?'uren':'',pays.includes(day)?'pay':'',day===td?'vandaag':'',day===sel?'gekozen':'',vorig?'vorig':''].join(' ');
    const lab=d.toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long'})+(h?', '+hrs(h)+' uur':'')+(pays.includes(day)?', uitbetaling':'');
    const nr=day===P.from?`${d.getDate()} <em>${d.toLocaleDateString('nl-NL',{month:'short'}).replace('.','')}</em>`:d.getDate();
    html+=`<button type="button" class="${c}" data-day="${day}" aria-label="${esc(lab)}" aria-pressed="${day===sel}"><span>${nr}</span>${h?`<small>${hrs(h)}u</small>`:''}</button>`;
  }
  $('cal').innerHTML=html;
  $('addh').textContent=sel?'Uren op '+new Date(sel+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'}):'Uren invoeren';
  if(!pd){$('paynote').innerHTML='<span class="mute">Stel je uitbetaaldag in bij Instellingen.</span>';return}
  const pdl=new Date(pd+'T12:00').toLocaleDateString('nl-NL',{weekday:'short',day:'numeric',month:'short'});
  $('paynote').innerHTML=`<span>Uitbetaling ${esc(pdl)}</span><b>${esc(E(earnOf(cur)))}</b>`;
}
/* afvinklijst: wat je deze maand naar je bank overmaakt */
function renderChecks(A){
  const done=S.done[cur]||{};
  const rows=S.pots.map((p,i)=>({n:p.n,v:A.out[i].v,p:p.p})).filter(r=>r.v>0.004).sort((a,b)=>a.p-b.p);
  if(!rows.length){
    $('checks').innerHTML='<li class="empty">Nog niets om over te maken deze maand.</li>';
    $('ovtel').textContent='';$('ovsum').textContent='';$('ovbar').style.width='0%';$('ovall').hidden=true;return;
  }
  const klaar=rows.filter(r=>done[r.n]),tot=rows.reduce((t,r)=>t+r.v,0),gedaan=klaar.reduce((t,r)=>t+r.v,0);
  $('ovtel').textContent=`${klaar.length} van ${rows.length}`;
  $('ovbar').style.width=(tot?gedaan/tot*100:0).toFixed(1)+'%';
  $('ovsum').innerHTML=klaar.length===rows.length?`<b class="ok">Alles overgemaakt</b> <span class="mute">${esc(E(tot))}</span>`:`<span>${esc(E(gedaan))} <span class="mute">van ${esc(E(tot))} overgemaakt</span></span><span class="mute">nog ${esc(E(tot-gedaan))}</span>`;
  $('checks').innerHTML=rows.map(r=>`<li><label class="chk${done[r.n]?' af':''}"><input type="checkbox" data-done="${esc(r.n)}"${done[r.n]?' checked':''}><span class="box" aria-hidden="true"></span><span class="nm">${esc(r.n)}</span><b class="num">${E(r.v)}</b></label></li>`).join('');
  $('ovall').hidden=false;
  $('ovall').textContent=klaar.length===rows.length?'Alles weer uitvinken':'Alles afvinken';
  $('ovall').dataset.alles=klaar.length===rows.length?'1':'';
}
/* begin en eind: uren uitrekenen, ook als je over middernacht werkt */
const minuten=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(t||'');return m?+m[1]*60+ +m[2]:null};
function tijdUren(){
  const a=minuten($('fvan').value),b=minuten($('ftot').value);
  if(a==null||b==null)return null;
  let duur=b-a;if(duur<=0)duur+=1440;
  duur-=Math.max(0,Math.round(num($('fpauze').value)));
  return duur>0?Math.round(duur/60*100)/100:0;
}
let modus='uren';
try{if(localStorage.getItem('uren-invoer')==='tijd')modus='tijd'}catch(e){}
function zetModus(m){
  modus=m;try{localStorage.setItem('uren-invoer',m)}catch(e){}
  document.querySelectorAll('[data-modus]').forEach(b=>b.setAttribute('aria-checked',b.dataset.modus===m));
  document.querySelectorAll('.m-uren').forEach(el=>el.hidden=m!=='uren');
  document.querySelectorAll('.m-tijd').forEach(el=>el.hidden=m!=='tijd');
  $('addf').querySelector('.row2').classList.toggle('een',m==='tijd');
  if(m==='tijd')tijdNaarUren();
  preview();
}
function tijdNaarUren(){
  const h=tijdUren(),a=$('fvan').value,b=$('ftot').value;
  if(h==null){$('tijdsom').innerHTML='<span class="mute">Vul je begin- en eindtijd in.</span>';return}
  $('fh').value=dec(h);
  const nacht=minuten(b)<=minuten(a);
  $('tijdsom').innerHTML=`<span class="mute">${esc(a)} tot ${esc(b)}${nacht?' (tot de volgende dag)':''}</span><b>${esc(hrs(h))} uur</b>`;
}
['fvan','ftot','fpauze'].forEach(id=>$(id).addEventListener('input',()=>{tijdNaarUren();preview()}));
$('modus').addEventListener('click',e=>{const b=e.target.closest('[data-modus]');if(b)zetModus(b.dataset.modus)});
function preview(){const h=num($('fh').value);$('fprev').textContent=E(h*net());[...$('quick').children].forEach(b=>b.classList.toggle('on',num(b.textContent)===h))}
function renderSettings(){
  const a=document.activeElement;
  if(a&&a.tagName==='INPUT'&&a.closest('[data-tab=instellingen]'))return;
  $('wage').value=S.wage?dec(S.wage):'';
  $('tax').value=S.tax?dec(S.tax):'';
  $('payday').value=S.payDay||'';
  $('cutoff').value=S.cutoff;
  $('rest').innerHTML=S.pots.map(p=>`<option${p.n===S.rest?' selected':''}>${esc(p.n)}</option>`).join('');
  $('peds').innerHTML=S.pots.map((p,i)=>`<div class="prow"><input data-i="${i}" data-k="n" value="${esc(p.n)}" aria-label="Naam potje"><button type="button" class="pb p${p.p}" data-prio="${i}" aria-label="Voorrang ${p.p} voor ${esc(p.n)}, tik om te wijzigen" title="${PRIO[p.p]}">${p.p}</button><input data-i="${i}" data-k="a" inputmode="decimal" value="${esc(dec(p.a))}" aria-label="Per maand ${esc(p.n)}"><input data-i="${i}" data-k="s" inputmode="decimal" value="${esc(dec(p.s))}" aria-label="Startsaldo ${esc(p.n)}"><button class="x" type="button" data-rm="${i}" aria-label="Verwijder ${esc(p.n)}">×</button></div>`).join('');
}

/* weergave: licht, donker of automatisch */
function applyTheme(){
  const t=S.theme,r=document.documentElement;
  if(t==='light'||t==='dark')r.dataset.theme=t;else delete r.dataset.theme;
  try{localStorage.setItem('uren-thema',t)}catch(e){}
  document.querySelectorAll('[data-thema]').forEach(b=>b.setAttribute('aria-checked',b.dataset.thema===t));
}
$('thema').addEventListener('click',e=>{const b=e.target.closest('[data-thema]');if(!b)return;S.theme=b.dataset.thema;applyTheme();save()});

/* menu op de computer in- en uitklappen */
function zetMenu(klein){
  document.documentElement.classList.toggle('menu-klein',klein);
  $('inklap').setAttribute('aria-expanded',!klein);
  $('inklap').setAttribute('aria-label',klein?'Menu uitklappen':'Menu inklappen');
  $('inklap').title=klein?'Menu uitklappen':'Menu inklappen';
}
zetMenu(document.documentElement.classList.contains('menu-klein'));
$('inklap').addEventListener('click',()=>{
  const klein=!document.documentElement.classList.contains('menu-klein');
  zetMenu(klein);try{localStorage.setItem('uren-menu',klein?'klein':'groot')}catch(e){}
});

/* tabs */
function go(t){
  document.querySelectorAll('[data-tab]').forEach(s=>s.classList.toggle('hidden',s.dataset.tab!==t));
  document.querySelectorAll('[data-go]').forEach(b=>b.setAttribute('aria-selected',b.dataset.go===t));
  window.scrollTo(0,0);
}
document.querySelector('nav.tabs').addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)go(b.dataset.go)});

/* toast */
let undoState=null,tt=null;
function toast(msg,prev){undoState=prev;$('undo').style.display=prev?'':'none';$('toastt').textContent=msg;$('toast').style.display='flex';clearTimeout(tt);tt=setTimeout(()=>{$('toast').style.display='none';undoState=null},5000)}
$('undo').addEventListener('click',()=>{if(undoState){S=undoState;undoState=null;save();render()}$('toast').style.display='none'});
const snap=()=>JSON.parse(JSON.stringify(S));

/* invoer */
$('fd').value=today();
$('prev').addEventListener('click',()=>{cur=shiftM(cur,-1);render()});
$('next').addEventListener('click',()=>{cur=shiftM(cur,1);render()});
document.querySelectorAll('[data-step]').forEach(b=>b.addEventListener('click',()=>{const v=Math.min(24,Math.max(0,num($('fh').value)+num(b.dataset.step)));$('fh').value=dec(v);preview()}));
$('quick').addEventListener('click',e=>{if(e.target.tagName==='BUTTON'){$('fh').value=e.target.textContent;preview()}});
$('fh').addEventListener('input',preview);
$('fd').addEventListener('change',()=>{const d=$('fd').value;if(d)cur=periodKey(d);render()});
$('cal').addEventListener('click',e=>{
  const b=e.target.closest('[data-day]');if(!b)return;
  $('fd').value=b.dataset.day;renderCal();
  $('addcard').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});
});
$('payday').addEventListener('input',e=>{S.payDay=Math.min(31,Math.max(0,Math.round(num(e.target.value))));save();render()});
$('cutoff').addEventListener('input',e=>{const v=Math.round(num(e.target.value));if(v>=1&&v<=31){S.cutoff=v;save();render()}});
$('addf').addEventListener('submit',e=>{
  e.preventDefault();
  const d=$('fd').value;
  let h=num($('fh').value),extra={};
  if(modus==='tijd'){
    const t=tijdUren();
    if(t==null||t<=0){($('fvan').value?$('ftot'):$('fvan')).focus();return}
    h=t;extra={van:$('fvan').value,tot:$('ftot').value,pz:Math.max(0,Math.round(num($('fpauze').value)))};
  }
  if(!d||h<=0||h>24){$('fh').focus();return}
  S.shifts.push({id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),d,h,...extra});
  cur=periodKey(d);save();render();toast(`${hrs(h)} uur toegevoegd`,null);
});
$('shifts').addEventListener('click',e=>{
  const id=e.target.closest('[data-del]')?.dataset.del;if(!id)return;
  const prev=snap();S.shifts=S.shifts.filter(s=>s.id!==id);save();render();toast('Dienst verwijderd',prev);
});
$('wage').addEventListener('input',e=>{S.wage=num(e.target.value);save();render()});
$('tax').addEventListener('input',e=>{S.tax=num(e.target.value);save();render()});
$('rest').addEventListener('change',e=>{S.rest=e.target.value;save();render()});
$('peds').addEventListener('input',e=>{
  const t=e.target,i=+t.dataset.i,k=t.dataset.k;if(!S.pots[i]||!k)return;
  if(k==='n'){const old=S.pots[i].n,nw=t.value.slice(0,40);S.pots[i].n=nw;if(S.rest===old)S.rest=nw;for(const m of Object.values(S.done))if(m[old]){delete m[old];m[nw]=true}}
  else S.pots[i][k]=num(t.value);
  save();render();
});
$('peds').addEventListener('click',e=>{
  const pr=e.target.closest('[data-prio]');
  if(pr){const p=S.pots[+pr.dataset.prio];p.p=p.p%3+1;save();render();$('peds').querySelector(`[data-prio="${pr.dataset.prio}"]`)?.focus();return}
  const b=e.target.closest('[data-rm]');if(!b)return;
  const prev=snap(),i=+b.dataset.rm,n=S.pots[i].n;S.pots.splice(i,1);
  if(S.rest===n)S.rest=S.pots[0]?.n||'';save();render();toast(n+' verwijderd',prev);
});
$('addpot').addEventListener('click',()=>{S.pots.push({n:'Nieuw potje',a:0,s:0,p:2});save();render()});
document.querySelector('[data-tab=instellingen]').addEventListener('focusout',()=>setTimeout(renderSettings,0));

$('checks').addEventListener('change',e=>{
  const n=e.target.dataset.done;if(n==null)return;
  const d=S.done[cur]=S.done[cur]||{};
  if(e.target.checked)d[n]=true;else delete d[n];
  save();render();
});
$('ovall').addEventListener('click',()=>{
  const A=alloc(cur),d=S.done[cur]=S.done[cur]||{};
  if($('ovall').dataset.alles){for(const k of Object.keys(d))delete d[k]}
  else S.pots.forEach((p,i)=>{if(A.out[i].v>0.004)d[p.n]=true});
  save();render();
});

/* toegang en starten */
async function start(){
  // getUser vraagt het aan Supabase zelf, dus een nagemaakte sessie in de browser werkt niet
  const {data:{user}}=await sb.auth.getUser();
  const mail=(user?.email||'').toLowerCase();
  if(mail!==EIGENAAR){location.replace('../#account');return}
  document.documentElement.classList.remove('gesloten');
  try{const r=localStorage.getItem(CK);if(r)S=clean(JSON.parse(r))}catch(e){}
  cur=periodKey(today());render();
  const online=await laadAccountData('uren');
  if(online){S=clean(online);cur=periodKey(today());try{localStorage.setItem(CK,JSON.stringify(S))}catch(e){}render();$('status').textContent='Opgeslagen in je account'}
  else if(S.shifts.length||S.wage){await bewaarAccountData('uren',S);$('status').textContent='Opgeslagen in je account'}
  if(!S.wage)go('instellingen');
}
zetModus(modus);
start();
}
