/* 應用進入點：載入資料、分頁路由、佈景切換 */
(function (global) {
  'use strict';
  const C = global.Core;

  const VIEWS = [
    { id: 'atlas', label: '海流與水文', render: atlas },
    { id: 'overview', label: '總覽', render: () => global.Pages.overview() },
    { id: 'map', label: '水平分布圖', render: () => global.MapView.render() },
    { id: 'profile', label: '垂直剖面', render: () => global.Profile.render() },
    { id: 'section', label: '斷面分析', render: () => global.Section.render() },
    { id: 'stats', label: '統計報表', render: () => global.Stats.render() },
    { id: 'data', label: '資料下載與 API', render: () => global.Pages.dataPage() },
    { id: 'doc', label: '資料說明', render: () => global.Pages.docPage() }
  ];
  let current = 'overview';
  let booted = false;

  async function go(id, force) {
    if (!VIEWS.some(v => v.id === id)) id = 'overview';
    if (id === current && !force && document.getElementById('view-' + id).dataset.done) {
      return;
    }
    current = id;
    document.querySelectorAll('nav.tabs button').forEach(b =>
      b.setAttribute('aria-selected', b.dataset.view === id));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + id));
    if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id);
    const v = VIEWS.find(x => x.id === id);
    C.busy(true);
    try { await v.render(); document.getElementById('view-' + id).dataset.done = '1'; }
    catch (e) {
      console.error(e);
      document.getElementById('view-' + id).innerHTML =
        `<div class="card"><h3>載入失敗</h3><p class="small">${e.message}</p></div>`;
    }
    finally { C.busy(false); setTimeout(C.resizeAll, 50); }
  }

  function render() {
    document.querySelectorAll('.view').forEach(v => delete v.dataset.done);
    go(current, true);
  }

  function applyTheme(t) {
    if (t === 'auto') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('twctd-theme', t); } catch (e) { }
    document.getElementById('theme-btn').textContent = t === 'dark' ? '☾' : (t === 'light' ? '☀' : '◐');
    document.getElementById('theme-btn').title = '佈景：' + ({ auto: '跟隨系統', light: '淺色', dark: '深色' })[t];
    if (booted) C.redrawAll();
  }

  async function boot() {
    C.busy(true);
    try {
      const [man, st, dc, da] = await Promise.all([
        C.getJSON('data/manifest.json'),
        C.getJSON('data/stats.json'),
        C.getJSON('data/derived_ctd.json'),
        C.getJSON('data/derived_adcp.json')
      ]);
      C.S.manifest = man; C.S.stats = st;
      C.S.derived.ctd = dc; C.S.derived.adcp = da;
    } catch (e) {
      document.getElementById('app').innerHTML =
        `<div class="card"><h3>資料載入失敗</h3><p>${e.message}</p>
         <p class="small muted">請確認 <code>data/</code> 目錄下的檔案已一併部署。</p></div>`;
      C.busy(false); return;
    } finally { C.busy(false); }

    const nav = document.getElementById('tabs');
    nav.innerHTML = VIEWS.map(v => `<button data-view="${v.id}" role="tab" aria-selected="false">${v.label}</button>`).join('');
    nav.querySelectorAll('button').forEach(b => b.onclick = () => go(b.dataset.view));
    document.getElementById('app').innerHTML =
      VIEWS.map(v => `<section class="view" id="view-${v.id}" role="tabpanel"></section>`).join('');

    let theme = 'auto';
    try { theme = localStorage.getItem('twctd-theme') || 'auto'; } catch (e) { }
    applyTheme(theme);
    document.getElementById('theme-btn').onclick = () => {
      const order = ['auto', 'light', 'dark'];
      const cur = (localStorage.getItem('twctd-theme') || 'auto');
      applyTheme(order[(order.indexOf(cur) + 1) % 3]);
    };
    window.addEventListener('hashchange', () => go(location.hash.slice(1) || 'atlas'));
    window.addEventListener('resize', () => { clearTimeout(boot._t); boot._t = setTimeout(C.resizeAll, 180); });
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (booted && !document.documentElement.getAttribute('data-theme')) C.redrawAll();
    });
    document.getElementById('gen-time').textContent = (C.S.manifest.generated || '').replace('T', ' ').replace('Z', ' UTC');

    await go(location.hash.slice(1) || 'atlas', true);
    booted = true;
  }

  global.App = { go, render, boot };
  document.addEventListener('DOMContentLoaded', boot);
})(window);

