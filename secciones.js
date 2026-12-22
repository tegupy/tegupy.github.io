/* ============ tegu · secciones opcionales y formularios más cortos ============
   Activos y Facturas se prenden en Personalizar (por defecto, solo si ya tenés datos).
   En Tarjetas quedan a la vista los datos básicos; el resto va en "Más datos". */
(function(){
/* ---------- Tarjetas: datos básicos a la vista ---------- */
const BASIC=['LIMITE_CREDITO','DIA_CIERRE','DIA_VENCIMIENTO','FECHA_EXTRACTO','DEUDA_EXTRACTO'];
(function(){
  const box=$('tcFields');if(!box)return;
  const more=h('details',{class:'tc-more'},h('summary',null,'Más datos (tasas, pago mínimo, intereses…)'));
  const wrap=h('div',{class:'tc-more-body'});more.append(wrap);
  [...box.querySelectorAll('[id^="tc_"]')].forEach(inp=>{const key=inp.id.slice(3),f=inp.closest('.field');if(f&&!BASIC.includes(key))wrap.append(f);});
  if(wrap.children.length)box.append(more);
})();

/* ---------- Secciones opcionales ---------- */
const DEFS=[['facturas','Facturas','Para quien factura con RUC: IVA y facturas emitidas y recibidas.'],['activos','Activos','Tus bienes (auto, moto, equipos) y cuánto valen hoy.']];
function saved(){
  if(!demo&&typeof teguProfile!=='undefined'&&teguProfile&&teguProfile.settings&&teguProfile.settings.secciones)return teguProfile.settings.secciones;
  try{return JSON.parse(store.get('tegu_secciones')||'{}')||{};}catch(e){return {};}
}
function state(){
  const s=saved();
  return {
    facturas:typeof s.facturas==='boolean'?s.facturas:((S.invoices||[]).length>0||!!(prefs&&prefs.ruc)),
    activos:typeof s.activos==='boolean'?s.activos:((S.assets||[]).length>0)
  };
}
async function save(key,val){
  const next={...saved(),[key]:val};
  store.set('tegu_secciones',JSON.stringify(next));
  if(!demo&&typeof sb!=='undefined'&&sb&&typeof teguUser!=='undefined'&&teguUser&&teguProfile){
    try{const settings={...(teguProfile.settings||{}),secciones:next};await q(sb.from('profiles').update({settings}).eq('id',teguUser.id));teguProfile.settings=settings;}
    catch(e){toast(e.message,true);}
  }
}
function apply(){
  const st=state();
  document.querySelectorAll('.sidebar .nav-item[data-page="invoices"], .tile[data-goto="invoices"]').forEach(e=>e.hidden=!st.facturas);
  document.querySelectorAll('#page-tc .subnav, #page-assets .subnav').forEach(e=>e.hidden=!st.activos);
  const pat=st.activos?'Patrimonio':'Tarjetas';
  document.querySelectorAll('.sidebar .nav-item[data-page="tc"] .lbl, .tile[data-goto="tc"] b').forEach(e=>e.textContent=pat);
  const nav=document.querySelector('.sidebar .nav-item[data-page="tc"]');if(nav)nav.title=pat;
}
window.teguSecciones=state;

/* Tarjeta en Personalizar */
const grid=document.querySelector('#page-customize .grid');
const card=h('div',{class:'card'},h('h2',null,'Secciones'),h('p',{class:'hint',style:'margin-top:4px'},'Prendé solo lo que usás. Se guarda en tu cuenta.'),h('div',{id:'secList'}));
if(grid)grid.append(card);
function renderList(){
  const st=state(),el=$('secList');if(!el)return;el.replaceChildren();
  DEFS.forEach(([key,label,hint])=>{const id='sec_'+key,chk=h('input',{type:'checkbox',id,class:'switch'});chk.checked=st[key];
    chk.onchange=async()=>{await save(key,chk.checked);apply();toast(label+(chk.checked?' visible':' oculto'));};
    el.append(h('label',{class:'sec-row',for:id},h('span',null,h('b',null,label),h('small',null,hint)),chk));});
}

/* Enganches: cada vez que se dibuja o se cambia de página */
const ra=renderAll;renderAll=function(){ra.apply(this,arguments);apply();};
const rc=RENDERERS.customize;RENDERERS.customize=function(){rc();renderList();};
const g0=go;window.go=go=function(p){g0(p);apply();if(p==='customize')renderList();};
apply();
})();
