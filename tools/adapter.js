/* ============ tegu · cuentas de usuario con Supabase ============ */
// La clave pública (anon) puede estar en la web: las reglas de la base solo
// dejan que cada persona lea y escriba sus propios datos.
const TEGU_CFG=window.TEGU_CONFIG||{};
const TEGU_OK=!!(TEGU_CFG.url&&TEGU_CFG.anonKey&&window.supabase);
const TEGU_TIPOS=['INGRESO','GASTO','INVERSION','PAGO TARJETA','PRESTAMO OTORGADO','COBRO PRESTAMO'];
const TEGU_METODOS=['DEBITO','CREDITO','EFECTIVO'];
const TEGU_CATS=['Comida','Supermercado','Transporte','Combustible','Servicios','Salud','Educación','Ropa','Salidas','Suscripciones','Hogar','Mascotas','Regalos','Impuestos','Costos financieros','Aporte Familiar','Salario','Ventas','Otros ingresos','Inversion','Prestamo','Otros'];
const TEGU_BANCOS=['EFECTIVO','UENO','ITAU','CONTINENTAL','FAMILIAR','VISION','BASA','GNB','SUDAMERIS','ATLAS','BNF','INTERFISA','RIO','ZETA','TU FINANCIERA'];
let sb=null,teguUser=null,teguProfile=null,teguEdit=null,teguStartDate='';
function teguPre(m,upto){if(!teguStartDate)return 0;const sm=teguStartDate.slice(0,7);if(sm>m)return upto;if(sm===m)return Math.min(upto,Number(teguStartDate.slice(8))-1);return 0;}
const TEGU_BANK_LABEL={EFECTIVO:'Efectivo',UENO:'ueno',ITAU:'Itaú',CONTINENTAL:'Continental',FAMILIAR:'Familiar',VISION:'Visión',BASA:'BASA',GNB:'GNB',SUDAMERIS:'Sudameris',ATLAS:'Atlas',BNF:'BNF',INTERFISA:'Interfisa',RIO:'Río',ZETA:'Zeta','TU FINANCIERA':'Tu Financiera'};
const teguToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const tTxt=(v,max=500)=>{if(v==null)return '';if(typeof v!=='string')throw new Error('Texto inválido.');const t=v.trim();if(t.length>max)throw new Error('Texto demasiado largo.');return t;};
const tInt=(v,min,max)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw new Error('Importe o cantidad fuera de rango.');return v;};
const tDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||isNaN(Date.parse(v+'T12:00:00Z'))||new Date(v+'T12:00:00Z').toISOString().slice(0,10)!==v)throw new Error('Fecha inválida.');return v;};
const tId=v=>{if(typeof v!=='string'||!/^WEB_[a-zA-Z0-9_-]{15,100}$/.test(v))throw new Error('Identificador inválido.');return v;};
function teguErr(e){
  if(!e)return new Error('Error desconocido.');
  const code=e.code||'',msg=String(e.message||e);
  if(code==='42501'||/row-level security/i.test(msg))return new Error('Tu prueba gratis terminó. Podés ver y descargar tus datos; para seguir anotando, activá tu plan en Mi cuenta.');
  if(code==='PGRST301'||/JWT|not authenticated/i.test(msg)){const x=new Error('Tu sesión venció.');x.auth=true;return x;}
  if(/Failed to fetch|NetworkError|Load failed/i.test(msg))return new Error(navigator.onLine===false?'Sin conexión a internet.':'No se pudo conectar con tegu. Probá de nuevo en un momento.');
  if(code==='23514')return new Error('Algún dato no es válido. Revisá montos, fechas y textos.');
  return new Error(msg);
}
async function q(p){const {data,error}=await p;if(error)throw teguErr(error);return data;}
function teguOptions(){const o=(teguProfile&&teguProfile.settings&&teguProfile.settings.opciones)||{};return {tipos:TEGU_TIPOS.slice(),metodos:TEGU_METODOS.slice(),categorias:Array.isArray(o.categorias)&&o.categorias.length?o.categorias:TEGU_CATS.slice(),cuentas:Array.isArray(o.cuentas)&&o.cuentas.length?o.cuentas:['EFECTIVO']};}
function planCuotas(total,n,primera){tInt(total,1,1e12);tInt(n,1,360);tInt(primera,1,total);if(n===1&&primera!==total)throw new Error('Con una cuota, la primera debe coincidir con el total.');if(n>1&&total-primera<n-1)throw new Error('El total no alcanza para las cuotas restantes.');const regular=n===1?total:Math.floor((total-primera)/(n-1)),ultima=n===1?total:total-primera-regular*(n-2);return {regular,ultima};}
async function allRows(table,order){const out=[];for(let from=0;;from+=1000){const part=await q(sb.from(table).select('*').order(order,{ascending:true}).order('id',{ascending:true}).range(from,from+999));out.push(...part);if(part.length<1000)break;}return out;}
async function teguLoadProfile(){teguProfile=await q(sb.from('profiles').select('*').eq('id',teguUser.id).maybeSingle());if(!teguProfile)throw new Error('No se encontró tu perfil. Cerrá sesión y entrá de nuevo.');teguStartDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion'}).format(new Date(teguProfile.created_at));return teguProfile;}

async function teguObtenerDatos(){
  const hoy=teguToday();
  const [prof,movs,pend,acu,lim,tcs,acts,fij,facs]=await Promise.all([
    teguLoadProfile(),allRows('movimientos','fecha'),
    q(sb.from('pendientes').select('*').eq('estado','PENDIENTE').order('recibido',{ascending:false}).limit(500)),
    q(sb.from('acuerdos').select('*').order('created_at')),q(sb.from('limites').select('*')),
    q(sb.from('tarjetas').select('*').order('updated_at')),q(sb.from('activos').select('*')),
    q(sb.from('fijos').select('*').order('updated_at')),q(sb.from('facturas').select('*'))]);
  const movimientos=movs.map((r,i)=>({id:r.id,fila:i+2,fecha:r.fecha,tipo:r.tipo,categoria:r.categoria,monto:Number(r.monto),cuenta:r.cuenta,metodo:r.metodo,etiqueta:r.etiqueta,detalle:r.detalle,deuda:r.deuda,origen:r.origen,tarjeta:r.tarjeta,fijo:r.fijo}));
  const acuerdos=acu.map((a,i)=>{const x={hoja:a.hoja,fila:i+2,id:a.id,entidad:a.entidad,tipo:a.tipo,fecha:a.fecha,capital:Number(a.capital),cantidad:a.cantidad,primera:Number(a.primera),regular:Number(a.regular),total:Number(a.total),primerPago:a.primer_pago,ultima:Number(a.ultima),notas:a.notas,cuenta:a.cuenta,metodo:a.metodo};x.pagado=movimientos.filter(m=>m.deuda===x.id&&m.tipo==='GASTO'&&m.metodo!=='CREDITO').reduce((s,m)=>s+m.monto,0);x.pendiente=Math.max(0,x.total-x.pagado);x.costo=x.total-x.capital;return x;});
  const days=(a,b)=>Math.round((Date.parse(b+'T12:00:00Z')-Date.parse(a+'T12:00:00Z'))/864e5);
  const activos=acts.map(r=>{const a={...r.data,ID_ACTIVO:r.id};const c=Number(a.COSTO_COMPRA)||0,rate=Number(a.DEPRECIACION_ANUAL)||0,res=Number(a.VALOR_RESIDUAL)||0;const gone=a.FECHA_COMPRA>hoy||(a.ESTADO==='BAJA'&&a.FECHA_BAJA&&a.FECHA_BAJA<=hoy);const v=gone?0:Math.max(res,c*(1-rate*Math.max(0,days(a.FECHA_COMPRA,hoy))/365.25));a.VALOR_ESTIMADO_HOY=Math.round(v);a.DEPRECIACION_ACUMULADA=v?Math.round(c-v):0;return a;});
  let urls={};const withFile=facs.filter(f=>f.archivo);
  if(withFile.length){try{const {data}=await sb.storage.from('comprobantes').createSignedUrls(withFile.map(f=>f.archivo),3600);(data||[]).forEach(d=>{if(d.signedUrl)urls[d.path]=d.signedUrl;});}catch(e){}}
  return {
    finanzas:{acuerdos,limites:lim.map(l=>({mes:l.mes,categoria:l.categoria,limite:Number(l.limite)}))},
    tarjetas:tcs.map(t=>({...t.data,ID_TARJETA:t.id})),activos,
    fijos:fij.map((f,i)=>({...f.data,id:f.id,fila:i+2})),
    facturas:facs.map(f=>({...f.data,id:f.id,archivo:f.archivo?(urls[f.archivo]||''):''})),
    opciones:teguOptions(),movimientos,
    pendientes:pend.map(p=>{const d=new Date(p.recibido);return {id:p.id,fecha:new Intl.DateTimeFormat('en-CA',{timeZone:'America/Asuncion'}).format(d),hora:new Intl.DateTimeFormat('es-PY',{timeZone:'America/Asuncion',hour:'2-digit',minute:'2-digit',hour12:false}).format(d),monto:p.monto==null?null:Number(p.monto),comercio:p.comercio,tipo:p.tipo,categoria:p.categoria,cuenta:p.cuenta,metodo:p.metodo,tarjeta:p.tarjeta,asunto:p.asunto,fragmento:p.fragmento,moneda:p.moneda,origen:p.origen};}),
    gmail:{auto:false,ultima:'',consulta:''},url:'',sheetUrl:'',hoy};
}
async function teguMovimiento(data,origen){
  tId(data.id);tInt(data.monto,1,1e12);tDate(data.fecha);const o=teguOptions();
  [['tipo','tipos'],['categoria','categorias'],['cuenta','cuentas'],['metodo','metodos']].forEach(([k,l])=>{if(!o[l].includes(data[k])&&!(teguEdit&&S.rows.some(r=>r[k]===data[k])))throw new Error('Elegí una opción válida para '+k+'.');});
  const card=tTxt(data.tarjeta||'',120);if(card&&!cards.some(c=>c.ID_TARJETA===card))throw new Error('Tarjeta no encontrada.');
  if((data.metodo==='CREDITO'||data.tipo==='PAGO TARJETA')&&!card)throw new Error('Elegí la tarjeta asociada.');
  if(data.tipo==='PAGO TARJETA'&&data.metodo==='CREDITO')throw new Error('Un pago de tarjeta sale de una cuenta: usá Débito o Efectivo.');
  const row={fecha:data.fecha,tipo:data.tipo,categoria:data.categoria,monto:data.monto,cuenta:data.cuenta,metodo:data.metodo,etiqueta:tTxt(data.etiqueta||''),detalle:tTxt(data.detalle||''),deuda:tTxt(data.deuda||'',120),tarjeta:card,fijo:tTxt(data.fijo||'',120)};
  if(teguEdit){const id=teguEdit;await q(sb.from('movimientos').update(row).eq('id',id));return {ok:true,id};}
  const {error}=await sb.from('movimientos').insert({id:data.id,...row,origen});
  if(error){if(error.code==='23505')return {ok:true,id:data.id,duplicado:true};throw teguErr(error);}
  return {ok:true,id:data.id};
}
async function teguFactura(data){
  tId(data.id);if(!['EMITIDA','RECIBIDA'].includes(data.tipo))throw new Error('Elegí si la factura es emitida o recibida.');
  const estado=data.estado||'VIGENTE';if(!['VIGENTE','ANULADA'].includes(estado))throw new Error('Estado inválido.');
  const numero=tTxt(data.numero||'',15),ruc=tTxt(data.ruc||'',12),nombre=tTxt(data.nombre,200);if(!nombre)throw new Error('Completá el nombre del cliente o proveedor.');
  if(numero&&!/^\d{3}-\d{3}-\d{7}$/.test(numero))throw new Error('El número de factura va así: 001-001-0000123.');
  if(ruc&&!/^\d{3,9}-\d$/.test(ruc))throw new Error('El RUC va con el dígito verificador, por ejemplo 1234567-8.');
  const g10=tInt(data.g10||0,0,1e12),g5=tInt(data.g5||0,0,1e12),ex=tInt(data.exenta||0,0,1e12),total=g10+g5+ex;if(!total)throw new Error('Ingresá el monto de la factura.');
  const id=data.facturaId||'FAC_'+data.id.slice(4);
  const doc={id,fecha:tDate(data.fecha),tipo:data.tipo,numero,ruc,nombre,concepto:tTxt(data.concepto||'',300),g10,g5,exenta:ex,iva10:Math.round(g10/11),iva5:Math.round(g5/21),total,estado,notas:tTxt(data.notas||'',300)};
  if(!data.facturaId){const dup=invoices.find(f=>f.id!==id&&f.tipo===doc.tipo&&numero&&f.numero===numero&&f.ruc===ruc&&f.estado!=='ANULADA');if(dup)throw new Error('Esa factura ya está cargada.');}
  const row={id,data:doc,updated_at:new Date().toISOString()};
  if(data.archivo){const a=data.archivo;if(!['image/jpeg','image/png','application/pdf'].includes(a.mime))throw new Error('Archivo inválido.');
    const bin=Uint8Array.from(atob(a.base64),c=>c.charCodeAt(0));if(bin.length>8*1024*1024)throw new Error('El archivo supera 8 MB.');
    const path=teguUser.id+'/'+id+(a.mime==='application/pdf'?'.pdf':a.mime==='image/png'?'.png':'.jpg');
    const {error}=await sb.storage.from('comprobantes').upload(path,new Blob([bin],{type:a.mime}),{upsert:true,contentType:a.mime});if(error)throw teguErr(error);row.archivo=path;}
  await q(sb.from('facturas').upsert(row));return {ok:true,id};
}
const TEGU_ACTIONS={
  ping:async()=>({ok:true}),
  obtenerDatos:teguObtenerDatos,
  guardarMovimiento:d=>teguMovimiento(d,'WEB'),
  confirmarPendiente:async d=>{if(typeof d.pendienteId!=='string'||!/^PEN_[a-zA-Z0-9_-]{4,120}$/.test(d.pendienteId))throw new Error('Pendiente inválido.');const p=await q(sb.from('pendientes').select('estado,origen').eq('id',d.pendienteId).maybeSingle());if(!p)throw new Error('Ese pendiente ya no existe. Actualizá la bandeja.');if(p.estado==='DESCARTADO')throw new Error('Ese pendiente fue descartado.');const {pendienteId,...m}=d;const r=await teguMovimiento(m,p.origen||'GMAIL');await q(sb.from('pendientes').update({estado:'CONFIRMADO',movimiento_id:m.id}).eq('id',pendienteId));return r;},
  descartarPendiente:async id=>{await q(sb.from('pendientes').update({estado:'DESCARTADO'}).eq('id',id).eq('estado','PENDIENTE'));return {ok:true};},
  borrarMovimiento:async id=>{await q(sb.from('movimientos').delete().eq('id',id));return {ok:true};},
  guardarAcuerdo:async d=>{tId(d.id);if(!['CUOTAS','DEUDAS'].includes(d.hoja))throw new Error('Elegí Cuotas o Deudas.');if(!['PRESTAMO','COMPRA EN CUOTAS','DEUDA'].includes(d.tipo))throw new Error('Tipo inválido.');const capital=tInt(d.capital,1,1e12),total=tInt(d.total,capital,1e12),n=tInt(d.cantidad,1,360),primera=tInt(d.primera,1,total),plan=planCuotas(total,n,primera),entidad=tTxt(d.entidad,200);if(!entidad)throw new Error('Ingresá la entidad o persona.');tDate(d.fecha);tDate(d.primerPago);if(d.primerPago<d.fecha)throw new Error('El primer vencimiento no puede ser anterior al préstamo o compra.');const o=teguOptions();if(!o.cuentas.includes(d.cuenta)||!['DEBITO','EFECTIVO'].includes(d.metodo))throw new Error('Cuenta o método de pago inválido.');const id=(d.hoja==='CUOTAS'?'CUO_':'DEU_')+d.id.slice(4);const {error}=await sb.from('acuerdos').insert({id,hoja:d.hoja,tipo:d.tipo,entidad,fecha:d.fecha,capital,cantidad:n,primera,regular:plan.regular,total,primer_pago:d.primerPago,ultima:plan.ultima,notas:tTxt(d.notas||''),cuenta:d.cuenta,metodo:d.metodo});if(error){if(error.code==='23505')return {ok:true,id,duplicado:true};throw teguErr(error);}return {ok:true,id};},
  guardarLimite:async d=>{if(!d||typeof d.mes!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.mes))throw new Error('Mes inválido.');const limite=tInt(d.limite,0,1e12);if(d.categoria!=='TOTAL'&&!teguOptions().categorias.includes(d.categoria))throw new Error('Categoría inválida.');await q(sb.from('limites').upsert({mes:d.mes,categoria:d.categoria,limite,updated_at:new Date().toISOString()},{onConflict:'user_id,mes,categoria'}));return {ok:true};},
  guardarActivo:async d=>{tId(d.id);const nombre=tTxt(d.nombre),tipo=tTxt(d.tipo);if(!nombre||!['VEHICULO','TECNOLOGIA','EQUIPO','MUEBLES','INMUEBLE','OTRO'].includes(tipo))throw new Error('Completá nombre y tipo.');const costo=tInt(d.costo,1,1e12),residual=tInt(d.residual,0,costo);if(typeof d.tasa!=='number'||!(d.tasa>=0&&d.tasa<=1))throw new Error('La depreciación debe estar entre 0% y 100%.');if(!['ACTIVO','BAJA'].includes(d.estado))throw new Error('Estado inválido.');const hoy=teguToday();tDate(d.fecha);if(d.fecha>hoy)throw new Error('La compra no puede estar en el futuro.');if(d.estado==='BAJA'){tDate(d.baja);if(d.baja<d.fecha||d.baja>hoy)throw new Error('Fecha de baja inválida.');}const id=d.activoId||'ACT_'+d.id.slice(4);await q(sb.from('activos').upsert({id,data:{NOMBRE:nombre,TIPO:tipo,FECHA_COMPRA:d.fecha,COSTO_COMPRA:costo,DEPRECIACION_ANUAL:d.tasa,VALOR_RESIDUAL:residual,ID_DEUDA:tTxt(d.deuda||'',120),ESTADO:d.estado,FECHA_BAJA:d.estado==='BAJA'?d.baja:'',NOTAS:tTxt(d.notas||'')},updated_at:new Date().toISOString()}));return {ok:true,id};},
  guardarTarjeta:async d=>{if(!d||typeof d.id!=='string'||!/^TC_[a-zA-Z0-9_-]{1,100}$/.test(d.id))throw new Error('Tarjeta inválida.');const cur=cards.find(c=>c.ID_TARJETA===d.id);if(!cur)throw new Error('Tarjeta no encontrada.');const next={...cur};delete next.ID_TARJETA;
    const nums=['LIMITE_CREDITO','MANTENIMIENTO_MENSUAL','DEUDA_SALDO_BASE','DEUDA_EXTRACTO','DISPONIBLE_BANCO','PAGO_MINIMO','PAGO_TOTAL_VENCIMIENTO','CUOTAS_FUTURAS_COMPROMETIDAS','INTERESES_COBRADOS_EXTRACTO','COMISIONES_COBRADAS_EXTRACTO'],dates=['FECHA_SALDO_BASE','FECHA_EXTRACTO','PROXIMO_VENCIMIENTO'],rates=['TASA_INTERES','TASA_MORA'],enums={TIPO_TASA:['NOMINAL','EFECTIVA'],PERIODO_TASA:['MENSUAL','ANUAL'],TIPO_TASA_MORA:['NOMINAL','EFECTIVA'],PERIODO_TASA_MORA:['MENSUAL','ANUAL'],ESTADO:['ACTIVA','BLOQUEADA','CANCELADA']};
    nums.forEach(k=>{if(k in d)next[k]=d[k]===''?'':tInt(d[k],0,1e12);});dates.forEach(k=>{if(k in d)next[k]=d[k]===''?'':tDate(d[k]);});rates.forEach(k=>{if(k in d){if(d[k]!==''&&!(typeof d[k]==='number'&&d[k]>=0&&d[k]<=10))throw new Error('Tasa inválida.');next[k]=d[k];}});Object.keys(enums).forEach(k=>{if(k in d){if(d[k]!==''&&!enums[k].includes(d[k]))throw new Error('Opción de tasa o estado inválida.');next[k]=d[k];}});['DIA_CIERRE','DIA_VENCIMIENTO'].forEach(k=>{if(k in d)next[k]=d[k]===''?'':tInt(d[k],1,31);});if('NOTAS' in d)next.NOTAS=tTxt(d.NOTAS);
    await q(sb.from('tarjetas').update({data:next,updated_at:new Date().toISOString()}).eq('id',d.id));return {ok:true,id:d.id};},
  crearTarjeta:async d=>{const banco=tTxt(d.banco,60),nombre=tTxt(d.nombre,60);if(!banco||!nombre)throw new Error('Completá banco y nombre de la tarjeta.');const limite=d.limite?tInt(d.limite,0,1e12):'';const id='TC_'+uuid().slice(4,40).replace(/[^a-zA-Z0-9]/g,'');await q(sb.from('tarjetas').insert({id,data:{BANCO:banco,NOMBRE_TARJETA:nombre,ESTADO:'ACTIVA',LIMITE_CREDITO:limite}}));return {ok:true,id};},
  guardarFijo:async d=>{tId(d.id);const concepto=tTxt(d.concepto);if(!concepto||!['FIJO','UNICO'].includes(d.tipo)||!['ACTIVO','CANCELADO'].includes(d.estado))throw new Error('Completá concepto, frecuencia y estado.');const dia1=tInt(d.dia1,1,31),monto1=tInt(d.monto1,1,1e12),dia2=d.dia2===null?null:tInt(d.dia2,1,31),monto2=dia2===null?null:tInt(d.monto2,1,1e12);const o=teguOptions();if(!o.categorias.includes(d.categoria)||!o.cuentas.includes(d.cuenta)||!o.metodos.includes(d.metodo))throw new Error('Categoría, cuenta o método inválido.');tDate(d.inicio);if(d.fin)tDate(d.fin);if(d.estado==='CANCELADO')tDate(d.cancelacion);if(d.fin&&d.fin<d.inicio||d.estado==='CANCELADO'&&d.cancelacion<d.inicio)throw new Error('Revisá las fechas de vigencia.');const card=tTxt(d.tarjeta||'',120);if(card&&!cards.some(c=>c.ID_TARJETA===card)||d.metodo==='CREDITO'&&!card)throw new Error('Elegí una tarjeta válida.');const id=d.fijoId||'FIJ_'+d.id.slice(4);await q(sb.from('fijos').upsert({id,data:{categoria:d.categoria,concepto,tipo:d.tipo,dia1,dia2,monto1,monto2,total:monto1+(monto2||0),inicio:d.inicio,fin:d.fin||'',estado:d.estado,cuenta:d.cuenta,metodo:d.metodo,tarjeta:card,deuda:tTxt(d.deuda||'',120),notas:tTxt(d.notas||''),cancelacion:d.estado==='CANCELADO'?d.cancelacion:''},updated_at:new Date().toISOString()}));return {ok:true,id};},
  guardarFactura:teguFactura,
  importarGmail:async()=>{throw new Error('La lectura de Gmail llega muy pronto a tegu.');},
  instalarAutomatico:async()=>{throw new Error('Muy pronto.');},desactivarAutomatico:async()=>{throw new Error('Muy pronto.');}
};
async function teguRpc(name,...args){
  if(!sb||!teguUser){const e=new Error('Entrá a tu cuenta para guardar.');e.auth=true;throw e;}
  const fn=TEGU_ACTIONS[name];if(!fn)throw new Error('Acción desconocida.');
  try{return await fn(...args);}catch(e){throw e instanceof Error&&!e.code?e:teguErr(e);}
}

