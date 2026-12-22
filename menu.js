/* ============ tegu · menú simple con subsecciones ============
   El menú muestra pocas secciones; dentro de cada una, pestañas arriba. */
(function(){
const GROUPS=[
  {parent:'mov',tabs:[['mov','Registros'],['inbox','Por confirmar',true]]},
  {parent:'plan',tabs:[['plan','Resumen'],['fixed','Gastos fijos'],['debt','Cuotas y deudas'],['budget','Límites'],['goals','Metas']]},
  {parent:'tc',tabs:[['tc','Tarjetas'],['assets','Activos']]},
  {parent:'settings',tabs:[['settings','Mi cuenta'],['customize','Personalizar']]}
];
const groupOf=p=>GROUPS.find(g=>g.tabs.some(t=>t[0]===p));
GROUPS.forEach(g=>g.tabs.forEach(([page])=>{
  const sec=$('page-'+page);if(!sec)return;
  const bar=h('nav',{class:'subnav','aria-label':'Secciones'},...g.tabs.map(([p,l,badge])=>h('button',{type:'button',class:'subnav-btn','data-sub':p,'aria-current':p===page?'page':null,onclick:()=>go(p)},l,badge?h('span',{class:'badge','data-badge':'',hidden:true},'0'):null)));
  if(p0(bar,page))sec.prepend(bar);
}));
function p0(bar,page){bar.querySelectorAll('[data-sub]').forEach(b=>b.classList.toggle('active',b.dataset.sub===page));return true;}
Object.assign(TAB_FOR,{inbox:'mov',fixed:'more',debt:'more',budget:'more',goals:'more',assets:'more',customize:'more'});
function sync(){
  const g=groupOf(currentPage);
  document.querySelectorAll('.sidebar .nav-item[data-page]:not(.bz-nav)').forEach(b=>{const on=b.dataset.page===currentPage||!!(g&&b.dataset.page===g.parent);b.classList.toggle('active',on);});
  const n=(S.pendientes||[]).length;document.querySelectorAll('.subnav [data-badge]').forEach(b=>{b.textContent=n;b.hidden=!n;});
  const cur=$('page-'+currentPage);if(cur){const a=cur.querySelector('.subnav-btn.active');if(a&&a.scrollIntoView)a.parentElement.scrollLeft=Math.max(0,a.offsetLeft-16);}
}
const g0=go;window.go=go=function(p){g0(p);sync();};
sync();
})();
