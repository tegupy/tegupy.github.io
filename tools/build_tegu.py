#!/usr/bin/env python3
"""Genera tegu/index.html (versión multiusuario con Supabase) a partir de index.html."""
src = '/home/claude/finanzas/index.html'
import sys
out = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/finanzas/tegu/index.html'
ROOT_SITE = len(sys.argv) > 1
s = open(src).read()


def rep(a, b, cnt=1):
    global s
    n = s.count(a)
    assert n == cnt, (n, a[:90])
    s = s.replace(a, b)


# ---------- cabecera ----------
rep('<title>tegu</title>', '<title>tegu</title>\n<meta name="robots" content="noindex">')
rep('<link rel="manifest" href="manifest.webmanifest">', '<link rel="manifest" href="manifest.webmanifest">\n<script src="config.js?v='+__import__('time').strftime('%Y%m%d%H%M')+'"></script>\n<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js"></script>')

# ---------- pantalla de acceso (reemplaza "Conectá tu hoja") ----------
i = s.index('<div id="setup" class="setup" hidden>')
j = s.index('<div class="app">')
SYM = '<svg class="tegu-sym" viewBox="8 8 49 49" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M15 9h34a6 6 0 0 1 0 12H15a6 6 0 0 1 0-12zM18.5 12.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z"/><path d="M32 21v17c0 11 9 17 19 13" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round"/><path d="M26 29.5l-6 3.5M38 29.5l6 3.5" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>'
AUTH = '''<div id="setup" class="setup" hidden>
  <div class="setup-box auth-box">
    <div class="auth-logo">''' + SYM + '''<span>tegu</span></div>
    <div id="authStart">
      <h1>Tu plata, bajo control.</h1>
      <p class="hint" style="margin:6px 0 18px">Anotá tus gastos en segundos y mirá a dónde va tu plata. 45 días gratis, sin tarjeta.</p>
      <button class="btn block auth-google" type="button" id="authGoogle" hidden><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.5-2.7c-1 .7-2.3 1.1-3.8 1.1-2.9 0-5.4-2-6.3-4.6H2.1v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.7 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.1 7.1l3.6 2.8C6.6 7.4 9.1 5.4 12 5.4z"/></svg>Entrar con Google</button>
      <button class="btn block auth-google" type="button" id="authPasskey" hidden><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 3H5a2 2 0 0 0-2 2v2M17 3h2a2 2 0 0 1 2 2v2M7 21H5a2 2 0 0 1-2-2v-2M17 21h2a2 2 0 0 0 2-2v-2M9 9v1M15 9v1M12 9v4h-1M9 16c1.6 1.3 4.4 1.3 6 0"/></svg><span id="authPasskeyLbl">Entrar con Face ID</span></button>
      <div class="auth-or" id="authOr" hidden><span>o con tu correo</span></div>
      <form id="authEmailForm" autocomplete="on">
        <div class="field"><label for="authEmail">Tu correo</label><input id="authEmail" type="email" inputmode="email" autocomplete="email" required placeholder="nombre@gmail.com"></div>
        <button class="primarybtn" id="authSend" type="submit">Enviarme un código</button>
      </form>
    </div>
    <form id="authCodeForm" hidden autocomplete="off">
      <h1>Revisá tu correo</h1>
      <p class="hint" style="margin:6px 0 18px">Te mandamos un correo a <b id="authEmailShown"></b>. Tocá el botón del correo para entrar, en este mismo navegador, o escribí acá el código si viene uno. Si no lo ves, mirá en Spam o Promociones.</p>
      <div class="field"><label for="authCode">Código</label><input id="authCode" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456" class="auth-code"></div>
      <button class="primarybtn" id="authVerify" type="submit">Entrar</button>
      <div class="auth-links"><button type="button" class="link" id="authResend">Reenviar código</button><button type="button" class="link" id="authBack">Usar otro correo</button></div>
    </form>
    <form id="authWelcome" hidden autocomplete="off">
      <h1>¡Bienvenido a tegu!</h1>
      <p class="hint" style="margin:6px 0 18px">Dos datos y empezás. Lo podés cambiar cuando quieras en Mi cuenta.</p>
      <div class="field"><label for="welName">¿Cómo te llamamos?</label><input id="welName" maxlength="40" required autocomplete="given-name" placeholder="Tu nombre"></div>
      <div class="field"><label>¿Dónde tenés tu plata?</label><div class="chips wel-chips" id="welBanks"></div></div>
      <div class="field"><label for="welOther">¿Otra cuenta? Escribila</label><input id="welOther" maxlength="40" placeholder="Ej.: Cooperativa Universitaria"></div>
      <button class="primarybtn" id="welGo" type="submit">Empezar mis 45 días gratis</button>
    </form>
    <div class="status" id="setupStatus" role="status"></div>
    <button class="btn ghost block" type="button" id="setupDemo" style="margin-top:10px">Ver una demo con datos de ejemplo</button>
    <p class="hint auth-legal">Al entrar aceptás la <a href="privacidad.html" target="_blank" rel="noopener">política de privacidad</a>. Tus datos son solo tuyos: nadie más los ve.</p>
  </div>
</div>
'''
s = s[:i] + AUTH + s[j:]

