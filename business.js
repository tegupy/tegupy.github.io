/* ============ tegu · plan Business ============
   Negocio con dueño y empleados: caja del día, ventas, agenda de turnos,
   catálogo, clientes con fiado y equipo. Se adapta al rubro (barbería, ropa u otro).
   Datos: Supabase (schema_business.sql). En la demo usa datos de ejemplo en memoria. */
(function(){
const PY='America/Asuncion';
const ap=(el,...k)=>el.append(...k.filter(x=>x!=null&&x!==false));
const RUBROS={
  BARBERIA:{label:'Barbería o peluquería',short:'Barbería',icon:'scissors',agenda:true,tipo:'SERVICIO',items:'Servicios',item:'servicio',staff:'Barberos',person:'Barbero',variant:'',stock:false,hint:'Turnos, cortes y lo que cobra cada barbero.'},
  ROPA:{label:'Tienda de ropa',short:'Ropa',icon:'bag',agenda:false,tipo:'PRODUCTO',items:'Productos',item:'producto',staff:'Vendedores',person:'Vendedor',variant:'Talle y color',stock:true,hint:'Stock por talle y color, ventas y clientes que te deben.'},
  OTRO:{label:'Otro rubro',short:'Negocio',icon:'store',agenda:false,tipo:'PRODUCTO',items:'Productos y servicios',item:'ítem',staff:'Equipo',person:'Atendió',variant:'Variante',stock:true,hint:'Productos o servicios, caja diaria y clientes.'}
};
const METODOS=[['EFECTIVO','Efectivo'],['TRANSFERENCIA','Transferencia'],['TARJETA','Tarjeta'],['QR','QR'],['FIADO','Fiado']];
const MET_LABEL=Object.fromEntries(METODOS);
Object.assign(ICONS,{
  scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
  bag:'<path d="M6 7h12l1 14H5z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  store:'<path d="M3 9l2-5h14l2 5"/><path d="M4 9v11h16V9"/><path d="M3 9h18M9 20v-6h6v6"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  cash:'<rect x="2" y="6" width="20" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.5"/><path d="M6 10v4M18 10v4"/>',
  tag:'<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/>',
  person:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  swap:'<path d="M7 7h13l-4-4M17 17H4l4 4"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  wa:'<path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-2-2l.8-1-1-2z"/>'
});

/* ---------- estado ---------- */
const BZ={on:false,loading:false,loaded:false,err:'',list:[],cur:null,rol:null,me:null,members:[],items:[],clientes:[],turnos:[],ventas:[],cobros:[],accepted:false,
  sell:{cart:[],cliente:'',empleado:'',metodo:'EFECTIVO',descuento:'',notas:'',turno:null,q:'',cat:''},
  caja:{filtro:'TODAS'},agendaDay:'',clientQ:'',catQ:'',editItem:null,editTurno:null,openClient:null};
window.BZ=BZ;
const isDemo=()=>demo||!sb||!teguUser;
const R=()=>RUBROS[(BZ.cur&&BZ.cur.rubro)||'OTRO']||RUBROS.OTRO;
const agendaOn=()=>!!BZ.cur&&(BZ.cur.ajustes&&typeof BZ.cur.ajustes.agenda==='boolean'?BZ.cur.ajustes.agenda:R().agenda);
const owner=()=>BZ.rol==='DUENO';
const dayOf=d=>new Intl.DateTimeFormat('en-CA',{timeZone:PY,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d));
const timeOf=d=>new Intl.DateTimeFormat('es-PY',{timeZone:PY,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(d));
const isoAt=(day,hhmm)=>new Date(day+'T'+hhmm+':00-03:00').toISOString();
const addDays=(ds,n)=>{const d=new Date(ds+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);};
const today=()=>S.hoy||dayOf(new Date());
const newId=()=>crypto.randomUUID?crypto.randomUUID():'x'+Math.random().toString(16).slice(2)+Date.now().toString(16);
const memberName=uid=>{const m=BZ.members.find(x=>x.user_id===uid);return m?(m.nombre||m.email.split('@')[0]):'—';};
const clientName=id=>{const c=BZ.clientes.find(x=>x.id===id);return c?c.nombre:'';};
const itemLabel=it=>it.nombre+(it.variante?' · '+it.variante:'');
const lineSummary=v=>(v.items||[]).map(l=>(l.cant>1?l.cant+'× ':'')+l.nombre+(l.variante?' '+l.variante:'')).join(', ');
const paidOf=v=>BZ.cobros.filter(c=>c.venta_id===v.id).reduce((n,c)=>n+c.monto,0);
const dueOf=v=>v.metodo==='FIADO'&&!v.anulada?Math.max(0,v.total-paidOf(v)):0;
function bzErr(e){const m=e&&e.message?e.message:String(e);return m.replace(/^.*?ERROR:\s*/,'');}
function bzToast(e){toast(bzErr(e),true);}

/* ---------- datos de ejemplo (demo) ---------- */
let DEMO=null;
function demoInit(){
  if(DEMO)return;const me='demo-ana',beto='demo-beto',t=today(),nid='demo-neg-1';
  const it=(tipo,nombre,categoria,precio,extra)=>({id:newId(),negocio_id:nid,tipo,nombre,categoria,variante:'',precio,stock:null,duracion_min:null,activo:true,...extra});
  const items=[it('SERVICIO','Corte','Cortes',50000,{duracion_min:30}),it('SERVICIO','Barba','Barba',30000,{duracion_min:20}),it('SERVICIO','Corte y barba','Cortes',70000,{duracion_min:45}),it('SERVICIO','Corte niño','Cortes',40000,{duracion_min:25}),it('PRODUCTO','Cera para peinar','Productos',45000,{variante:'100 g',stock:6}),it('PRODUCTO','Aceite para barba','Productos',60000,{stock:2})];
  const cl=(nombre,telefono)=>({id:newId(),negocio_id:nid,nombre,telefono,notas:'',created_at:new Date().toISOString()});
  const clientes=[cl('Juan Benítez','0981 123 456'),cl('Marcos Duarte','0972 555 010'),cl('Diego Ortiz',''),cl('Luis Giménez','0991 777 888')];
  const at=(day,hh)=>isoAt(day,hh);
  const v=(day,hh,its,metodo,cli,emp,desc=0)=>{const lines=its.map(([i,c])=>({id:items[i].id,nombre:items[i].nombre,variante:items[i].variante,tipo:items[i].tipo,precio:items[i].precio,cant:c})),sub=lines.reduce((n,l)=>n+l.precio*l.cant,0);return {id:newId(),negocio_id:nid,fecha:at(day,hh),cliente_id:cli!=null?clientes[cli].id:null,empleado_id:emp,creado_por:emp,items:lines,subtotal:sub,descuento:desc,total:sub-desc,metodo,notas:'',turno_id:null,anulada:false};};
  const y=addDays(t,-1),ventas=[v(t,'09:10',[[0,1]],'EFECTIVO',0,beto),v(t,'09:45',[[2,1]],'TRANSFERENCIA',1,me),v(t,'10:30',[[0,1],[4,1]],'QR',null,beto),v(t,'11:15',[[1,1]],'FIADO',2,beto),
    v(y,'16:00',[[2,1]],'TRANSFERENCIA',3,me),v(y,'17:30',[[0,2]],'EFECTIVO',null,beto),v(addDays(t,-6),'15:00',[[2,1],[5,1]],'FIADO',0,me),v(addDays(t,-9),'10:00',[[3,1]],'EFECTIVO',null,me)];
  const cobros=[{id:newId(),negocio_id:nid,venta_id:ventas[6].id,monto:50000,metodo:'TRANSFERENCIA',fecha:at(addDays(t,-2),'12:00'),creado_por:me}];
  const tu=(hh,cli,i,emp,estado='RESERVADO')=>({id:newId(),negocio_id:nid,inicio:at(t,hh),duracion_min:items[i].duracion_min||30,cliente_id:cli!=null?clientes[cli].id:null,cliente_nombre:cli!=null?clientes[cli].nombre:'',item_id:items[i].id,empleado_id:emp,estado,notas:'',venta_id:null});
  const turnos=[tu('14:00',3,2,beto),tu('15:00',null,0,me),tu('16:30',1,1,beto),tu('18:00',0,0,me)];turnos[1].cliente_nombre='Pedro';
  DEMO={me,negocios:[{id:nid,owner_id:me,nombre:'Barbería Don Ana',rubro:'BARBERIA',ajustes:{},created_at:new Date().toISOString()}],
    miembros:[{id:newId(),negocio_id:nid,user_id:me,email:'ana@ejemplo.com',nombre:'Ana',rol:'DUENO',estado:'ACTIVO'},{id:newId(),negocio_id:nid,user_id:beto,email:'beto@ejemplo.com',nombre:'Beto',rol:'EMPLEADO',estado:'ACTIVO'},{id:newId(),negocio_id:nid,user_id:null,email:'caro@ejemplo.com',nombre:'Caro',rol:'EMPLEADO',estado:'INVITADO'}],
    items,clientes,ventas,cobros,turnos};
}
const D={
  async listNegocios(){demoInit();return DEMO.negocios.slice();},
  async load(nid){demoInit();const f=a=>a.filter(x=>x.negocio_id===nid).map(x=>JSON.parse(JSON.stringify(x)));return {me:DEMO.me,miembros:f(DEMO.miembros),items:f(DEMO.items),clientes:f(DEMO.clientes),turnos:f(DEMO.turnos),ventas:f(DEMO.ventas),cobros:f(DEMO.cobros)};},
  async crear(nombre,rubro){demoInit();if(DEMO.negocios.length>=3)throw new Error('Podés tener hasta 3 negocios.');const id=newId();DEMO.negocios.push({id,owner_id:DEMO.me,nombre,rubro,ajustes:{},created_at:new Date().toISOString()});DEMO.miembros.push({id:newId(),negocio_id:id,user_id:DEMO.me,email:'ana@ejemplo.com',nombre:'Ana',rol:'DUENO',estado:'ACTIVO'});if(rubro==='BARBERIA')[['Corte',50000,30],['Barba',30000,20],['Corte y barba',70000,45]].forEach(([n,p,d])=>DEMO.items.push({id:newId(),negocio_id:id,tipo:'SERVICIO',nombre:n,categoria:'',variante:'',precio:p,stock:null,duracion_min:d,activo:true}));return id;},
  async updateNegocio(id,patch){Object.assign(DEMO.negocios.find(n=>n.id===id),patch);},
  async deleteNegocio(id){DEMO.negocios=DEMO.negocios.filter(n=>n.id!==id);},
  async invite(nid,email,nombre){if(DEMO.miembros.some(m=>m.negocio_id===nid&&m.email===email))throw new Error('Ese correo ya está en el equipo.');DEMO.miembros.push({id:newId(),negocio_id:nid,user_id:null,email,nombre,rol:'EMPLEADO',estado:'INVITADO'});},
  async removeMember(id){DEMO.miembros=DEMO.miembros.filter(m=>m.id!==id);},
  async saveItem(it){if(it.id){Object.assign(DEMO.items.find(x=>x.id===it.id),it);}else DEMO.items.push({...it,id:newId(),activo:true});},
  async deleteItem(id){DEMO.items=DEMO.items.filter(x=>x.id!==id);},
  async saveCliente(c){if(c.id){Object.assign(DEMO.clientes.find(x=>x.id===c.id),c);return c.id;}const id=newId();DEMO.clientes.push({...c,id,created_at:new Date().toISOString()});return id;},
  async deleteCliente(id){DEMO.clientes=DEMO.clientes.filter(x=>x.id!==id);},
  async saveTurno(t){if(t.id){Object.assign(DEMO.turnos.find(x=>x.id===t.id),t);}else DEMO.turnos.push({...t,id:newId(),estado:'RESERVADO',venta_id:null});},
  async deleteTurno(id){DEMO.turnos=DEMO.turnos.filter(x=>x.id!==id);},
  async vender(p){
    if(p.metodo==='FIADO'&&!p.cliente)throw new Error('Para fiar, elegí el cliente.');
    const lines=p.items.map(x=>{const it=DEMO.items.find(i=>i.id===x.id);if(it.stock!==null&&it.stock<x.cant)throw new Error('No hay stock suficiente de '+itemLabel(it)+' (quedan '+it.stock+').');return {it,cant:x.cant};});
    lines.forEach(({it,cant})=>{if(it.stock!==null)it.stock-=cant;});
    const items=lines.map(({it,cant})=>({id:it.id,nombre:it.nombre,variante:it.variante,tipo:it.tipo,precio:it.precio,cant})),sub=items.reduce((n,l)=>n+l.precio*l.cant,0);
    if(p.descuento>sub)throw new Error('El descuento no puede superar el total.');
    const v={id:newId(),negocio_id:p.negocio,fecha:new Date().toISOString(),cliente_id:p.cliente||null,empleado_id:p.empleado||DEMO.me,creado_por:DEMO.me,items,subtotal:sub,descuento:p.descuento,total:sub-p.descuento,metodo:p.metodo,notas:p.notas,turno_id:p.turno||null,anulada:false};
    DEMO.ventas.unshift(v);if(p.turno){const t=DEMO.turnos.find(x=>x.id===p.turno);t.estado='ATENDIDO';t.venta_id=v.id;}return v.id;},
  async cobrar(vid,monto,metodo){const v=DEMO.ventas.find(x=>x.id===vid),paid=DEMO.cobros.filter(c=>c.venta_id===vid).reduce((n,c)=>n+c.monto,0);if(monto<1||monto>v.total-paid)throw new Error('El monto tiene que ser entre 1 y '+fmtNum(v.total-paid)+'.');DEMO.cobros.push({id:newId(),negocio_id:v.negocio_id,venta_id:vid,monto,metodo,fecha:new Date().toISOString(),creado_por:DEMO.me});},
  async anular(vid){const v=DEMO.ventas.find(x=>x.id===vid);if(v.anulada)return;v.items.forEach(l=>{const it=DEMO.items.find(i=>i.id===l.id);if(it&&it.stock!==null)it.stock+=l.cant;});DEMO.cobros=DEMO.cobros.filter(c=>c.venta_id!==vid);v.anulada=true;if(v.turno_id){const t=DEMO.turnos.find(x=>x.id===v.turno_id);if(t){t.estado='RESERVADO';t.venta_id=null;}}},
  async accept(){return 0;}
};

/* ---------- Supabase ---------- */
const Q=async p=>{const {data,error}=await p;if(error)throw teguErr(error);return data;};
const RPC=(fn,args)=>Q(sb.rpc(fn,args));
const A={
  async listNegocios(){return Q(sb.from('negocios').select('*').order('created_at'));},
  async load(nid){
    const t=today(),since=isoAt(addMonths(t.slice(0,7),-1)+'-01','00:00');
    const [miembros,items,clientes,turnos,ventas,viejas,cobros]=await Promise.all([
      Q(sb.from('miembros').select('*').eq('negocio_id',nid).order('created_at')),
      Q(sb.from('items').select('*').eq('negocio_id',nid).order('nombre').limit(3000)),
      Q(sb.from('clientes').select('*').eq('negocio_id',nid).order('nombre').limit(3000)),
      Q(sb.from('turnos').select('*').eq('negocio_id',nid).gte('inicio',isoAt(addDays(t,-14),'00:00')).lte('inicio',isoAt(addDays(t,60),'23:59')).order('inicio').limit(3000)),
      Q(sb.from('ventas').select('*').eq('negocio_id',nid).gte('fecha',since).order('fecha',{ascending:false}).limit(5000)),
      Q(sb.from('ventas').select('*').eq('negocio_id',nid).eq('metodo','FIADO').eq('anulada',false).lt('fecha',since).order('fecha',{ascending:false}).limit(2000)),
      Q(sb.from('cobros').select('*').eq('negocio_id',nid).gte('fecha',since).limit(5000))]);
    const ids=viejas.map(v=>v.id),extra=[];
    for(let i=0;i<ids.length;i+=150)extra.push(...await Q(sb.from('cobros').select('*').in('venta_id',ids.slice(i,i+150))));
    const seen=new Set(cobros.map(c=>c.id));extra.forEach(c=>{if(!seen.has(c.id))cobros.push(c);});
    return {me:teguUser.id,miembros,items,clientes,turnos,ventas:ventas.concat(viejas),cobros};
  },
  async crear(nombre,rubro){return RPC('tegu_crear_negocio',{p_nombre:nombre,p_rubro:rubro});},
  async updateNegocio(id,patch){await Q(sb.from('negocios').update(patch).eq('id',id));},
  async deleteNegocio(id){await Q(sb.from('negocios').delete().eq('id',id));},
  async invite(nid,email,nombre){try{await Q(sb.from('miembros').insert({negocio_id:nid,email,nombre}));}catch(e){if(/duplicate|unique/i.test(e.message))throw new Error('Ese correo ya está en el equipo.');throw e;}},
  async removeMember(id){await Q(sb.from('miembros').delete().eq('id',id));},
  async saveItem(it){const row={tipo:it.tipo,nombre:it.nombre,categoria:it.categoria,variante:it.variante,precio:it.precio,stock:it.stock,duracion_min:it.duracion_min,activo:it.activo!==false,updated_at:new Date().toISOString()};if(it.id)await Q(sb.from('items').update(row).eq('id',it.id));else await Q(sb.from('items').insert({...row,negocio_id:it.negocio_id}));},
  async deleteItem(id){await Q(sb.from('items').delete().eq('id',id));},
  async saveCliente(c){const row={nombre:c.nombre,telefono:c.telefono,notas:c.notas};if(c.id){await Q(sb.from('clientes').update(row).eq('id',c.id));return c.id;}const r=await Q(sb.from('clientes').insert({...row,negocio_id:c.negocio_id}).select('id').single());return r.id;},
  async deleteCliente(id){await Q(sb.from('clientes').delete().eq('id',id));},
  async saveTurno(t){const row={inicio:t.inicio,duracion_min:t.duracion_min,cliente_id:t.cliente_id,cliente_nombre:t.cliente_nombre,item_id:t.item_id,empleado_id:t.empleado_id,notas:t.notas};if(t.estado)row.estado=t.estado;if(t.id)await Q(sb.from('turnos').update(row).eq('id',t.id));else{delete row.estado;await Q(sb.from('turnos').insert({...row,negocio_id:t.negocio_id}));}},
  async deleteTurno(id){await Q(sb.from('turnos').delete().eq('id',id));},
  async vender(p){return RPC('tegu_vender',{p_negocio:p.negocio,p_items:p.items,p_metodo:p.metodo,p_cliente:p.cliente||null,p_empleado:p.empleado||null,p_descuento:p.descuento||0,p_notas:p.notas||'',p_turno:p.turno||null});},
  async cobrar(vid,monto,metodo){return RPC('tegu_cobrar',{p_venta:vid,p_monto:monto,p_metodo:metodo});},
  async anular(vid){return RPC('tegu_anular_venta',{p_venta:vid});},
  async accept(){return RPC('tegu_aceptar_invitaciones',{});}
};
const api=()=>isDemo()?D:A;

async function bzLoad(keepCur){
  BZ.loading=true;BZ.err='';bzRender();
  try{
    if(!BZ.accepted&&!isDemo()){try{const n=await api().accept();if(n>0)toast(n===1?'Te uniste a un negocio.':'Te uniste a '+n+' negocios.');}catch(e){console.warn(e);}BZ.accepted=true;}
    BZ.list=await api().listNegocios();
    const want=keepCur&&BZ.cur?BZ.cur.id:store.get('tegu_bz_cur');
    BZ.cur=BZ.list.find(n=>n.id===want)||BZ.list[0]||null;
    if(BZ.cur){store.set('tegu_bz_cur',BZ.cur.id);const d=await api().load(BZ.cur.id);Object.assign(BZ,{members:d.miembros,items:d.items,clientes:d.clientes,turnos:d.turnos,ventas:d.ventas,cobros:d.cobros,me:d.me});const m=d.miembros.find(x=>x.user_id===d.me);BZ.rol=m?m.rol:null;}
    else Object.assign(BZ,{members:[],items:[],clientes:[],turnos:[],ventas:[],cobros:[],rol:null});
    BZ.loaded=true;
  }catch(e){BZ.err=bzErr(e);}
  BZ.loading=false;bzChrome();bzRender();
}
async function bzRun(fn,ok){try{await fn();if(ok)toast(ok);await bzLoad(true);return true;}catch(e){bzToast(e);return false;}}

/* ---------- modo personal / negocio ---------- */
const BZ_PAGES=['bz-caja','bz-sell','bz-agenda','bz-catalog','bz-clients','bz-team','bz-setup','bz-more'];
function bzEnter(){BZ.on=true;document.documentElement.classList.add('bz');store.set('tegu_mode','bz');bzChrome();go(BZ.loaded&&!BZ.cur?'bz-setup':'bz-caja');if(!BZ.loaded&&!BZ.loading)bzLoad();}
function bzLeave(){BZ.on=false;document.documentElement.classList.remove('bz');store.set('tegu_mode','personal');bzChrome();go('home');}
window.bzEnter=bzEnter;window.bzLeave=bzLeave;
function bzChrome(){
  document.querySelectorAll('[data-mode]').forEach(b=>{const on=(b.dataset.mode==='bz')===BZ.on;b.classList.toggle('active',on);b.setAttribute('aria-pressed',on?'true':'false');});
  const lbl=$('bzModeName');if(lbl)lbl.textContent=BZ.cur?BZ.cur.nombre:'Mi negocio';
  const ag=agendaOn();document.querySelectorAll('[data-bz-agenda]').forEach(e=>e.hidden=!ag);document.querySelectorAll('[data-bz-noagenda]').forEach(e=>e.hidden=ag);
  document.querySelectorAll('[data-bz-owner]').forEach(e=>e.hidden=!owner());
  const cat=document.querySelector('.nav-item[data-page="bz-catalog"] .lbl');if(cat)cat.textContent=BZ.cur?R().items:'Catálogo';
}
function bzRender(){if(BZ.on&&BZ_PAGES.includes(currentPage))renderPage(currentPage);}

/* ---------- armado de la interfaz ---------- */
function ui(){
  const content=document.querySelector('main.content');
  const sw=h('div',{class:'mode-switch',role:'group','aria-label':'Sección'},
    h('button',{type:'button','data-mode':'personal',class:'active',onclick:()=>{if(BZ.on)bzLeave();}},h('span',{html:icon('person')}),'Personal'),
    h('button',{type:'button','data-mode':'bz',onclick:()=>{if(!BZ.on)bzEnter();else go('bz-caja');}},h('span',{html:icon('store')}),h('span',{id:'bzModeName'},'Mi negocio')));
  content.prepend(sw);
  const sections=[['bz-caja','Caja'],['bz-sell','Nueva venta'],['bz-agenda','Agenda'],['bz-catalog','Catálogo'],['bz-clients','Clientes'],['bz-team','Equipo'],['bz-setup','Ajustes del negocio'],['bz-more','Más']];
  for(const [id] of sections)ap(content,h('section',{id:'page-'+id,hidden:true,class:'bz-page'},h('div',{id:id+'-body'})));
  const side=document.querySelector('.sidebar'),anchor=side.querySelector('.nav-item[data-page="home"]');
  const nav=(page,ic,label,attr)=>{const b=h('button',{class:'nav-item bz-nav','data-page':page,title:label,...(attr||{})},h('span',{class:'lbl'},label));b.insertAdjacentHTML('afterbegin',icon(ic));b.onclick=()=>go(page);return b;};
  const sell=h('button',{class:'btn primary side-add bz-nav bz-sell-btn',type:'button',onclick:()=>go('bz-sell')},'Nueva venta');sell.insertAdjacentHTML('afterbegin',icon('plus'));
  anchor.before(nav('bz-caja','cash','Caja'),nav('bz-agenda','calendar','Agenda',{'data-bz-agenda':''}),nav('bz-catalog','tag','Catálogo'),nav('bz-clients','users','Clientes'),nav('bz-team','person','Equipo'),nav('bz-setup','sliders','Ajustes del negocio'),sell);
  const tb=$('tabbar'),more=tb.querySelector('.tab[data-page="more"]');
  const tab=(page,ic,label,attr,cls)=>{const b=h('button',{class:'tab bz-tab'+(cls?' '+cls:''),type:'button','data-page':page,'aria-label':label,...(attr||{})},h('span',{class:'lbl'},label));b.insertAdjacentHTML('afterbegin',icon(ic));b.onclick=()=>go(page);return b;};
  more.after(tab('bz-caja','cash','Caja'),tab('bz-agenda','calendar','Agenda',{'data-bz-agenda':''}),tab('bz-catalog','tag','Catálogo',{'data-bz-noagenda':''}),tab('bz-sell','plus','Vender',null,'tab-add'),tab('bz-clients','users','Clientes'),tab('bz-more','grid','Más'));
  PAGES.push(...BZ_PAGES);
  Object.assign(TAB_FOR,{'bz-team':'bz-more','bz-setup':'bz-more','bz-agenda':agendaOn()?'bz-agenda':'bz-more','bz-catalog':'bz-catalog'});
  Object.assign(RENDERERS,{'bz-caja':renderCaja,'bz-sell':renderSell,'bz-agenda':renderAgenda,'bz-catalog':renderCatalog,'bz-clients':renderClients,'bz-team':renderTeam,'bz-setup':renderSetup,'bz-more':renderMore});
  const tile=h('button',{class:'tile',type:'button',onclick:()=>bzEnter()},h('span',{class:'ti',style:'--c:#1F3BFF',html:icon('store')}),h('b',null,'Mi negocio'));
  const tiles=document.querySelector('#page-more .more-tiles')||document.querySelector('#page-more');if(tiles)tiles.prepend(tile);
}

/* ---------- piezas comunes ---------- */
function head(title,sub,actions){return h('div',{class:'page-head'},h('div',null,h('div',{class:'eyebrow'},BZ.cur?BZ.cur.nombre+' · '+R().short:'Plan Business'),h('h1',null,title),sub?h('p',{class:'hint',style:'margin-top:4px'},sub):null),actions?h('div',{class:'head-actions'},actions):null);}
function gate(id){const body=$(id+'-body');body.replaceChildren();
  if(!BZ.loaded&&!BZ.err){ap(body,h('p',{class:'hint'},'Cargando tu negocio…'));return null;}
  if(BZ.err){ap(body,head('Mi negocio'),h('div',{class:'card'},h('p',null,BZ.err),h('p',{class:'hint'},'Si es la primera vez, falta crear las tablas del plan Business en Supabase (schema_business.sql).'),h('button',{class:'btn',type:'button',onclick:()=>bzLoad()},'Reintentar')));return null;}
  if(!BZ.cur&&id!=='bz-setup'){go('bz-setup');return null;}
  return body;}
function chipRow(opts,val,onpick){return h('div',{class:'chips bz-chips'},...opts.map(([v,l])=>h('button',{type:'button',class:'chip'+(v===val?' active':''),'aria-pressed':v===val?'true':'false',onclick:()=>onpick(v)},l)));}
function field(label,input,id){if(id)input.id=id;return h('div',{class:'field'},h('label',{for:input.id},label),input);}
function inp(attrs){return h('input',attrs);}
function sel(id,opts,val){const s=h('select',{id});opts.forEach(([v,l])=>ap(s,h('option',{value:v},l)));s.value=val==null?'':val;return s;}
function parseAmt(id,allowEmpty){const raw=$(id).value.trim();if(!raw&&allowEmpty)return 0;return amountValue(id);}
function ventaRow(v){
  const who=memberName(v.empleado_id),cli=clientName(v.cliente_id),due=dueOf(v);
  const row=h('article',{class:'bz-venta'+(v.anulada?' void':'')},
    h('div',{class:'bz-v-main'},h('b',null,lineSummary(v)||'Venta'),h('small',null,[timeOf(v.fecha),cli,BZ.members.length>1?who:''].filter(Boolean).join(' · '))),
    h('div',{class:'bz-v-side'},h('b',{class:'amt'},money(v.total)),h('span',{class:'bz-met m-'+v.metodo.toLowerCase()},v.anulada?'Anulada':MET_LABEL[v.metodo]+(due&&due<v.total?' · debe '+gShortMoney(due):''))));
  if(owner()&&!v.anulada){const b=h('button',{type:'button',class:'btn sm ghost bz-void','aria-label':'Anular venta'},'Anular');b.onclick=()=>{if(confirm('¿Anular esta venta de '+money(v.total)+'? Se devuelve el stock.'))bzRun(()=>api().anular(v.id),'Venta anulada');};ap(row,b);}
  return row;}
const gShortMoney=n=>fmtNum(n);

/* ---------- Caja ---------- */
function renderCaja(){
  const body=gate('bz-caja');if(!body)return;const t=today(),m=t.slice(0,7);
  const vHoy=BZ.ventas.filter(v=>!v.anulada&&dayOf(v.fecha)===t),cHoy=BZ.cobros.filter(c=>dayOf(c.fecha)===t);
  const byMet={EFECTIVO:0,TRANSFERENCIA:0,TARJETA:0,QR:0};vHoy.forEach(v=>{if(v.metodo!=='FIADO')byMet[v.metodo]+=v.total;});cHoy.forEach(c=>byMet[c.metodo]+=c.monto);
  const entro=Object.values(byMet).reduce((a,b)=>a+b,0),fiadoHoy=vHoy.filter(v=>v.metodo==='FIADO').reduce((n,v)=>n+v.total,0);
  const vMes=BZ.ventas.filter(v=>!v.anulada&&dayOf(v.fecha).slice(0,7)===m),entroMes=vMes.filter(v=>v.metodo!=='FIADO').reduce((n,v)=>n+v.total,0)+BZ.cobros.filter(c=>dayOf(c.fecha).slice(0,7)===m).reduce((n,c)=>n+c.monto,0);
  const deben=BZ.ventas.reduce((n,v)=>n+dueOf(v),0);
  ap(body,head('Caja de hoy',owner()?'Lo que entró hoy en tu negocio.':'Lo que cobraste vos hoy.',h('button',{class:'btn',type:'button',onclick:()=>bzLoad(true)},'Actualizar')));
  const hero=h('article',{class:'bz-hero'},h('div',{class:'bz-hero-top'},h('span',null,cap(new Intl.DateTimeFormat('es-PY',{timeZone:PY,weekday:'long',day:'numeric',month:'long'}).format(new Date(t+'T12:00:00Z')))),h('span',null,vHoy.length+(vHoy.length===1?' venta':' ventas'))),
    h('div',{class:'bz-big'},money(entro)),h('div',{class:'bz-hero-sub'},'Entró hoy'+(fiadoHoy?' · fiado '+money(fiadoHoy):'')),
    h('div',{class:'bz-tiles'},...['EFECTIVO','TRANSFERENCIA','TARJETA','QR'].map(k=>h('div',null,h('small',null,MET_LABEL[k]),h('b',null,money(byMet[k]))))),
    h('button',{type:'button',class:'bz-hero-btn',onclick:()=>go('bz-sell')},h('span',{html:icon('plus')}),'Nueva venta'));
  const stats=h('div',{class:'bz-stats'},
    h('div',{class:'card'},h('small',null,'Este mes'),h('b',{class:'amt'},money(entroMes)),h('span',{class:'hint'},vMes.length+' ventas')),
    h('button',{type:'button',class:'card bz-stat-link',onclick:()=>go('bz-clients')},h('small',null,'Te deben'),h('b',{class:'amt'+(deben?' neg':'')},money(deben)),h('span',{class:'hint'},'Ver clientes')));
  const cols=h('div',{class:'bz-cols'});
  const left=h('div',{class:'bz-col'}),right=h('div',{class:'bz-col'});
  // bloque del rubro
  if(agendaOn()){const ts=BZ.turnos.filter(x=>dayOf(x.inicio)===t&&x.estado==='RESERVADO').sort((a,b)=>a.inicio.localeCompare(b.inicio));
    const card=h('article',{class:'card'},h('div',{class:'g-head'},h('h2',null,'Turnos de hoy'),h('button',{type:'button',class:'link',onclick:()=>go('bz-agenda')},'Ver agenda')));
    if(!ts.length)ap(card,h('p',{class:'hint'},'No quedan turnos reservados para hoy.'));
    ts.slice(0,6).forEach(x=>ap(card,turnoRow(x,true)));ap(left,card);}
  if(R().stock||BZ.items.some(i=>i.stock!==null)){const low=BZ.items.filter(i=>i.activo&&i.stock!==null&&i.stock<=2).sort((a,b)=>a.stock-b.stock);
    if(low.length||!agendaOn()){const card=h('article',{class:'card'},h('div',{class:'g-head'},h('h2',null,'Stock bajo'),h('button',{type:'button',class:'link',onclick:()=>go('bz-catalog')},'Ver catálogo')));
      if(!low.length)ap(card,h('p',{class:'hint'},'Todo con stock. Te avisamos acá cuando queden 2 o menos.'));
      low.slice(0,8).forEach(i=>ap(card,h('div',{class:'bz-line'},h('span',null,itemLabel(i)),h('b',{class:i.stock?'warnc':'neg'},i.stock?'Quedan '+i.stock:'Sin stock'))));ap(left,card);}}
  if(owner()&&BZ.members.filter(x=>x.estado==='ACTIVO').length>1){const per={};vMes.forEach(v=>{const k=v.empleado_id||'';per[k]=per[k]||{n:0,t:0};per[k].n++;per[k].t+=v.total;});
    const card=h('article',{class:'card'},h('div',{class:'g-head'},h('h2',null,R().staff+' este mes')));
    Object.entries(per).sort((a,b)=>b[1].t-a[1].t).forEach(([uid,x])=>ap(card,h('div',{class:'bz-line'},h('span',null,memberName(uid)),h('span',{class:'hint',style:'margin:0'},x.n+' ventas'),h('b',{class:'amt'},money(x.t)))));
    ap(left,card);}
  // ventas de hoy
  const f=BZ.caja.filtro,list=vHoy.concat(BZ.ventas.filter(v=>v.anulada&&dayOf(v.fecha)===t)).filter(v=>f==='TODAS'||v.metodo===f).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const vc=h('article',{class:'card'},h('div',{class:'g-head'},h('h2',null,'Ventas de hoy')),chipRow([['TODAS','Todas'],['EFECTIVO','Efectivo'],['TRANSFERENCIA','Transferencias'],['QR','QR'],['FIADO','Fiado']],f,v=>{BZ.caja.filtro=v;renderCaja();}));
  if(!list.length)ap(vc,h('p',{class:'hint'},f==='TODAS'?'Todavía no hay ventas hoy.':'No hay ventas con esa forma de pago hoy.'));
  list.forEach(v=>ap(vc,ventaRow(v)));
  if(cHoy.length){ap(vc,h('h3',{class:'bz-h3'},'Cobros de fiado de hoy'));cHoy.forEach(c=>{const v=BZ.ventas.find(x=>x.id===c.venta_id);ap(vc,h('div',{class:'bz-line'},h('span',null,timeOf(c.fecha)+' · '+(v?clientName(v.cliente_id)||'Cliente':'Cliente')),h('span',{class:'bz-met m-'+c.metodo.toLowerCase()},MET_LABEL[c.metodo]),h('b',{class:'amt pos'},'+'+money(c.monto))));});}
  ap(right,vc);ap(cols,right,left);
  ap(body,hero,stats,cols);
}

/* ---------- Nueva venta ---------- */
function cartTotal(){return BZ.sell.cart.reduce((n,l)=>{const it=BZ.items.find(i=>i.id===l.id);return n+(it?it.precio*l.cant:0);},0);}
function addToCart(id){const it=BZ.items.find(i=>i.id===id);if(!it)return;const l=BZ.sell.cart.find(x=>x.id===id);const have=l?l.cant:0;if(it.stock!==null&&have+1>it.stock)return toast(it.stock?'Solo quedan '+it.stock+' de '+itemLabel(it)+'.':'Sin stock de '+itemLabel(it)+'.',true);if(l)l.cant++;else BZ.sell.cart.push({id,cant:1});renderSell();}
function sellReset(){BZ.sell={cart:[],cliente:'',empleado:'',metodo:'EFECTIVO',descuento:'',notas:'',turno:null,q:'',cat:''};}
window.bzSellFromTurno=function(tid){const t=BZ.turnos.find(x=>x.id===tid);if(!t)return;sellReset();BZ.sell.turno=tid;if(t.item_id&&BZ.items.some(i=>i.id===t.item_id&&i.activo))BZ.sell.cart.push({id:t.item_id,cant:1});BZ.sell.cliente=t.cliente_id||'';BZ.sell.empleado=t.empleado_id||'';go('bz-sell');};
function renderSell(){
  const body=gate('bz-sell');if(!body)return;const s=BZ.sell,act=BZ.items.filter(i=>i.activo);
  ap(body,head('Nueva venta',null,h('button',{class:'btn',type:'button',onclick:()=>{sellReset();go('bz-caja');}},'Cancelar')));
  const turno=s.turno&&BZ.turnos.find(x=>x.id===s.turno);
  if(turno)ap(body,h('div',{class:'notice'},h('span',null,'Cobrando el turno de las '+timeOf(turno.inicio)+(turno.cliente_nombre||clientName(turno.cliente_id)?' · '+(clientName(turno.cliente_id)||turno.cliente_nombre):'')+'.'),h('button',{class:'btn sm',type:'button',onclick:()=>{s.turno=null;renderSell();}},'Quitar turno')));
  const cats=[...new Set(act.map(i=>i.categoria).filter(Boolean))].sort();
  const search=inp({type:'search',placeholder:'Buscar '+R().items.toLowerCase(),value:s.q,'aria-label':'Buscar',oninput:e=>{s.q=e.target.value;drawGrid();}});
  const grid=h('div',{class:'bz-grid'});
  function drawGrid(){grid.replaceChildren();const qn=norm(s.q);const list=act.filter(i=>(!s.cat||i.categoria===s.cat)&&(!qn||norm(itemLabel(i)+' '+i.categoria).includes(qn)));
    if(!list.length)ap(grid,h('p',{class:'hint'},act.length?'Nada coincide con la búsqueda.':'Todavía no cargaste '+R().items.toLowerCase()+'.'));
    list.forEach(i=>{const inCart=(s.cart.find(l=>l.id===i.id)||{}).cant||0;ap(grid,h('button',{type:'button',class:'bz-item'+(inCart?' in':'')+(i.stock===0?' out':''),onclick:()=>addToCart(i.id)},h('b',null,i.nombre),i.variante?h('small',null,i.variante):null,h('span',{class:'amt'},money(i.precio)),i.stock!==null?h('em',null,i.stock?'Stock '+i.stock:'Sin stock'):i.duracion_min?h('em',null,i.duracion_min+' min'):null,inCart?h('i',{class:'bz-badge'},String(inCart)):null));});}
  drawGrid();
  const left=h('div',{class:'panel bz-pick'},search,cats.length?chipRow([['','Todo'],...cats.map(c=>[c,c])],s.cat,v=>{s.cat=v;renderSell();}):null,grid);
  if(owner()&&!act.length)ap(left,h('button',{class:'btn',type:'button',onclick:()=>go('bz-catalog')},'Cargar '+R().items.toLowerCase()));
  // carrito
  const cart=h('form',{class:'panel bz-cart',autocomplete:'off',onsubmit:e=>{e.preventDefault();doSell();}});
  ap(cart,h('h2',null,'Venta'));
  if(!s.cart.length)ap(cart,h('p',{class:'hint'},'Tocá un '+R().item+' para agregarlo.'));
  s.cart.forEach(l=>{const it=BZ.items.find(i=>i.id===l.id);if(!it)return;ap(cart,h('div',{class:'bz-cl'},h('div',null,h('b',null,it.nombre),h('small',null,(it.variante?it.variante+' · ':'')+money(it.precio))),
    h('div',{class:'bz-qty'},h('button',{type:'button','aria-label':'Uno menos',onclick:()=>{l.cant--;if(l.cant<1)s.cart=s.cart.filter(x=>x!==l);renderSell();}},'−'),h('span',null,String(l.cant)),h('button',{type:'button','aria-label':'Uno más',onclick:()=>addToCart(l.id)},'+')),h('b',{class:'amt'},money(it.precio*l.cant))));});
  const cliOpts=[['','Sin cliente'],...BZ.clientes.map(c=>[c.id,c.nombre])];
  const cliSel=sel('bzSellCli',cliOpts,s.cliente);cliSel.onchange=e=>{s.cliente=e.target.value;};
  const newCli=h('details',{class:'bz-newcli'},h('summary',null,'Cliente nuevo'),h('div',{class:'row2'},inp({id:'bzNcName',placeholder:'Nombre',maxlength:'80'}),inp({id:'bzNcTel',placeholder:'Teléfono (opcional)',inputmode:'tel',maxlength:'30'})),
    h('button',{type:'button',class:'btn sm',onclick:async()=>{const nombre=$('bzNcName').value.trim();if(!nombre)return toast('Escribí el nombre.',true);try{const id=await api().saveCliente({negocio_id:BZ.cur.id,nombre,telefono:$('bzNcTel').value.trim(),notas:''});s.cliente=id;await bzLoad(true);toast('Cliente agregado');}catch(e){bzToast(e);}}},'Agregar cliente'));
  ap(cart,field('Cliente',cliSel),newCli);
  const team=BZ.members.filter(x=>x.estado==='ACTIVO');
  if(owner()&&team.length>1){const es=sel('bzSellEmp',team.map(x=>[x.user_id,x.nombre||x.email]),s.empleado||BZ.me);es.onchange=e=>{s.empleado=e.target.value;};ap(cart,field(R().person,es));}
  ap(cart,h('div',{class:'field'},h('label',null,'Forma de pago'),chipRow(METODOS,s.metodo,v=>{s.metodo=v;renderSell();})));
  if(s.metodo==='FIADO')ap(cart,h('p',{class:'hint',style:'margin-top:-6px'},'Queda como deuda del cliente. La cobrás después desde Clientes.'));
  const desc=inp({id:'bzSellDesc',inputmode:'numeric',placeholder:'0',value:s.descuento,oninput:e=>{s.descuento=e.target.value;drawTot();}});
  ap(cart,h('div',{class:'row2'},field('Descuento · Gs',desc),field('Nota',inp({id:'bzSellNota',maxlength:'300',value:s.notas,oninput:e=>{s.notas=e.target.value;}}))));
  const tot=h('div',{class:'bz-total'}),btn=h('button',{class:'primarybtn',type:'submit',id:'bzSellGo'});
  function drawTot(){const sub=cartTotal();let d=0;try{d=s.descuento.trim()?Number(s.descuento.replace(/\./g,''))||0:0;}catch(e){}const t=Math.max(0,sub-d);tot.replaceChildren(h('span',null,'Total'),h('b',{class:'amt'},money(t)));btn.textContent=s.metodo==='FIADO'?'Anotar fiado · '+money(t):'Cobrar '+money(t);btn.disabled=!s.cart.length;}
  drawTot();ap(cart,tot,btn);
  ap(body,h('div',{class:'bz-sell'},left,cart));
  if(s.cart.length&&window.matchMedia('(max-width:860px)').matches){const fl=h('button',{type:'button',class:'bz-float',onclick:()=>btn.scrollIntoView({behavior:'smooth',block:'center'})},s.cart.reduce((n,l)=>n+l.cant,0)+' en la venta · '+money(cartTotal()));ap(body,fl);if(window.IntersectionObserver)new IntersectionObserver(([e])=>{fl.hidden=e.isIntersecting;}).observe(cart);}
}
let selling=false;
async function doSell(){
  if(selling)return;const s=BZ.sell;if(!s.cart.length)return;let d=0;
  try{d=parseAmt('bzSellDesc',true);}catch(e){return toast(e.message,true);}
  if(s.metodo==='FIADO'&&!s.cliente)return toast('Para fiar, elegí el cliente.',true);
  selling=true;const b=$('bzSellGo');if(b)b.disabled=true;
  try{await api().vender({negocio:BZ.cur.id,items:s.cart.map(l=>({id:l.id,cant:l.cant})),metodo:s.metodo,cliente:s.cliente||null,empleado:s.empleado||null,descuento:d,notas:s.notas.trim(),turno:s.turno});
    const t=cartTotal()-d;sellReset();toast((s.metodo==='FIADO'?'Fiado anotado · ':'Venta guardada · ')+money(t));selling=false;go('bz-caja');await bzLoad(true);}
  catch(e){selling=false;if(b)b.disabled=false;bzToast(e);}
}

/* ---------- Agenda ---------- */
function turnoRow(x,compact){
  const it=BZ.items.find(i=>i.id===x.item_id),cli=clientName(x.cliente_id)||x.cliente_nombre||'Sin nombre';
  const st={RESERVADO:'Reservado',ATENDIDO:'Atendido',CANCELADO:'Cancelado',NO_VINO:'No vino'}[x.estado];
  const row=h('article',{class:'bz-turno s-'+x.estado.toLowerCase()},h('div',{class:'bz-t-time'},h('b',null,timeOf(x.inicio)),h('small',null,x.duracion_min+' min')),
    h('div',{class:'bz-t-main'},h('b',null,cli),h('small',null,[it?it.nombre:'',x.empleado_id&&BZ.members.length>1?memberName(x.empleado_id):'',x.notas].filter(Boolean).join(' · ')),compact?null:h('span',{class:'bz-st'},st)));
  const acts=h('div',{class:'bz-t-acts'});
  if(x.estado==='RESERVADO'){ap(acts,h('button',{type:'button',class:'btn sm primary',onclick:()=>bzSellFromTurno(x.id)},'Cobrar'));
    if(!compact)ap(acts,h('button',{type:'button',class:'btn sm',onclick:()=>bzRun(()=>api().saveTurno({...x,estado:'NO_VINO'}),'Marcado: no vino')},'No vino'),h('button',{type:'button',class:'btn sm ghost',onclick:()=>{BZ.editTurno=x.id;renderAgenda();$('bzTurnoForm')&&$('bzTurnoForm').scrollIntoView({behavior:'smooth'});}},'Editar'),h('button',{type:'button',class:'btn sm ghost',onclick:()=>bzRun(()=>api().saveTurno({...x,estado:'CANCELADO'}),'Turno cancelado')},'Cancelar'));}
  else if(!compact&&x.estado!=='ATENDIDO')ap(acts,h('button',{type:'button',class:'btn sm ghost',onclick:()=>bzRun(()=>api().saveTurno({...x,estado:'RESERVADO'}),'Turno reactivado')},'Reactivar'));
  ap(row,acts);return row;}
function renderAgenda(){
  const body=gate('bz-agenda');if(!body)return;if(!BZ.agendaDay)BZ.agendaDay=today();const day=BZ.agendaDay;
  const fmt=new Intl.DateTimeFormat('es-PY',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'}).format(new Date(day+'T12:00:00Z'));
  ap(body,head('Agenda',agendaOn()?null:'La agenda está apagada para este negocio. Prendela en Ajustes del negocio.'));
  const nav=h('div',{class:'bz-daynav'},h('button',{type:'button',class:'icon-btn round','aria-label':'Día anterior',html:icon('left'),onclick:()=>{BZ.agendaDay=addDays(day,-1);renderAgenda();}}),h('b',null,cap(fmt)+(day===today()?' · Hoy':'')),
    h('button',{type:'button',class:'icon-btn round','aria-label':'Día siguiente',html:icon('right'),onclick:()=>{BZ.agendaDay=addDays(day,1);renderAgenda();}}),day!==today()?h('button',{type:'button',class:'btn sm',onclick:()=>{BZ.agendaDay=today();renderAgenda();}},'Hoy'):null);
  const strip=h('div',{class:'bz-week'});for(let i=0;i<7;i++){const d=addDays(today(),i),n=BZ.turnos.filter(x=>dayOf(x.inicio)===d&&x.estado==='RESERVADO').length;ap(strip,h('button',{type:'button',class:'bz-wd'+(d===day?' active':''),onclick:()=>{BZ.agendaDay=d;renderAgenda();}},h('small',null,cap(new Intl.DateTimeFormat('es-PY',{timeZone:'UTC',weekday:'short'}).format(new Date(d+'T12:00:00Z'))).replace('.','')),h('b',null,String(Number(d.slice(8)))),h('i',{'aria-label':n+(n===1?' turno':' turnos')},n?String(n):'—')));}
  const list=BZ.turnos.filter(x=>dayOf(x.inicio)===day).sort((a,b)=>a.inicio.localeCompare(b.inicio));
  const lc=h('article',{class:'card'},nav,strip);
  if(!list.length)ap(lc,h('p',{class:'hint'},'Sin turnos este día.'));list.forEach(x=>ap(lc,turnoRow(x,false)));
  // formulario
  const ed=BZ.editTurno&&BZ.turnos.find(x=>x.id===BZ.editTurno),servs=BZ.items.filter(i=>i.activo&&i.tipo==='SERVICIO'),team=BZ.members.filter(x=>x.estado==='ACTIVO');
  const f=h('form',{class:'panel',id:'bzTurnoForm',autocomplete:'off'});
  const svc=sel('bzTSvc',[['','Sin servicio'],...servs.map(i=>[i.id,i.nombre+' · '+money(i.precio)])],ed?ed.item_id:(servs[0]||{}).id);
  const dur=inp({id:'bzTDur',type:'number',min:'5',max:'600',step:'5',value:String(ed?ed.duracion_min:((servs[0]||{}).duracion_min||30))});
  svc.onchange=()=>{const it=BZ.items.find(i=>i.id===svc.value);if(it&&it.duracion_min)dur.value=it.duracion_min;};
  const cliSel=sel('bzTCli',[['','Escribir el nombre'],...BZ.clientes.map(c=>[c.id,c.nombre])],ed?ed.cliente_id:'');
  const cliName=inp({id:'bzTCliName',maxlength:'80',placeholder:'Nombre del cliente',value:ed?ed.cliente_nombre:''});
  const syncCli=()=>{cliName.parentElement.hidden=!!cliSel.value;};cliSel.onchange=syncCli;
  ap(f,h('h2',null,ed?'Editar turno':'Nuevo turno'),h('div',{class:'row2'},field('Día',inp({id:'bzTDay',type:'date',required:true,value:ed?dayOf(ed.inicio):day})),field('Hora',inp({id:'bzTHour',type:'time',required:true,step:'300',value:ed?timeOf(ed.inicio):''}))),
    field('Cliente',cliSel),h('div',{class:'field'},cliName),field('Servicio',svc),
    h('div',{class:'row2'},field('Duración · min',dur),team.length>1?field(R().person,sel('bzTEmp',[['','Cualquiera'],...team.map(x=>[x.user_id,x.nombre||x.email])],ed?ed.empleado_id:(owner()?'':BZ.me))):h('span')),
    field('Nota',inp({id:'bzTNote',maxlength:'300',value:ed?ed.notas:''})),
    h('button',{class:'primarybtn',type:'submit'},ed?'Guardar cambios':'Reservar turno'),ed?h('button',{class:'btn block',type:'button',style:'margin-top:8px',onclick:()=>{BZ.editTurno=null;renderAgenda();}},'Cancelar edición'):null);
  f.onsubmit=e=>{e.preventDefault();const d=$('bzTDay').value,hh=$('bzTHour').value,du=Number($('bzTDur').value);if(!d||!hh)return toast('Elegí día y hora.',true);if(!(du>=5&&du<=600))return toast('La duración va de 5 a 600 minutos.',true);
    const cid=cliSel.value||null,cn=cid?clientName(cid):cliName.value.trim();if(!cn)return toast('Escribí el nombre del cliente o elegilo de la lista.',true);
    const t={id:ed?ed.id:undefined,negocio_id:BZ.cur.id,inicio:isoAt(d,hh),duracion_min:du,cliente_id:cid,cliente_nombre:cn,item_id:svc.value||null,empleado_id:($('bzTEmp')&&$('bzTEmp').value)||null,notas:$('bzTNote').value.trim()};
    const clash=BZ.turnos.find(x=>x.id!==t.id&&x.estado==='RESERVADO'&&(!t.empleado_id||!x.empleado_id||x.empleado_id===t.empleado_id)&&new Date(x.inicio)<new Date(new Date(t.inicio).getTime()+du*6e4)&&new Date(t.inicio)<new Date(new Date(x.inicio).getTime()+x.duracion_min*6e4));
    if(clash&&!confirm('Ya hay un turno a las '+timeOf(clash.inicio)+' ('+(clientName(clash.cliente_id)||clash.cliente_nombre)+'). ¿Reservar igual?'))return;
    BZ.agendaDay=d;BZ.editTurno=null;bzRun(()=>api().saveTurno(t),ed?'Turno actualizado':'Turno reservado');};
  ap(body,h('div',{class:'bz-two'},lc,f));syncCli();
}

/* ---------- Catálogo ---------- */
function renderCatalog(){
  const body=gate('bz-catalog');if(!body)return;const r=R();
  ap(body,head(r.items,owner()?null:'Solo el dueño puede cambiar precios y stock.'));
  const qn=norm(BZ.catQ),list=BZ.items.filter(i=>!qn||norm(itemLabel(i)+' '+i.categoria).includes(qn)).sort((a,b)=>(a.categoria||'zz').localeCompare(b.categoria||'zz')||a.nombre.localeCompare(b.nombre)||a.variante.localeCompare(b.variante));
  const lc=h('article',{class:'card'},inp({type:'search',placeholder:'Buscar',value:BZ.catQ,'aria-label':'Buscar en el catálogo',oninput:e=>{BZ.catQ=e.target.value;clearTimeout(renderCatalog.t);renderCatalog.t=setTimeout(()=>{renderCatalog();const s=document.querySelector('#bz-catalog-body input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}},250);}}));
  if(!list.length)ap(lc,h('p',{class:'hint'},BZ.items.length?'Nada coincide.':'Todavía no cargaste '+r.items.toLowerCase()+'.'));
  let lastCat=null;
  list.forEach(i=>{if(i.categoria!==lastCat){lastCat=i.categoria;ap(lc,h('h3',{class:'bz-h3'},i.categoria||'Sin categoría'));}
    const row=h('div',{class:'bz-cat-row'+(i.activo?'':' off')},h('div',null,h('b',null,i.nombre),h('small',null,[i.variante,i.tipo==='SERVICIO'?(i.duracion_min?i.duracion_min+' min':'Servicio'):null,i.activo?'':'Pausado'].filter(Boolean).join(' · '))),
      i.stock!==null?h('span',{class:'bz-stock'+(i.stock<=2?' low':'')},i.stock?'Stock '+i.stock:'Sin stock'):h('span'),h('b',{class:'amt'},money(i.precio)));
    if(owner()){row.classList.add('click');row.tabIndex=0;row.setAttribute('role','button');row.onclick=()=>{BZ.editItem=i.id;renderCatalog();$('bzItemForm').scrollIntoView({behavior:'smooth'});};row.onkeydown=e=>{if(e.key==='Enter')row.click();};}
    ap(lc,row);});
  const grid=h('div',{class:'bz-two'},lc);
  if(owner()){const ed=BZ.editItem&&BZ.items.find(x=>x.id===BZ.editItem),tipo=ed?ed.tipo:r.tipo;
    const f=h('form',{class:'panel',id:'bzItemForm',autocomplete:'off'});
    const tipoSel=h('div',{class:'segmented bz-seg',role:'group'},...[['PRODUCTO','Producto'],['SERVICIO','Servicio']].map(([v,l])=>h('button',{type:'button',class:v===tipo?'active':'','data-v':v,onclick:e=>{f.dataset.tipo=v;[...tipoSel.children].forEach(b=>b.classList.toggle('active',b.dataset.v===v));sync();}},l)));
    f.dataset.tipo=tipo;
    const ctrl=h('input',{type:'checkbox',id:'bzIStockOn'});ctrl.checked=ed?ed.stock!==null:r.stock;
    const cats=[...new Set(BZ.items.map(i=>i.categoria).filter(Boolean))];const dl=h('datalist',{id:'bzCats'},...cats.map(c=>h('option',{value:c})));
    ap(f,h('h2',null,ed?'Editar '+(ed.tipo==='SERVICIO'?'servicio':'producto'):'Agregar a '+r.items.toLowerCase()),h('div',{class:'field'},tipoSel),
      field('Nombre',inp({id:'bzIName',required:true,maxlength:'80',value:ed?ed.nombre:'',placeholder:tipo==='SERVICIO'?'Ej.: Corte clásico':'Ej.: Remera básica'})),
      h('div',{class:'row2'},field(r.variant||'Variante',inp({id:'bzIVar',maxlength:'60',value:ed?ed.variante:'',placeholder:r.variant==='Talle y color'?'Ej.: M · Negro':'Opcional'})),field('Categoría',inp({id:'bzICat',maxlength:'40',list:'bzCats',value:ed?ed.categoria:''}))),dl,
      h('div',{class:'row2'},field('Precio · Gs',inp({id:'bzIPrice',inputmode:'numeric',required:true,value:ed?fmtNum(ed.precio):''})),h('div',{class:'field',id:'bzIDurWrap'},h('label',{for:'bzIDur'},'Duración · min'),inp({id:'bzIDur',type:'number',min:'5',max:'600',step:'5',value:ed&&ed.duracion_min?String(ed.duracion_min):'30'}))),
      h('div',{class:'field',id:'bzIStockWrap'},h('label',{class:'bz-check'},ctrl,'Controlar stock'),inp({id:'bzIStock',type:'number',min:'0',max:'1000000',value:ed&&ed.stock!==null?String(ed.stock):'0','aria-label':'Unidades en stock'})),
      ed?h('label',{class:'bz-check'},h('input',{type:'checkbox',id:'bzIActive',checked:ed.activo}),'Disponible para vender'):null,
      h('button',{class:'primarybtn',type:'submit'},ed?'Guardar cambios':'Agregar'),
      ed?h('div',{class:'p-actions',style:'margin-top:8px'},h('button',{class:'btn',type:'button',onclick:()=>{BZ.editItem=null;renderCatalog();}},'Cancelar'),h('button',{class:'btn ghost',type:'button',onclick:()=>{if(confirm('¿Borrar '+itemLabel(ed)+'? Las ventas ya hechas no cambian.')){BZ.editItem=null;bzRun(()=>api().deleteItem(ed.id),'Borrado');}}},'Borrar')):null);
    const sync=()=>{const svc=f.dataset.tipo==='SERVICIO';$('bzIDurWrap').hidden=!svc;$('bzIStockWrap').hidden=svc;$('bzIStock').hidden=!ctrl.checked;};ctrl.onchange=sync;
    f.onsubmit=e=>{e.preventDefault();try{const svc=f.dataset.tipo==='SERVICIO',nombre=$('bzIName').value.trim();if(!nombre)throw new Error('Escribí el nombre.');const precio=amountValue('bzIPrice');
      const stock=!svc&&ctrl.checked?Number($('bzIStock').value):null;if(stock!==null&&!(Number.isInteger(stock)&&stock>=0&&stock<=1e6))throw new Error('El stock tiene que ser un número entero desde 0.');
      const dur=svc?Number($('bzIDur').value):null;if(svc&&!(dur>=5&&dur<=600))throw new Error('La duración va de 5 a 600 minutos.');
      const it={id:ed?ed.id:undefined,negocio_id:BZ.cur.id,tipo:svc?'SERVICIO':'PRODUCTO',nombre,variante:$('bzIVar').value.trim(),categoria:$('bzICat').value.trim(),precio,stock,duracion_min:dur,activo:ed?$('bzIActive').checked:true};
      BZ.editItem=null;bzRun(()=>api().saveItem(it),ed?'Guardado':'Agregado');}catch(err){toast(err.message,true);}};
    ap(grid,f);setTimeout(sync);}
  ap(body,grid);
}

/* ---------- Clientes ---------- */
function renderClients(){
  const body=gate('bz-clients');if(!body)return;
  ap(body,head('Clientes','Quién compra y quién te debe.'));
  const stats={};BZ.ventas.forEach(v=>{if(v.anulada||!v.cliente_id)return;const s=stats[v.cliente_id]=stats[v.cliente_id]||{n:0,t:0,last:'',due:0};s.n++;s.t+=v.total;if(v.fecha>s.last)s.last=v.fecha;s.due+=dueOf(v);});
  const qn=norm(BZ.clientQ),list=BZ.clientes.filter(c=>!qn||norm(c.nombre+' '+c.telefono).includes(qn)).sort((a,b)=>((stats[b.id]||{}).due||0)-((stats[a.id]||{}).due||0)||a.nombre.localeCompare(b.nombre));
  const totalDue=Object.values(stats).reduce((n,s)=>n+s.due,0);
  const lc=h('article',{class:'card'},h('div',{class:'g-head'},h('h2',null,BZ.clientes.length+(BZ.clientes.length===1?' cliente':' clientes')),totalDue?h('span',{class:'bz-due'},'Te deben '+money(totalDue)):null),
    inp({type:'search',placeholder:'Buscar por nombre o teléfono',value:BZ.clientQ,'aria-label':'Buscar cliente',oninput:e=>{BZ.clientQ=e.target.value;clearTimeout(renderClients.t);renderClients.t=setTimeout(()=>{renderClients();const s=document.querySelector('#bz-clients-body input[type=search]');if(s){s.focus();s.setSelectionRange(s.value.length,s.value.length);}},250);}}));
  if(!list.length)ap(lc,h('p',{class:'hint'},BZ.clientes.length?'Nadie coincide.':'Todavía no cargaste clientes.'));
  list.forEach(c=>{const s=stats[c.id]||{n:0,t:0,last:'',due:0},open=BZ.openClient===c.id;
    const tel=c.telefono.replace(/\D/g,''),wa=tel?'https://wa.me/'+(tel.startsWith('0')?'595'+tel.slice(1):tel):null;
    const card=h('div',{class:'bz-client'+(open?' open':'')});
    ap(card,h('button',{type:'button',class:'bz-c-head','aria-expanded':open?'true':'false',onclick:()=>{BZ.openClient=open?null:c.id;renderClients();}},h('div',null,h('b',null,c.nombre),h('small',null,[c.telefono,s.n?s.n+(s.n===1?' compra':' compras')+' · '+money(s.t):'Sin compras recientes',s.last?'Última: '+dmy(dayOf(s.last)):''].filter(Boolean).join(' · '))),s.due?h('span',{class:'bz-due'},'Debe '+money(s.due)):null));
    if(open){const fi=BZ.ventas.filter(v=>v.cliente_id===c.id&&dueOf(v)>0).sort((a,b)=>a.fecha.localeCompare(b.fecha)),det=h('div',{class:'bz-c-body'});
      if(wa)ap(det,h('a',{class:'btn sm',href:wa+(s.due?'?text='+encodeURIComponent('Hola '+c.nombre.split(' ')[0]+', te escribo de '+BZ.cur.nombre+'. Te recuerdo el saldo pendiente de '+money(s.due)+'. ¡Gracias!'):''),target:'_blank',rel:'noopener'},h('span',{html:icon('wa')}),s.due?'Recordar por WhatsApp':'Escribir por WhatsApp'));
      fi.forEach(v=>{const due=dueOf(v),idA='bzCob'+v.id.slice(0,8),idM='bzCobM'+v.id.slice(0,8);
        ap(det,h('div',{class:'bz-fiado'},h('div',null,h('b',null,lineSummary(v)),h('small',null,dmy(dayOf(v.fecha))+' · total '+money(v.total)+(due<v.total?' · ya pagó '+money(v.total-due):''))),h('b',{class:'amt neg'},money(due)),
          h('form',{class:'bz-cobro',autocomplete:'off',onsubmit:e=>{e.preventDefault();let n;try{n=amountValue(idA);}catch(err){return toast(err.message,true);}bzRun(()=>api().cobrar(v.id,n,$(idM).value),'Cobro anotado · '+money(n));}},
            h('label',{class:'sr',for:idA},'Monto a cobrar'),inp({id:idA,inputmode:'numeric',value:fmtNum(due)}),h('label',{class:'sr',for:idM},'Forma de pago'),sel(idM,METODOS.filter(m=>m[0]!=='FIADO'),'TRANSFERENCIA'),h('button',{class:'btn sm primary',type:'submit'},'Cobrar'))));});
      const hist=BZ.ventas.filter(v=>v.cliente_id===c.id&&!v.anulada).sort((a,b)=>b.fecha.localeCompare(a.fecha)).slice(0,6);
      if(hist.length){ap(det,h('h3',{class:'bz-h3'},'Últimas compras'));hist.forEach(v=>ap(det,h('div',{class:'bz-line'},h('span',null,dmy(dayOf(v.fecha))+' · '+lineSummary(v)),h('span',{class:'bz-met m-'+v.metodo.toLowerCase()},MET_LABEL[v.metodo]),h('b',{class:'amt'},money(v.total)))));}
      if(c.notas)ap(det,h('p',{class:'hint'},c.notas));
      const ef=h('details',null,h('summary',null,'Editar datos'),h('form',{autocomplete:'off',onsubmit:e=>{e.preventDefault();const nombre=$('bzCeN').value.trim();if(!nombre)return toast('Escribí el nombre.',true);bzRun(()=>api().saveCliente({...c,nombre,telefono:$('bzCeT').value.trim(),notas:$('bzCeO').value.trim()}),'Guardado');}},
        h('div',{class:'row2'},field('Nombre',inp({id:'bzCeN',maxlength:'80',value:c.nombre})),field('Teléfono',inp({id:'bzCeT',maxlength:'30',inputmode:'tel',value:c.telefono}))),field('Notas',inp({id:'bzCeO',maxlength:'300',value:c.notas})),
        h('div',{class:'p-actions'},h('button',{class:'btn primary',type:'submit'},'Guardar'),owner()?h('button',{class:'btn ghost',type:'button',onclick:()=>{if(confirm('¿Borrar a '+c.nombre+'? Sus ventas quedan sin cliente.'))bzRun(()=>api().deleteCliente(c.id),'Cliente borrado');}},'Borrar'):null)));
      ap(det,ef);ap(card,det);}
    ap(lc,card);});
  const f=h('form',{class:'panel',autocomplete:'off',onsubmit:e=>{e.preventDefault();const nombre=$('bzCnN').value.trim();if(!nombre)return toast('Escribí el nombre.',true);bzRun(()=>api().saveCliente({negocio_id:BZ.cur.id,nombre,telefono:$('bzCnT').value.trim(),notas:$('bzCnO').value.trim()}),'Cliente agregado');}},
    h('h2',null,'Nuevo cliente'),field('Nombre',inp({id:'bzCnN',maxlength:'80',required:true})),field('Teléfono',inp({id:'bzCnT',maxlength:'30',inputmode:'tel',placeholder:'0981 123 456'})),field('Notas',inp({id:'bzCnO',maxlength:'300',placeholder:R().stock?'Ej.: talle L, prefiere negro':'Ej.: corte bajo a los costados'})),h('button',{class:'primarybtn',type:'submit'},'Agregar cliente'));
  ap(body,h('div',{class:'bz-two'},lc,f));
}

/* ---------- Equipo ---------- */
function renderTeam(){
  const body=gate('bz-team');if(!body)return;const r=R();
  ap(body,head('Equipo',owner()?'Invitá a tu equipo. Cada uno entra con su correo y ve solo lo suyo.':null));
  const lc=h('article',{class:'card'},h('h2',null,r.staff));
  BZ.members.forEach(x=>{const row=h('div',{class:'bz-member'},h('span',{class:'bz-av'},(x.nombre||x.email).trim().charAt(0).toUpperCase()),h('div',null,h('b',null,(x.nombre||x.email.split('@')[0])+(x.user_id===BZ.me?' (vos)':'')),h('small',null,x.email)),
      h('span',{class:'pill'+(x.estado==='INVITADO'?' warn':'')},x.rol==='DUENO'?'Dueño':x.estado==='INVITADO'?'Invitado':'Activo'));
    if(owner()&&x.rol!=='DUENO')ap(row,h('button',{type:'button',class:'btn sm ghost',onclick:()=>{if(confirm('¿Quitar a '+(x.nombre||x.email)+' del negocio?'))bzRun(()=>api().removeMember(x.id),'Quitado del equipo');}},'Quitar'));
    ap(lc,row);});
  const grid=h('div',{class:'bz-two'},lc);
  if(owner()){const f=h('form',{class:'panel',autocomplete:'off',onsubmit:e=>{e.preventDefault();const email=$('bzInvE').value.trim().toLowerCase(),nombre=$('bzInvN').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return toast('Revisá el correo.',true);bzRun(()=>api().invite(BZ.cur.id,email,nombre),'Invitación lista para '+email);}},
      h('h2',null,'Invitar'),field('Nombre',inp({id:'bzInvN',maxlength:'60',placeholder:'Ej.: Beto'})),field('Correo',inp({id:'bzInvE',type:'email',inputmode:'email',required:true,placeholder:'nombre@gmail.com'})),
      h('button',{class:'primarybtn',type:'submit'},'Invitar'),
      h('p',{class:'hint'},'Después pasale el link de tegu. Entra con ese correo, toca "Mi negocio" y ya está adentro. Puede anotar ventas, turnos y clientes; no ve lo que venden los demás ni cambia precios.'));
    ap(grid,f);}
  else{const mine=BZ.members.find(x=>x.user_id===BZ.me);ap(grid,h('div',{class:'panel'},h('h2',null,'Tu lugar en '+BZ.cur.nombre),h('p',{class:'hint'},'Anotás ventas, turnos y clientes. El dueño ve el total del negocio.'),mine?h('button',{class:'btn',type:'button',onclick:()=>{if(confirm('¿Salir de '+BZ.cur.nombre+'?'))bzRun(()=>api().removeMember(mine.id),'Saliste del negocio').then(()=>{BZ.cur=null;store.del('tegu_bz_cur');bzLoad();});}},'Salir de este negocio'):null));}
  ap(body,grid);
}

/* ---------- Ajustes / crear negocio ---------- */
function rubroPicker(val,onpick){return h('div',{class:'bz-rubros',role:'radiogroup','aria-label':'Rubro'},...Object.entries(RUBROS).map(([k,r])=>{const b=h('button',{type:'button',role:'radio','aria-checked':k===val?'true':'false',class:'bz-rubro'+(k===val?' active':''),onclick:e=>onpick(k,e.currentTarget)},h('span',{class:'ti',html:icon(r.icon)}),h('b',null,r.label),h('small',null,r.hint));return b;}));}
let newRubro='BARBERIA';
function renderSetup(){
  const body=gate('bz-setup');if(!body)return;
  const create=(title)=>{const f=h('form',{class:'panel bz-create',autocomplete:'off',onsubmit:async e=>{e.preventDefault();const nombre=$('bzNewName').value.trim();if(!nombre)return toast('Escribí el nombre del negocio.',true);
      try{const id=await api().crear(nombre,newRubro);store.set('tegu_bz_cur',id);BZ.cur={id};toast('Listo. '+nombre+' ya está en tegu.');await bzLoad(true);go('bz-caja');}catch(err){bzToast(err);}}},
    h('h2',null,title),field('Nombre del negocio',inp({id:'bzNewName',maxlength:'60',required:true,placeholder:'Ej.: Barbería Don Ana'})),h('div',{class:'field'},h('label',null,'¿De qué es?'),rubroPicker(newRubro,(k,el)=>{newRubro=k;el.parentElement.querySelectorAll('.bz-rubro').forEach(x=>{const on=x===el;x.classList.toggle('active',on);x.setAttribute('aria-checked',on?'true':'false');});})),
    h('p',{class:'hint'},'Con el plan Business tu equipo anota ventas desde su celular y vos ves la caja de todos. Gratis durante tu prueba.'),h('button',{class:'primarybtn',type:'submit'},'Crear negocio'));return f;};
  if(!BZ.cur){ap(body,head('Tu negocio en tegu','Caja, ventas, clientes y equipo, separado de tus finanzas personales.'),create('Creá tu negocio'),h('p',{class:'hint'},'¿Te invitaron a un negocio? Entrá con el correo que te invitaron y se agrega solo.'));return;}
  ap(body,head('Ajustes del negocio'));
  const grid=h('div',{class:'bz-two'});
  if(owner()){let rub=BZ.cur.rubro;const agChk=h('input',{type:'checkbox',id:'bzAgOn'});agChk.checked=agendaOn();
    const f=h('form',{class:'panel',autocomplete:'off',onsubmit:e=>{e.preventDefault();const nombre=$('bzSetName').value.trim();if(!nombre)return toast('Escribí el nombre.',true);bzRun(()=>api().updateNegocio(BZ.cur.id,{nombre,rubro:rub,ajustes:{...(BZ.cur.ajustes||{}),agenda:agChk.checked}}),'Guardado');}},
      h('h2',null,'Datos'),field('Nombre',inp({id:'bzSetName',maxlength:'60',value:BZ.cur.nombre})),h('div',{class:'field'},h('label',null,'Rubro'),rubroPicker(rub,k=>{rub=k;f.querySelectorAll('.bz-rubro').forEach((b,i)=>{const on=Object.keys(RUBROS)[i]===k;b.classList.toggle('active',on);b.setAttribute('aria-checked',on?'true':'false');});agChk.checked=RUBROS[k].agenda;})),
      h('label',{class:'bz-check'},agChk,'Usar agenda de turnos'),h('button',{class:'primarybtn',type:'submit'},'Guardar'));
    ap(grid,f);}
  const side=h('div',{class:'panel'},h('h2',null,BZ.list.length>1?'Tus negocios':'Otro negocio'));
  if(BZ.list.length>1)BZ.list.forEach(n=>ap(side,h('button',{type:'button',class:'bz-switch'+(n.id===BZ.cur.id?' active':''),onclick:()=>{store.set('tegu_bz_cur',n.id);BZ.cur=n;bzLoad(true).then(()=>go('bz-caja'));}},h('span',{html:icon(RUBROS[n.rubro].icon)}),h('b',null,n.nombre),n.id===BZ.cur.id?h('small',null,'Abierto'):null)));
  ap(side,h('details',null,h('summary',null,'Crear otro negocio'),create('Nuevo negocio')));
  if(owner())ap(side,h('button',{class:'btn ghost',type:'button',style:'margin-top:16px;color:var(--neg)',onclick:()=>{const n=prompt('Se borran todas las ventas, clientes y turnos de '+BZ.cur.nombre+'. Escribí el nombre del negocio para confirmar.');if(n===null)return;if(n.trim()!==BZ.cur.nombre)return toast('El nombre no coincide.',true);const id=BZ.cur.id;BZ.cur=null;store.del('tegu_bz_cur');bzRun(()=>api().deleteNegocio(id),'Negocio borrado').then(()=>go(BZ.list.length?'bz-caja':'bz-setup'));}},'Borrar este negocio'));
  ap(grid,side);ap(body,grid);
}

/* ---------- Más ---------- */
function renderMore(){
  const body=gate('bz-more');if(!body)return;
  const t=(page,c,ic,l,cond=true)=>cond?h('button',{class:'tile',type:'button',onclick:()=>go(page)},h('span',{class:'ti',style:'--c:'+c,html:icon(ic)}),h('b',null,l)):null;
  ap(body,head('Más'),h('div',{class:'more-tiles'},t('bz-agenda','#1F3BFF','calendar','Agenda',agendaOn()),t('bz-catalog','#ff9f0a','tag',R().items),t('bz-clients','#30d158','users','Clientes'),t('bz-team','#bf5af2','person','Equipo'),t('bz-setup','#64d2ff','sliders','Ajustes del negocio'),
    h('button',{class:'tile',type:'button',onclick:()=>bzLeave()},h('span',{class:'ti',style:'--c:#ff375f',html:icon('swap')}),h('b',null,'Mis finanzas personales'))));
}

/* ---------- arranque ---------- */
ui();
const _go=go;
window.go=go=function(page){if(BZ_PAGES.includes(page)&&!BZ.on){BZ.on=true;document.documentElement.classList.add('bz');store.set('tegu_mode','bz');if(!BZ.loaded&&!BZ.loading)bzLoad();}
  else if(!BZ_PAGES.includes(page)&&BZ.on&&page!=='more'){BZ.on=false;document.documentElement.classList.remove('bz');store.set('tegu_mode','personal');}
  if(page==='more'&&BZ.on)page='bz-more';
  TAB_FOR['bz-agenda']=agendaOn()?'bz-agenda':'bz-more';TAB_FOR['bz-catalog']=agendaOn()?'bz-more':'bz-catalog';
  bzChrome();_go(page);};
if(store.get('tegu_mode')==='bz'){let tries=0;const w=setInterval(()=>{if(S.ready){clearInterval(w);bzEnter();}else if(++tries>80)clearInterval(w);},250);}
})();