function atlas(){
const root=document.getElementById('view-atlas')
if(root.children.length)return
root.innerHTML=`<style>
#view-atlas{color:#e1f1fa;background:#081e32;border-radius:18px;padding:clamp(12px,2vw,24px);font-size:14px;line-height:1.6;--sea:#61ead1}
#view-atlas :is(button,select){background:#14364d;color:#e7f6ff;border:1px solid #30526a;border-radius:9px;cursor:pointer;padding:8px 12px;font:inherit}
#view-atlas button:is(:hover,.on){background:var(--sea);color:#082432}
#view-atlas .row{display:flex;align-items:center;min-width:0;gap:7px;flex-wrap:wrap;margin:8px 0}
#view-atlas .panel{background:#102d43;padding:16px;border-radius:14px;min-width:0}
#view-atlas .layout{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(285px,1fr);gap:16px;margin-top:15px}
#view-atlas small,#view-atlas summary{font-size:13px;color:#b5d0e1}
#view-atlas strong{font-size:22px;color:white}
#view-atlas svg{display:block;width:100%}
#view-atlas summary{cursor:pointer}
#view-atlas [data-i]{cursor:pointer}
#view-atlas [data-i]:hover{stroke:white}
#view-atlas input{max-width:100%}
@media(max-width:780px){#view-atlas .layout{grid-template-columns:100%}#view-atlas :is(button,select){padding:7px 9px}}
</style>
<div class="row"><strong style="margin-right:auto">臺灣周邊海域 <span style="color:var(--sea)">流場與水文</span></strong><div class="row" id="variables"></div></div>
<div class="row"><select aria-label="時間分組" id="group"><option>全年與四季</option><option>月別推估</option></select><div class="row" id="periods"></div><button id="playAtlas">▶ 播放</button><select style="margin-left:auto" aria-label="深度或壓力" id="layerAtlas"></select></div>
<div id="scopeAtlas" style="color:#ffd48a"></div>
<div class="layout"><div class="panel" style="background:#061829"><div class="row" style="justify-content:space-between"><b id="captionAtlas"></b><small id="countAtlas"></small></div><div id="ocean"></div><div id="keyAtlas"></div></div>
<div class="panel"><small>選取網格　/　點選地圖查看剖面</small><div id="detailAtlas" aria-live="polite"></div><div class="row"><button id="csvAtlas">匯出圖層 CSV</button><button id="fullAtlas">進階分布圖 ↗</button></div>
<details><summary>匯入 ADCP 月均資料與計算說明</summary>
<p>每月、每格、每深度一筆。CSV 首列為 lon,lat,month,z,u,v（東經、北緯、1–12 月、m、東向及北向 m/s），僅在本機讀取。請使用已品管的月平均分量。</p><input type="file" accept=".csv" id="fileAtlas"><div id="statusAtlas"></div>
<p>推估以 1、4、7、10 月代表冬、春、夏、秋，按月線性內插同格同層的 u、v，再合成流速與流向。缺任一必要分量即留白。無法解析季內變動或潮流。</p></details></div></div>`
const $=id=>root.querySelector('#'+id), vars=['ADCP 流場','CTD 水溫','鹽度','密度 σt'], keys=['uv','t','s','sig'], units=['m/s','°C','PSU','kg/m³'], seasons=['全年','冬季','春季','夏季','秋季'], months=Array.from({length:12},(_,i)=>`${i+1} 月`)
let k=0,g=0,p=1,z=30,point=[122,24],timer,rev=0,local=[],rows=[],current
function buttons(id,arr,index,cb){
 $(id).innerHTML=arr.map((s,i)=>`<button class="${index===i?'on':''}" aria-pressed="${index===i}">${s}</button>`).join('')
 Array.from($(id).children).forEach((b,i)=>b.onclick=()=>{stop();cb(i);draw()})
}
function stop(){clearInterval(timer);timer=null;$('playAtlas').textContent='▶ 播放'}
$('playAtlas').onclick=()=>{if(timer)return stop()
 $('playAtlas').textContent='Ⅱ 暫停'
 timer=setInterval(()=>{if(!root.classList.contains('active'))return stop();p=g?(p+1)%12:p%4+1;draw()},1800)}
$('group').onchange=e=>{stop();if(g===2||e.target.selectedIndex===2){first=true;z=e.target.selectedIndex===2?local[0].d:30}g=e.target.selectedIndex;p=g?0:1;draw()}
$('layerAtlas').onchange=e=>{stop();z=+e.target.value;draw()}
$('fullAtlas').onclick=()=>App.go('map')
$('fileAtlas').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
 const lines=(await f.text()).trim().split(/\r?\n/),seen=new Set()
 if(lines.shift().trim()!=='lon,lat,month,z,u,v'||!lines.length)throw Error()
 const data=lines.map(l=>{
 const a=l.split(','),[x,y,m,d,u,v]=a.map(Number),id=[x,y,m,d].join()
 if(a.length!==6||a.some(s=>!s.trim()||!Number.isFinite(+s))||!Number.isInteger(m)||m<1||m>12||d<0||x<0||x>180||Math.abs(y)>90||seen.has(id))throw Error()
 seen.add(id);return {x,y,m,d,u,v}})
 first=true;local=data;stop();k=0;g=2;p=data[0].m-1;z=data[0].d
 if(!$('group').options[2])$('group').add(new Option('月別匯入'))
 $('statusAtlas').textContent=`已讀取 ${data.length} 筆`;draw()
 }catch{$('statusAtlas').textContent='格式錯誤或網格重複，未更新。'}
}
const bearing=r=>r.val? (Math.atan2(r.u,r.v)*180/Math.PI+360)%360:null
const X=x=>44+(x-117)*64,Y=y=>30+(27-y)*70
function drawMap(){
 const unit=units[k],label=(g?months:seasons)[p]+(g===1?' · 季均推估':g===2?' · 匯入':'')
 $('captionAtlas').textContent=`${label}　${vars[k]}　${z} ${k?'dbar':'m'}`
 $('countAtlas').textContent=`${rows.length} 格`
 const vals=rows.map(r=>r.val).sort((a,b)=>a-b)
 const lo=k?Math.floor(vals[0]*10)/10:0,hi=k?Math.max(lo+.1,Math.ceil(vals.at(-1)*10)/10):1.5
 const palette=['#226eae','#22bdd3','#65e4b4','#ffcf62','#ff7353']
 function color(t){
 t=Math.max(0,Math.min(1,t))
 if(k)return `rgb(${Core.rampColor(['','thermal','haline','dense'][k],t)})`
 return palette[Math.min(4,Math.floor(t*5))]
 }
 let svg='<svg viewBox="0 0 580 622" role="img" aria-label="臺灣周邊網格分布，北方朝上"><g fill="#9db9ce" font-size="12" text-anchor="middle">'
 for(let i=0;i<=8;i++){
 let x=X(117+i),y=Y(27-i)
 svg+=`<path stroke="#15364c" d="M${x} 30v560 M44 ${y}h512"/><text x="${x}" y="610">${117+i}°E</text><text x="21" y="${y+4}">${27-i}°N</text>`
 }
 svg+='</g>'
 rows.forEach((r,i)=>{
 const c=color((r.val-lo)/(hi-lo)),l=32*r.val,h=Math.min(3.7,l*0.5)
 svg+=`<g data-i="${i}" transform="translate(${X(r.x)} ${Y(r.y)})"><rect x="-8" y="-8.75" width="16" height="17.5" fill="${c}" opacity="${k?1:.17}"/>`
 if(!k)svg+=r.val?`<path transform="rotate(${bearing(r)})" stroke="${c}" pointer-events="none" stroke-width="0.75" stroke-linecap="round" fill="none" d="M0 ${l/2}V${-l/2}m${-h*.45} ${h}l${h*.45} ${-h} ${h*.45} ${h}"/>`:`<circle r="1.5" fill="${c}"/>`
 svg+='</g>'
 })
 const land='121.55,25.3 121.98,25.02 121.81,24.85 121.84,24.58 121.62,24 121.4,23.2 121.15,22.75 120.89,22.34 120.84,21.9 120.73,21.94 120.62,22.32 120.29,22.59 120.05,23.12 120.15,23.65 120.42,24.22 120.75,24.65 121.02,25.05 121.4,25.19'
 const path=s=>s.split(' ').map(pair=>{let [x,y]=pair.split(',');return X(+x)+','+Y(+y)}).join(' ')
 svg+=`<g pointer-events="none" fill="#3a5566" stroke="#7898a8"><polygon points="${path(land)}"/><polygon points="${path('117,27 120.4,27 119.7,26.4 119.6,25.7 118.9,25.2 118.6,24.9 118.1,24.5 117,23.6')}"/><circle cx="${X(119.55)}" cy="${Y(23.55)}" r="5"/><text x="${X(120.98)}" y="${Y(23.93)}" text-anchor="middle" fill="white" stroke="none" font-size="15">臺灣</text></g><circle id="pinAtlas" r="11" fill="none" stroke="white" stroke-width="2" pointer-events="none"/></svg>`
 $('ocean').innerHTML=rows.length?svg:'此時段及深度無有效網格，請切換圖層。'
 $('keyAtlas').innerHTML=rows.length?(k?`<div style="height:9px;background:linear-gradient(90deg,${Core.RAMPS[['','thermal','haline','dense'][k]]})"></div>${lo.toFixed(1)} <span style="float:right">${hi.toFixed(1)} ${unit}</span>　${unit} · 各圖自動色階`:`<div class="row">${palette.map((c,i)=>`<span style="border-top:5px solid ${c};flex:1">${['0','0.3','0.6','0.9','≥1.2'][i]}</span>`).join('')} m/s</div><svg viewBox="0 0 580 32" aria-label="流速參考箭頭"><g fill="#d9f4ff" font-size="15">${[0.5,1,1.5].map((s,i)=>`<g transform="translate(${32+180*i} 16)"><path d="M0 0h${32*s}m-3.7 -1.65l3.7 1.65 -3.7 1.65" stroke="${color(s/hi)}" stroke-width=".75" fill="none"/><text x="58" y="5">${s.toFixed(1)} m/s</text></g>`).join("")}</g></svg>箭長與流速成正比，箭頭指向水流去向，圓點代表靜流。` )+'<br><small>空白處無資料 · 海岸線為示意</small>':''
 $('csvAtlas').disabled=!rows.length
 $('csvAtlas').onclick=()=>Core.download(`${vars[k]}_${label}_${z}.csv`,Core.toCSV(['period','lon','lat',k?'dbar':'m',keys[k]+'_'+unit,...(k?[]:['u_m/s','v_m/s','toward_deg'])],rows.map(r=>[label,r.x,r.y,z,r.val,...(k?[]:[r.u,r.v,bearing(r)??''])])),'text/csv')
 detail()
}
$('ocean').onclick=e=>{const a=e.target.closest('[data-i]');if(a){const r=rows[a.dataset.i];point=[r.x,r.y];detail()}}
function detail(){
 const el=$('detailAtlas')
 if(!rows.length){el.textContent='—';return}
 let r=rows.find(a=>a.x===point[0]&&a.y===point[1])
 if(!r&&current.initial){r=rows.reduce((a,b)=>Math.hypot(a.x-122,a.y-24)<Math.hypot(b.x-122,b.y-24)?a:b);point=[r.x,r.y]}
 current.initial=false
 $('pinAtlas').setAttribute('transform',`translate(${X(point[0])} ${Y(point[1])})`)
 el.innerHTML=`<b>${point[0]}°E　${point[1]}°N</b><br>`
 if(!r){el.innerHTML+='本格缺值，請另選網格。';return}
 let dir=bearing(r)
 el.innerHTML+=`<strong>${r.val.toFixed(3)} ${units[k]}</strong> `+(k?'':dir===null?'靜流':`<strong style="color:var(--sea)">${Math.round(dir)%360}° ${['北','東北','東','東南','南','西南','西','西北'][Math.round(dir/45)%8]}</strong>`)+(!k?`<br><small>東向 ${r.u.toFixed(3)}　北向 ${r.v.toFixed(3)} m/s<br>真北 0°，順時針計算</small>`:'')
 const prof=current.profile(r).sort((a,b)=>a.d-b.d)
 const min=Math.min(...prof.map(a=>a.val)),max=Math.max(...prof.map(a=>a.val)),deep=Math.max(1,...prof.map(a=>a.d))
 const px=a=>52+220*(a.val-min)/(max-min||1),py=a=>35+177*a.d/deep
 el.innerHTML+=`<hr style="border:0;border-top:1px solid #345169;margin:16px 0">垂直剖面 · ${k?vars[k]:'流速'} (${units[k]})<svg viewBox="0 0 310 246" fill="#acc9db" font-size="12">${[0,.5,1].map(t=>`<path stroke="#345169" d="M48 ${35+177*t}h230"/><text x="2" y="${39+177*t}">${+(deep*t).toFixed(1)}</text>`).join('')}<text x="52" y="21">${min.toFixed(2)}</text><text text-anchor="end" x="272" y="21">${max.toFixed(2)}</text><text x="2" y="236">${k?'dbar':'m'}</text><polyline stroke="#61ead1" stroke-width="2" fill="none" points="${prof.map(a=>px(a)+','+py(a)).join(' ')}"/>${prof.map(a=>`<circle cx="${px(a)}" cy="${py(a)}" r="${a.d===z?5:2.6}" fill="${a.d===z?'#ffcc66':'#61ead1'}"><title>${a.d} · ${a.val.toFixed(3)} ${units[k]}</title></circle>`).join('')}</svg><small>黃點為目前層位，線段連接有效資料點。</small>`
}
let first=true
async function draw(){
 const token=++rev,ds=k?'ctd':'adcp'
 buttons('variables',vars,k,i=>{if(!!k!==!!i){z=i?0:30;g=0;p=1;first=true}k=i})
 $('group').hidden=!!k;$('group').selectedIndex=g
 buttons('periods',g?months:seasons,p,i=>p=i)
 const levels=g===2?[...new Set(local.map(a=>a.d))].sort((a,b)=>a-b):Core.S.manifest.datasets[ds].levels
 $('layerAtlas').innerHTML=levels.map(d=>`<option value="${d}" ${z===d?'selected':''}>${d} ${k?'dbar':'m'}</option>`).join('')
 $('scopeAtlas').textContent=g===1?'月別推估｜以四季平均流速分量內插，非逐月觀測。':g===2?'使用本機匯入月均值，未經平台品管。':'ODB 多年平均 · '+(p?['','12–2 月','3–5 月','6–8 月','9–11 月'][p]:'全年')+' · 非即時海況'
 for(const id of ['captionAtlas','countAtlas','keyAtlas','detailAtlas'])$(id).textContent=''
 $('csvAtlas').disabled=true;$('ocean').textContent='讀取網格中…'
 try{
 let all
 if(g===2)all=local.filter(a=>a.m===p+1).map(a=>({...a,val:Math.hypot(a.u,a.v)}))
 else{
 const q=Math.floor(p/3),w=g?p%3/3:0
 const [a,b]=await Promise.all([Core.loadTile(ds,g?13+q:p?12+p:0),w?Core.loadTile(ds,13+(q+1)%4):null])
 if(token!==rev)return
 const c=a.cols,zz=c[a.meta.zcol],idx=new Map()
 if(b)for(let i=0;i<b.rows;i++)idx.set([b.cols.lon[i],b.cols.lat[i],b.cols.z[i]].join(),i)
 all=[]
 for(let i=0;i<a.rows;i++){
 const x=c.lon[i],y=c.lat[i],d=zz[i]
 if(x<117||x>125||y<19||y>27)continue
 const j=b&&idx.get([x,y,d].join())
 if(b&&j===undefined)continue
 const mix=f=>w?c[f][i]*(1-w)+b.cols[f][j]*w:c[f][i]
 const u=k?0:mix('u'),v=k?0:mix('v'),val=k?mix(keys[k]):Math.hypot(u,v)
 if(Number.isFinite(val))all.push({x,y,d,u,v,val})
 }
 }
 rows=all.filter(a=>a.d===z&&a.x>=117&&a.x<=125&&a.y>=19&&a.y<=27)
 current={initial:first,profile:r=>all.filter(a=>a.x===r.x&&a.y===r.y)}
 if(rows.length)first=false
 drawMap()
 }catch(e){if(token===rev){stop();$('ocean').textContent='圖層載入失敗，請重新選擇時段。';console.error(e)}}
}
draw()
}