# ---------- textos y navegación ----------
rep('<h1>Hola, Thiago</h1>', '<h1 id="helloName">Hola</h1>')
rep('<button class="nav-item" data-page="settings" data-icon="zap" title="Automatización"><span class="lbl">Automatización</span></button>',
    '<button class="nav-item" data-page="settings" data-icon="zap" title="Mi cuenta"><span class="lbl">Mi cuenta</span></button>')
rep('<button class="tile" data-goto="settings"><span class="ti" style="--c:#64d2ff" data-icon="zap"></span><b>Automatización</b></button>',
    '<button class="tile" data-goto="settings"><span class="ti" style="--c:#64d2ff" data-icon="zap"></span><b>Mi cuenta</b></button>')
rep('''      <div class="page-head"><div><div class="eyebrow">Sistema</div><h1>Automatización</h1></div></div>
      <div class="grid g-2" style="align-items:start">''', '''      <div class="page-head"><div><div class="eyebrow">Tu cuenta</div><h1>Mi cuenta</h1></div></div>
      <div class="grid g-2" style="align-items:start;margin-bottom:16px">
        <div class="card">
          <div class="card-head"><h2>Tu cuenta</h2><span class="pill" id="accPlan">—</span></div>
          <div class="detail-row"><span>Correo</span><span id="accEmail">—</span></div>
          <div class="detail-row"><span>Nombre</span><span id="accName">—</span></div>
          <p class="hint" id="accPlanText"></p>
          <div class="p-actions"><a class="btn primary" id="accBuy" href="#" target="_blank" rel="noopener">Elegir mi plan</a><button class="btn" type="button" id="accLogout">Cerrar sesión</button></div>
        </div>
        <form class="card" id="accLists" autocomplete="off">
          <h2>Tus cuentas y categorías</h2>
          <p class="hint" style="margin-top:4px">Una por línea. Las que ya usaste en movimientos se mantienen en tu historial.</p>
          <div class="row"><div class="field"><label for="accCuentas">Cuentas</label><textarea id="accCuentas" rows="7" maxlength="1500"></textarea></div><div class="field"><label for="accCats">Categorías</label><textarea id="accCats" rows="7" maxlength="3000"></textarea></div></div>
          <div class="field"><label for="accNameIn">Tu nombre</label><input id="accNameIn" maxlength="40"></div>
          <button class="btn primary" id="accListsSave" type="submit">Guardar cambios</button><div class="status" id="accListsStatus" role="status"></div>
        </form>
        <div class="card">
          <h2>Tus datos</h2>
          <p class="hint" style="margin-top:4px">Descargá todo lo que guardaste cuando quieras. Si borrás tu cuenta, se eliminan tus datos y tus comprobantes para siempre.</p>
          <div class="p-actions"><button class="btn" type="button" id="accExport">Descargar mis datos</button><button class="btn" type="button" id="accDeleteStart" style="color:var(--neg)">Borrar mi cuenta</button></div>
          <div id="accDeleteBox" hidden style="margin-top:12px"><label for="accDeleteConfirm">Escribí BORRAR para confirmar</label><div class="row" style="align-items:center"><input id="accDeleteConfirm" autocomplete="off"><button class="btn" type="button" id="accDeleteGo" style="background:var(--neg);color:#fff;border-color:var(--neg)">Borrar todo</button></div></div>
          <div class="status" id="accDataStatus" role="status"></div>
        </div>
        <div class="card" id="accPasskeyCard">
          <h2 id="accPkTitle">Entrar con Face ID</h2>
          <p class="hint" style="margin-top:4px" id="accPkHint">Activalo una vez en cada dispositivo y la próxima vez entrás con la cara o la huella, sin códigos. La llave queda guardada en tu teléfono (y en tu llavero de iCloud o Google), nunca en tegu.</p>
          <div class="list" id="accPkList"></div>
          <div class="p-actions"><button class="btn primary" type="button" id="accPkAdd">Activar en este dispositivo</button></div>
          <div class="status" id="accPkStatus" role="status"></div>
        </div>
        <div class="card">
          <h2>Avisos automáticos</h2>
          <p class="hint" style="margin-top:4px">Muy pronto: los avisos de tu banco por Gmail o SMS y los pagos con NFC del iPhone van a llegar solos a Por confirmar. Mientras tanto, usá "Leer comprobante" para cargar en segundos.</p>
        </div>
      </div>
      <div class="grid g-2 tegu-legacy" style="align-items:start" hidden>''')