/* ---------- Acceso ---------- */
let authEmail='';
function authStep(step){['authStart','authCodeForm','authWelcome'].forEach(id=>$(id).hidden=id!==step);$('setupDemo').hidden=step==='authWelcome';}
function authMsg(t,err){$('setupStatus').textContent=t||'';$('setupStatus').className='status'+(err?' error':'');}
function showAuth(msg){
  $('setup').hidden=false;document.body.classList.add('lock');authStep('authStart');authMsg(msg,!!msg);
  if(!TEGU_OK){authMsg('tegu todavía no está conectado a su base de datos. Mientras tanto podés ver la demo.',true);$('authEmailForm').hidden=true;return;}
  $('authGoogle').hidden=!TEGU_CFG.google;$('authPasskey').hidden=!teguPkSupported();$('authOr').hidden=!(TEGU_CFG.google||teguPkSupported());$('authPasskeyLbl').textContent=teguPkLabel('Entrar con');
  setTimeout(()=>$('authEmail').focus(),60);
}
async function sendCode(){
  authMsg('Enviando…');$('authSend').disabled=true;
  try{const {error}=await sb.auth.signInWithOtp({email:authEmail,options:{shouldCreateUser:true,emailRedirectTo:location.origin+location.pathname}});if(error)throw error;
    $('authEmailShown').textContent=authEmail;authStep('authCodeForm');authMsg('');setTimeout(()=>$('authCode').focus(),60);}
  catch(e){authMsg(/rate|seconds|too many/i.test(e.message||'')?'Esperá un minuto antes de pedir otro código.':teguErr(e).message,true);}
  finally{$('authSend').disabled=false;}
}
$('authEmailForm').addEventListener('submit',e=>{e.preventDefault();authEmail=$('authEmail').value.trim().toLowerCase();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(authEmail))return authMsg('Revisá tu correo.',true);sendCode();});
$('authResend').onclick=()=>sendCode();
$('authBack').onclick=()=>{authStep('authStart');authMsg('');};
$('authCodeForm').addEventListener('submit',async e=>{e.preventDefault();const token=$('authCode').value.replace(/\D/g,'');if(token.length<6)return authMsg('El código tiene al menos 6 números.',true);
  $('authVerify').disabled=true;authMsg('Entrando…');
  try{const {data,error}=await sb.auth.verifyOtp({email:authEmail,token,type:'email'});if(error)throw error;await teguAfterLogin(data.session);}
  catch(err){authMsg(/expired|invalid/i.test(err.message||'')?'El código no es correcto o venció. Pedí uno nuevo.':teguErr(err).message,true);}
  finally{$('authVerify').disabled=false;}});
$('authGoogle').onclick=async()=>{authMsg('Abriendo Google…');const {error}=await sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+location.pathname}});if(error)authMsg(teguErr(error).message,true);};

function showWelcome(){
  $('setup').hidden=false;document.body.classList.add('lock');authStep('authWelcome');authMsg('');
  $('welName').value=(teguProfile.nombre||'').split(' ')[0];
  const box=$('welBanks');box.replaceChildren(...TEGU_BANCOS.map(b=>h('button',{type:'button',class:'chip'+(b==='EFECTIVO'?' active':''),'data-v':b,onclick:e=>e.currentTarget.classList.toggle('active')},TEGU_BANK_LABEL[b]||b)));
}
$('authWelcome').addEventListener('submit',async e=>{e.preventDefault();
  const nombre=$('welName').value.trim().slice(0,40),cuentas=[...$('welBanks').querySelectorAll('.chip.active')].map(b=>b.dataset.v),otra=$('welOther').value.trim().toUpperCase().slice(0,40);
  if(otra&&!cuentas.includes(otra))cuentas.push(otra);if(!nombre)return authMsg('Contanos tu nombre.',true);if(!cuentas.length)return authMsg('Elegí al menos una cuenta.',true);
  $('welGo').disabled=true;authMsg('Preparando tu tegu…');
  try{const settings={...(teguProfile.settings||{}),onboarded:true,opciones:{cuentas,categorias:TEGU_CATS.slice()}};
    await q(sb.from('profiles').update({nombre,settings}).eq('id',teguUser.id));teguProfile.nombre=nombre;teguProfile.settings=settings;
    $('setup').hidden=true;document.body.classList.remove('lock');demo=false;S.ready=false;await load();toast('¡Listo, '+nombre+'! Anotá tu primer gasto con el botón +');}
  catch(err){authMsg(err.message,true);}finally{$('welGo').disabled=false;}});