# ---------- detalle de movimiento: corregir y borrar ----------
rep("h('p',{class:'hint'},'Para corregir o borrar este movimiento, editá la fila '+r.fila+' de MOVIMIENTOS en tu hoja.'));",
    "teguDetailActions(r));")
rep("if(!pid&&S.rows.some(r=>sameMovement(r,draft))&&", "if(!pid&&!teguEdit&&S.rows.some(r=>sameMovement(r,draft))&&")
rep("function openAdd(pre={}){\n  $('receiptBox').hidden=true;", "function openAdd(pre={}){\n  teguEdit=null;$('receiptBox').hidden=true;")
rep("function closeAdd(){if(busy)return;$('sheet').hidden=true;", "function closeAdd(){if(busy)return;teguEdit=null;$('sheet').hidden=true;")

# ---------- conexión: rpc, demo, caché ----------
rep("let demo=!inGas&&!(api.url&&api.key);", "let demo=true;")
rep('''function rpc(name,...args){
  if(inGas)''', '''function rpc(name,...args){
  return teguRpc(name,...args);
  if(inGas)''')
rep("if(!demo&&!inGas)store.set('fc_cache',JSON.stringify(data));", "if(!demo&&teguUser)store.set('tegu_cache',JSON.stringify({uid:teguUser.id,data}));teguAfterData();")
rep("function loadFromCache(){try{const c=store.get('fc_cache');if(c)applyData(JSON.parse(c));}catch(e){}}",
    "function loadFromCache(){try{const c=JSON.parse(store.get('tegu_cache')||'null');if(c&&teguUser&&c.uid===teguUser.id){applyData(c.data);teguAfterData();}}catch(e){}}")