async function teguAfterLogin(session){
  if(!session)return showAuth();
  teguUser=session.user;store.del('fc_demo');demo=false;
  try{await teguLoadProfile();}catch(e){return showAuth(e.message);}
  if(!(teguProfile.settings&&teguProfile.settings.onboarded))return showWelcome();
  $('setup').hidden=true;document.body.classList.remove('lock');
  loadFromCache();load();
}
async function teguBoot(){
  if(!TEGU_OK){if(store.get('fc_demo')){demo=true;load();}else showAuth();return;}
  sb=supabase.createClient(TEGU_CFG.url,TEGU_CFG.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'pkce',experimental:{passkey:true}}});
  sb.auth.onAuthStateChange((ev,session)=>{if(ev==='SIGNED_OUT'&&teguUser){teguUser=null;store.del('tegu_cache');location.reload();}else if(ev==='SIGNED_IN'&&session&&!teguUser){teguAfterLogin(session);}});
  const {data:{session}}=await sb.auth.getSession();
  if(session)return teguAfterLogin(session);
  if(store.get('fc_demo')){demo=true;load();}else showAuth();
}

/* ---------- Después de cada lectura ---------- */
function teguDaysLeft(){if(!teguProfile)return null;return Math.ceil((Date.parse(teguProfile.trial_ends_at)-Date.now())/864e5);}
function teguPaid(){return !!(teguProfile&&teguProfile.paid_until&&teguProfile.paid_until>=teguToday());}
function teguBuyLink(){const n=String(TEGU_CFG.whatsapp||'').replace(/\D/g,'');const t='Hola! Quiero activar mi plan de tegu. Mi correo es '+(teguUser?teguUser.email:'');return n?'https://wa.me/'+n+'?text='+encodeURIComponent(t):'mailto:'+(TEGU_CFG.email||'')+'?subject=Plan%20tegu&body='+encodeURIComponent(t);}
function teguAfterData(){
  if(demo||!teguUser||!teguProfile)return;
  teguPkRender();teguPkOffer();
  const name=teguProfile.nombre||'';$('helloName').textContent=name?'Hola, '+name.split(' ')[0]:'Hola';
  const left=teguDaysLeft(),paid=teguPaid(),n=$('notice');
  if(!paid&&left<=0){n.hidden=false;n.className='notice error';n.replaceChildren(h('span',null,'Tu prueba gratis terminó. Tus datos siguen acá: podés verlos y descargarlos. Para seguir anotando, '),h('a',{href:teguBuyLink(),target:'_blank',rel:'noopener'},'activá tu plan'),'.');}
  else if(!paid&&left<=10){n.hidden=false;n.className='notice';n.replaceChildren(h('span',null,'Te '+(left===1?'queda 1 día':'quedan '+left+' días')+' de prueba gratis. '),h('a',{href:teguBuyLink(),target:'_blank',rel:'noopener'},'Elegí tu plan'));}
  $('accEmail').textContent=teguUser.email||'—';$('accName').textContent=name||'—';
  $('accPlan').textContent=paid?'Plan activo':left>0?'Prueba gratis':'Prueba terminada';
  $('accPlanText').textContent=paid?'Tu plan está activo hasta el '+dmy(teguProfile.paid_until)+'.':left>0?'Te '+(left===1?'queda 1 día':'quedan '+left+' días')+' de prueba gratis. Después: 19.900 Gs por mes, o 3, 7 y 12 meses con descuento.':'Tu prueba terminó. Podés ver y descargar todo; para seguir anotando, activá tu plan.';
  $('accBuy').href=teguBuyLink();$('accBuy').textContent=paid?'Renovar mi plan':'Elegir mi plan';
  if(document.activeElement!==$('accCuentas'))$('accCuentas').value=S.opciones.cuentas.join('\n');
  if(document.activeElement!==$('accCats'))$('accCats').value=S.opciones.categorias.join('\n');
  if(document.activeElement!==$('accNameIn'))$('accNameIn').value=name;
}

/* ---------- Mi cuenta ---------- */
$('accLogout').onclick=async()=>{if(!sb)return;await sb.auth.signOut();store.del('tegu_cache');location.reload();};
$('accLists').addEventListener('submit',async e=>{e.preventDefault();if(demo||!teguUser)return financeStatus('accListsStatus','Entrá a tu cuenta para guardar.',true);
  const clean=(v,up)=>[...new Set(v.split('\n').map(x=>x.trim()).filter(Boolean).map(x=>(up?x.toUpperCase():x).slice(0,40)))];
  const cuentas=clean($('accCuentas').value,true),categorias=clean($('accCats').value,false),nombre=$('accNameIn').value.trim().slice(0,40);
  if(!cuentas.length||!categorias.length)return financeStatus('accListsStatus','Dejá al menos una cuenta y una categoría.',true);
  if(cuentas.length>40||categorias.length>80)return financeStatus('accListsStatus','Son demasiadas. Máximo 40 cuentas y 80 categorías.',true);
  try{const settings={...(teguProfile.settings||{}),opciones:{cuentas,categorias}};await q(sb.from('profiles').update({settings,nombre}).eq('id',teguUser.id));teguProfile.settings=settings;teguProfile.nombre=nombre;financeStatus('accListsStatus','Guardado.');await load();}
  catch(err){financeStatus('accListsStatus',err.message,true);}});
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);}
$('accExport').onclick=async()=>{if(demo||!teguUser)return financeStatus('accDataStatus','Entrá a tu cuenta para descargar.',true);
  financeStatus('accDataStatus','Preparando…');
  try{const tables=['movimientos','pendientes','acuerdos','limites','tarjetas','activos','fijos','facturas'],out={exportado:new Date().toISOString(),correo:teguUser.email,perfil:{nombre:teguProfile.nombre,creado:teguProfile.created_at,prueba_hasta:teguProfile.trial_ends_at,plan_hasta:teguProfile.paid_until,ajustes:teguProfile.settings}};
    for(const t of tables)out[t]=await allRows(t,t==='limites'?'mes':'id').catch(async()=>q(sb.from(t).select('*')));
    const f=teguToday();download('tegu-mis-datos-'+f+'.json',JSON.stringify(out,null,2),'application/json');
    const esc=v=>'"'+String(v??'').replace(/"/g,'""')+'"',cols=['fecha','tipo','categoria','monto','cuenta','metodo','detalle','etiqueta','origen'];
    download('tegu-movimientos-'+f+'.csv','﻿'+[cols.join(';')].concat(out.movimientos.map(r=>cols.map(c=>esc(r[c])).join(';'))).join('\n'),'text/csv');
    financeStatus('accDataStatus','Listo: se descargaron dos archivos (todo en JSON y los movimientos para Excel).');}
  catch(err){financeStatus('accDataStatus',err.message,true);}};
$('accDeleteStart').onclick=()=>{if(demo||!teguUser)return financeStatus('accDataStatus','Entrá a tu cuenta primero.',true);$('accDeleteBox').hidden=false;$('accDeleteConfirm').focus();};
$('accDeleteGo').onclick=async()=>{if($('accDeleteConfirm').value.trim().toUpperCase()!=='BORRAR')return financeStatus('accDataStatus','Escribí BORRAR para confirmar.',true);
  $('accDeleteGo').disabled=true;financeStatus('accDataStatus','Borrando tus comprobantes y datos…');
  try{const bucket=sb.storage.from('comprobantes');for(;;){const {data,error}=await bucket.list(teguUser.id,{limit:100});if(error)throw error;if(!data||!data.length)break;const {error:e2}=await bucket.remove(data.map(f=>teguUser.id+'/'+f.name));if(e2)throw e2;if(data.length<100)break;}
    const {error}=await sb.rpc('borrar_mi_cuenta');if(error)throw error;
    ['tegu_cache','fc_prefs','fc_demo'].forEach(k=>store.del(k));try{await sb.auth.signOut({scope:'local'});}catch(e){}
    alert('Tu cuenta y todos tus datos fueron borrados.');location.reload();}
  catch(err){$('accDeleteGo').disabled=false;financeStatus('accDataStatus','No se pudo borrar: '+teguErr(err).message,true);}};

/* ---------- Movimiento: corregir y borrar ---------- */
function teguDetailActions(r){
  if(demo||!teguUser||!r.id)return h('p',{class:'hint'},demo?'En la demo no se puede corregir ni borrar.':'');
  return h('div',{class:'p-actions',style:'margin-top:8px'},
    h('button',{class:'btn',type:'button',onclick:()=>{closeDetail();openAdd({tipo:r.tipo,monto:r.monto,detalle:r.detalle,etiqueta:r.etiqueta,categoria:r.categoria,cuenta:r.cuenta,metodo:r.metodo,tarjeta:r.tarjeta,deuda:r.deuda,fijo:r.fijo,fecha:r.fecha});teguEdit=r.id;$('sheetTitle').textContent='Corregir movimiento';}},'Corregir'),
    h('button',{class:'btn',type:'button',style:'color:var(--neg)',onclick:async e=>{const b=e.currentTarget;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tocá de nuevo para borrar';return;}b.disabled=true;try{await rpc('borrarMovimiento',r.id);closeDetail();toast('Movimiento borrado');await load();}catch(err){b.disabled=false;toast(err.message,true);}}},'Borrar'));
}

/* ---------- Tarjetas: agregar una nueva ---------- */
(function(){const form=$('tcForm');if(!form)return;const box=h('form',{class:'panel',id:'tcNewForm',autocomplete:'off',style:'margin-bottom:16px'},
  h('h2',null,'Agregar tarjeta'),h('div',{style:'height:10px'}),
  h('div',{class:'row'},h('div',{class:'field'},h('label',{for:'tcNewBank'},'Banco'),h('input',{id:'tcNewBank',maxlength:'60',required:true,placeholder:'Ej.: Itaú'})),h('div',{class:'field'},h('label',{for:'tcNewName'},'Nombre'),h('input',{id:'tcNewName',maxlength:'60',required:true,placeholder:'Ej.: Visa Oro'}))),
  h('div',{class:'field'},h('label',{for:'tcNewLimit'},'Límite · Gs (opcional)'),h('input',{id:'tcNewLimit',inputmode:'numeric'})),
  h('button',{class:'btn primary',type:'submit'},'Agregar tarjeta'),h('div',{class:'status',id:'tcNewStatus',role:'status'}));
  form.parentNode.insertBefore(box,form);
  $('tcNewLimit').addEventListener('input',()=>{const v=$('tcNewLimit').value.replace(/\D/g,'');$('tcNewLimit').value=v?fmtNum(Number(v)):'';});
  box.addEventListener('submit',async e=>{e.preventDefault();if(demo||!teguUser)return financeStatus('tcNewStatus','Entrá a tu cuenta para guardar.',true);try{const lim=$('tcNewLimit').value.replace(/\D/g,'');await rpc('crearTarjeta',{banco:$('tcNewBank').value,nombre:$('tcNewName').value,limite:lim?Number(lim):0});box.reset();financeStatus('tcNewStatus','Tarjeta agregada. Completá cierre, vencimiento y extracto abajo.');await load();}catch(err){financeStatus('tcNewStatus',err.message,true);}});
})();

/* ---------- Face ID / huella (llaves de acceso) ---------- */
const teguIsApple=()=>/iPhone|iPad|Macintosh/.test(navigator.userAgent);
function teguPkSupported(){return !!(window.PublicKeyCredential&&sb&&sb.auth.signInWithPasskey);}
function teguPkLabel(prefix){return prefix+' '+(teguIsApple()?'Face ID':'huella o Face ID');}
function teguPkError(e){const n=e&&(e.name||e.code||'')+' '+(e.message||'');if(/NotAllowed|cancel|abort|timed out/i.test(n))return 'Se canceló o no hay una llave de tegu en este dispositivo. Entrá con tu correo y activalo en Mi cuenta.';if(/InvalidState|already/i.test(n))return 'Este dispositivo ya tiene Face ID activado para tu cuenta.';if(/passkey.*(disabled|not enabled)/i.test(n))return 'El acceso con Face ID no está disponible en este momento.';return teguErr(e).message;}
$('authPasskey').onclick=async()=>{authMsg('Esperando tu Face ID…');$('authPasskey').disabled=true;
  try{const {data,error}=await sb.auth.signInWithPasskey();if(error)throw error;if(!data||!data.session)throw new Error('No se pudo entrar.');store.set('tegu_pk','1');await teguAfterLogin(data.session);}
  catch(e){authMsg(teguPkError(e),true);}finally{$('authPasskey').disabled=false;}};
async function teguPkRender(){
  const card=$('accPasskeyCard');if(!card)return;
  if(demo||!teguUser||!teguPkSupported()){card.hidden=!!(teguUser&&!teguPkSupported());$('accPkList').replaceChildren();return;}
  card.hidden=false;$('accPkTitle').textContent=teguPkLabel('Entrar con');
  try{const {data,error}=await sb.auth.passkey.list();if(error)throw error;const list=data||[];
    $('accPkList').replaceChildren(...list.map(k=>h('div',{class:'item'},h('div',{class:'main'},h('div',{class:'title'},k.friendly_name||'Llave de acceso'),h('div',{class:'sub'},'Activada el '+dmy(String(k.created_at).slice(0,10))+(k.last_used_at?' · usada el '+dmy(String(k.last_used_at).slice(0,10)):''))),
      h('button',{class:'btn sm',type:'button',onclick:async e=>{const b=e.currentTarget;if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tocá de nuevo';return;}b.disabled=true;try{const {error}=await sb.auth.passkey.delete({passkeyId:k.id});if(error)throw error;financeStatus('accPkStatus','Quitada. Ese dispositivo ya no entra con Face ID.');teguPkRender();}catch(err){b.disabled=false;financeStatus('accPkStatus',teguPkError(err),true);}}},'Quitar'))));
    $('accPkAdd').textContent=list.length?'Activar en otro dispositivo':'Activar en este dispositivo';}
  catch(e){$('accPkList').replaceChildren();}
}
$('accPkAdd').onclick=async()=>{if(demo||!teguUser)return financeStatus('accPkStatus','Entrá a tu cuenta primero.',true);
  financeStatus('accPkStatus','Seguí las instrucciones de tu dispositivo…');
  try{const name=(teguIsApple()?(/iPhone/.test(navigator.userAgent)?'iPhone':/iPad/.test(navigator.userAgent)?'iPad':'Mac'):(/Android/.test(navigator.userAgent)?'Android':'Computadora'));
    const {error}=await sb.auth.registerPasskey({friendlyName:name});if(error)throw error;store.set('tegu_pk','1');financeStatus('accPkStatus','¡Listo! La próxima vez tocá "'+teguPkLabel('Entrar con')+'".');teguPkRender();}
  catch(e){financeStatus('accPkStatus',teguPkError(e),true);}};
// Ofrecerlo una sola vez después de entrar con el correo
function teguPkOffer(){if(demo||!teguUser||!teguPkSupported()||store.get('tegu_pk')||store.get('tegu_pk_asked'))return;store.set('tegu_pk_asked','1');
  setTimeout(()=>{const n=$('notice');if(!n.hidden)return;n.hidden=false;n.className='notice';n.replaceChildren(h('span',null,'Entrá más rápido la próxima vez. '),h('button',{class:'btn sm',type:'button',onclick:async()=>{n.hidden=true;go('settings');$('accPkAdd').click();}},teguPkLabel('Activar')),h('button',{class:'btn sm ghost',type:'button',onclick:()=>{n.hidden=true;}},'Ahora no'));},1500);}