rep("if(e.auth){showSetup('La clave ya no es válida. Ingresala de nuevo.');return;}", "if(e.auth){showAuth('Tu sesión venció. Entrá de nuevo.');return;}")
rep("inGas?null:h('button',{class:'btn sm',type:'button',onclick:()=>showSetup()},'Conectar mi hoja')", "h('button',{class:'btn sm',type:'button',onclick:()=>{store.del('fc_demo');showAuth();}},'Crear mi cuenta gratis')")
# el formulario viejo de conexión ya no existe
i = s.index("$('setupForm').addEventListener('submit',async e=>{")
j = s.index("$('setupDemo').onclick=")
s = s[:i] + s[j:]
rep("function showSetup(msg){\n  $('setup').hidden=false;document.body.classList.add('lock');\n  $('setupUrl').value=api.url||store.get('fc_api_url')||'';$('setupKey').value='';\n  $('setupStatus').textContent=msg||'';$('setupStatus').className='status'+(msg?' error':'');\n  setTimeout(()=>($('setupUrl').value?$('setupKey'):$('setupUrl')).focus(),50);\n}",
    "function showSetup(msg){showAuth(msg);}")
rep("$('setupDemo').onclick=()=>{store.set('fc_demo','1');$('setup').hidden=true;document.body.classList.remove('lock');load();};",
    "$('setupDemo').onclick=()=>{store.set('fc_demo','1');demo=true;$('setup').hidden=true;document.body.classList.remove('lock');load();};")
# no se registra otro service worker y el arranque lo hace tegu
rep("if(!inGas&&'serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});\nif(!inGas&&demo&&!store.get('fc_demo'))showSetup();else{if(!demo&&!inGas)loadFromCache();load();}",
    ("if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});\n" if ROOT_SITE else "")+"teguBoot();")

rep("if(!future&&!has)missing.push(date);","if(!future&&!has&&!(teguStartDate&&date<teguStartDate))missing.push(date);")
rep("{const upto=m===S.hoy.slice(0,7)?Number(S.hoy.slice(8)):m<S.hoy.slice(0,7)?days:0,withRec=upto-missing.length;","{const upto0=m===S.hoy.slice(0,7)?Number(S.hoy.slice(8)):m<S.hoy.slice(0,7)?days:0,upto=Math.max(0,upto0-teguPre(m,upto0)),withRec=Math.max(0,upto-missing.length);")
s=s.replace('href="icons/','href="icons/' if ROOT_SITE else 'href="../icons/')
ADAPTER = open('/home/claude/tegu/adapter.js').read()
rep("\n/* ============ Vista de prueba (solo fuera de Apps Script) ============ */", "\n" + ADAPTER + "\n/* ============ Vista de prueba (solo fuera de Apps Script) ============ */")

CSS = '''
/* ===== Acceso tegu ===== */
.auth-box{max-width:420px}
.auth-logo{display:flex;align-items:center;gap:10px;color:var(--marino);margin-bottom:26px}
html:not(.light) .auth-logo{color:var(--text)}
.auth-logo .tegu-sym{width:40px;height:40px}
html:not(.light) .auth-logo .tegu-sym{color:var(--lima)}
.auth-logo span{font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:34px;letter-spacing:-.03em}
.auth-box h1{font-size:28px}
.auth-google{display:flex;align-items:center;justify-content:center;gap:10px;background:var(--surface);border:1px solid var(--line);min-height:50px;font-weight:600}
.auth-or{display:flex;align-items:center;gap:12px;color:var(--muted);font-size:13px;margin:16px 0}
.auth-or::before,.auth-or::after{content:"";flex:1;height:1px;background:var(--line)}
.auth-code{font-size:26px;letter-spacing:.3em;text-align:center;font-family:'Space Grotesk',sans-serif}
.auth-links{display:flex;justify-content:space-between;margin-top:12px}
.auth-legal{margin-top:18px;font-size:12.5px;text-align:center}
.wel-chips{display:flex;flex-wrap:wrap;gap:8px}
.wel-chips .chip.active{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}
.tegu-legacy{display:none!important}
textarea{width:100%;box-sizing:border-box;font:inherit;background:var(--surface-2);color:var(--text);border:1px solid var(--line);border-radius:14px;padding:10px 12px;resize:vertical}
'''
s = s[:s.rindex('</style>')] + CSS + s[s.rindex('</style>'):]
open(out, 'w').write(s)
print('ok', len(s))
