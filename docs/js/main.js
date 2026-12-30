/* 應用進入點：載入資料、分頁路由、佈景切換 */
(function (global) {
  'use strict';
  const C = global.Core;

  const VIEWS = [
    { id: 'atlas', label: '海流與水文', render: atlas },
    { id: 'chl', label: '葉綠素整合', render: chlorophyll },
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


// Request geographic pixels in the same coordinate system as the SVG axes.
function satelliteBackdrop(host,box,frame,width,height){
 const svg=host.querySelector('svg')
 if(!svg)return
 const ns='http://www.w3.org/2000/svg'
 const im=document.createElementNS(ns,'image')
 const [x,y,w,h]=frame
 for(const [key,value] of Object.entries({x,y,width:w,height:h,preserveAspectRatio:'none','pointer-events':'none',opacity:.86}))im.setAttribute(key,value)
 const note=document.createElement('small')
 note.style.cssText='display:block;color:#bfd7e6;padding:4px 0'
 host.append(note)
 note.textContent='衛星底圖載入中…'
 const sources=[
 ['Esri World Imagery · TerraColor / Earthstar Geographics','https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox='+box+'&bboxSR=4326&imageSR=4326&size='+width+','+height+'&format=jpg&f=image'],
 ['NASA GIBS · Blue Marble','https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&LAYERS=BlueMarble_ShadedRelief_Bathymetry&STYLES=&SRS=EPSG:4326&BBOX='+box+'&WIDTH='+width+'&HEIGHT='+height+'&FORMAT=image/jpeg']
 ]
 let i=0
 im.addEventListener('load',()=>{note.textContent='衛星底圖 © '+sources[i][0]+' · 非即時影像'})
 im.addEventListener('error',()=>{if(++i<sources.length)im.setAttribute('href',sources[i][1]);else{im.remove();note.textContent='衛星影像暫時無法載入，僅顯示資料圖層。'}})
 svg.prepend(im)
 im.setAttribute('href',sources[0][1])
}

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
#view-atlas #availability{display:grid;grid-template-columns:repeat(auto-fit,minmax(94px,1fr));gap:6px;margin:10px 0}
#view-atlas #availability button{text-align:left;padding:9px;font-size:13px}
#availability b{display:block;font-size:20px;font-variant-numeric:tabular-nums}
#availability i{display:block;height:4px;background:currentColor;border-radius:2px;margin-top:6px}
#view-atlas button:focus-visible{outline:3px solid #ffce80}
#view-atlas .row button{min-height:41px}
#view-atlas #summaryAtlas{display:flex;flex-wrap:wrap;gap:8px 22px;color:#a9c9da;padding:8px 0}
#summaryAtlas b{color:#61ead1;font-size:16px}
</style>
<div class="row"><strong style="margin-right:auto">臺灣周邊海域 · 0.25° <span style="color:var(--sea)">流場與水文</span></strong><div class="row" id="variables"></div></div>
<div class="row"><small>117–125°E · 18–27°N</small><button id="nearest">定位最近格點</button><select id="area" aria-label="海域定位"><option value="122,25.5">北部海域</option><option value="119.5,23.5">澎湖周邊</option><option value="120,22">西南海域</option><option value="122,24">花東外海</option><option value="121.5,20">巴士海峽</option></select><span id="nearMsg" role="status"></span></div>
<div class="row"><select aria-label="時間分組" id="group"><option>全年、四季與季風</option><option>月別推估</option></select><div class="row" id="periods"></div><button id="playAtlas">▶ 播放</button><select style="margin-left:auto" aria-label="深度或壓力" id="layerAtlas"></select></div><div id="availability"></div><small id="coverageNote"></small><div id="summaryAtlas"></div>
<div id="scopeAtlas" style="color:#ffd48a"></div>
<div class="layout"><div class="panel" style="background:#061829"><div class="row" style="justify-content:space-between"><b id="captionAtlas"></b><small id="countAtlas"></small></div><div id="ocean"></div><div id="keyAtlas"></div></div>
<div class="panel"><small>選取網格　/　點選地圖查看剖面</small><div id="detailAtlas" aria-live="polite"></div><div class="row"><button id="csvAtlas">匯出圖層 CSV</button><button id="fullAtlas">進階分布圖 ↗</button></div>
<details><summary>匯入 ADCP 月均資料與計算說明</summary>
<p>每月、每格、每深度一筆。CSV 首列為 lon,lat,month,z,u,v（東經、北緯、1–12 月、m、東向及北向 m/s），僅在本機讀取。請使用已品管的月平均分量。</p><input type="file" accept=".csv" id="fileAtlas"><div id="statusAtlas"></div>
<p>推估以 1、4、7、10 月代表冬、春、夏、秋，按月線性內插同格同層的 u、v，再合成流速與流向。缺任一必要分量即留白。無法解析季內變動或潮流。</p></details></div></div>`
const $=id=>root.querySelector('#'+id), vars=['ADCP 流場','CTD 水溫','鹽度','密度 σt'], keys=['uv','t','s','sig'], units=['m/s','°C','PSU','kg/m³'], seasons=['全年','冬季','春季','夏季','秋季','東北季風','西南季風'], months=Array.from({length:12},(_,i)=>`${i+1} 月`)
let k=0,g=0,p=0,z=30,point=[122,24],timer,rev=0,local=[],rows=[],current
function buttons(id,arr,index,cb){
 $(id).innerHTML=arr.map((s,i)=>`<button class="${index===i?'on':''}" aria-pressed="${index===i}">${s}</button>`).join('')
 Array.from($(id).children).forEach((b,i)=>b.onclick=()=>{stop();cb(i);draw()})
}
function stop(){clearInterval(timer);timer=null;$('playAtlas').textContent='▶ 播放'}
$('playAtlas').onclick=()=>{if(timer)return stop()
 $('playAtlas').textContent='Ⅱ 暫停'
 timer=setInterval(()=>{if(!root.classList.contains('active'))return stop();p=g?(p+1)%12:p>=5?11-p:p%4+1;draw()},1800)}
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
const X=x=>44+(x-117)*64,Y=y=>30+(27-y)*560/9
const inside=(x,y)=>x>=117&&x<=125&&y>=18&&y<=27
function locate(){
 if(!rows.length||$('csvAtlas').disabled)return
 stop()
 const [x,y]=$('area').value.split(',').map(Number),dist=r=>Math.hypot((r.x-x)*Math.cos(y*Math.PI/180),r.y-y)
 const r=rows.reduce((a,b)=>dist(a)<dist(b)?a:b)
 point=[r.x,r.y];detail()
 $('nearMsg').textContent='距參考點約 '+Math.round(111*dist(r))+' km · '+r.x+'°E '+r.y+'°N'
}
$('nearest').onclick=$('area').onchange=locate
async function coverage(ds,token){
 const box=$('availability'),note=$('coverageNote')
 box.innerHTML='';note.textContent=''
 if(g)return
 $('periods').hidden=true
 try{
 const tiles=await Promise.all([0,13,14,15,16,17,18].map(id=>Core.loadTile(ds,id)))
 if(token!==rev)return
 const sets=tiles.map(t=>new Set((t.byLevel.get(z)||[]).filter(i=>inside(t.cols.lon[i],t.cols.lat[i])).map(i=>t.cols.lon[i]+','+t.cols.lat[i])))
 const max=Math.max(1,...sets.map(s=>s.size))
 buttons('availability',seasons.map((name,i)=>name+'<b>'+sets[i].size+' 格</b><i style="width:'+100*sets[i].size/max+'%"></i>'),p,i=>p=i)
 $('periods').style.display='none'
 note.textContent='本層各時段有效格數 · 四季共同覆蓋 '+[...sets[1]].filter(x=>sets.slice(2,5).every(s=>s.has(x))).length+' 格 · 點選切換時段'
 }catch{if(token===rev){$('periods').hidden=false;note.textContent='部分時段無法讀取，格數暫不可用。'}}
}
function drawMap(){
 const unit=units[k],label=(g?months:seasons)[p]+(g===1?' · 季均推估':g===2?' · 匯入':'')
 $('captionAtlas').textContent=`${label}　${vars[k]}　${z} ${k?'dbar':'m'}`
 $('countAtlas').textContent=`${rows.length} 格`
 $('summaryAtlas').innerHTML=valsSummary()
 function valsSummary(){const v=rows.map(r=>r.val).sort((a,b)=>a-b),n=v.length;return n?['最低','中位數','最高'].map((s,i)=>'<span>'+s+' <b>'+[v[0],(v[Math.floor((n-1)/2)]+v[Math.floor(n/2)])/2,v[n-1]][i].toFixed(3)+'</b> '+unit+'</span>').join(''):''}
 const vals=rows.map(r=>r.val).sort((a,b)=>a-b)
 const lo=k?Math.floor(vals[0]*10)/10:0,hi=k?Math.max(lo+.1,Math.ceil(vals.at(-1)*10)/10):1.5
 const palette=['#226eae','#22bdd3','#65e4b4','#ffcf62','#ff7353']
 function color(t){
 t=Math.max(0,Math.min(1,t))
 if(k)return `rgb(${Core.rampColor(['','thermal','haline','dense'][k],t)})`
 return palette[Math.min(4,Math.floor(t*5))]
 }
 let svg='<svg viewBox="0 0 580 622" role="img" aria-label="臺灣周邊網格分布，北方朝上"><g fill="#9db9ce" font-size="12" text-anchor="middle">'
 for(let i=0;i<=9;i++){
 let x=X(117+Math.min(i,8)),y=Y(27-i)
 svg+=`<path stroke="#b4d4ed" stroke-opacity=".16" d="M${x} 30v560 M44 ${y}h512"/><text x="${x}" y="610">${i<9?(117+i)+"°E":""}</text><text x="21" y="${y+4}">${27-i}°N</text>`
 }
 svg+='</g>'
 rows.forEach((r,i)=>{
 const c=color((r.val-lo)/(hi-lo)),l=32*r.val,h=Math.min(3.7,l*0.5)
 svg+=`<g data-i="${i}" transform="translate(${X(r.x)} ${Y(r.y)})"><rect x="-8" y="-7.78" width="16" height="15.56" fill="${c}" opacity="${k?.84:.22}"/>`
 if(!k)svg+=r.val?`<path transform="rotate(${bearing(r)})" stroke="${c}" pointer-events="none" stroke-width="0.75" stroke-linecap="round" fill="none" d="M0 ${l/2}V${-l/2}m${-h*.45} ${h}l${h*.45} ${-h} ${h*.45} ${h}"/>`:`<circle r="1.5" fill="${c}"/>`
 svg+='</g>'
 })


 svg+=`<text x="${X(120.98)}" y="${Y(23.93)}" text-anchor="middle" fill="white" stroke="#061829" stroke-width="3" paint-order="stroke" font-size="15" pointer-events="none">臺灣</text><circle id="pinAtlas" r="11" fill="none" stroke="white" stroke-width="2" pointer-events="none"/></svg>`
 $('ocean').innerHTML=rows.length?svg:'此時段及深度無有效網格，請切換圖層。'
 if(rows.length)satelliteBackdrop($('ocean'),[117,18,125,27],[44,30,512,560],1024,1152)
 $('keyAtlas').innerHTML=rows.length?(k?`<div style="height:9px;background:linear-gradient(90deg,${Core.RAMPS[['','thermal','haline','dense'][k]]})"></div>${lo.toFixed(1)} <span style="float:right">${hi.toFixed(1)} ${unit}</span>　${unit} · 各圖自動色階`:`<div class="row">${palette.map((c,i)=>`<span style="border-top:5px solid ${c};flex:1">${['0','0.3','0.6','0.9','≥1.2'][i]}</span>`).join('')} m/s</div><svg viewBox="0 0 580 32" aria-label="流速參考箭頭"><g fill="#d9f4ff" font-size="15">${[0.5,1,1.5].map((s,i)=>`<g transform="translate(${32+180*i} 16)"><path d="M0 0h${32*s}m-3.7 -1.65l3.7 1.65 -3.7 1.65" stroke="${color(s/hi)}" stroke-width=".75" fill="none"/><text x="58" y="5">${s.toFixed(1)} m/s</text></g>`).join("")}</g></svg>箭長與流速成正比，箭頭指向水流去向，圓點代表靜流。` )+'<br><small>無色塊或箭頭處請依有效格數判讀</small>':''
 $('csvAtlas').disabled=!rows.length
 $('csvAtlas').onclick=()=>Core.download(`${vars[k]}_${label}_${z}.csv`,Core.toCSV(['period','lon','lat',k?'dbar':'m',keys[k]+'_'+unit,...(k?['data_no'] :['u_m/s','v_m/s','toward_deg'])],rows.map(r=>[label,r.x,r.y,z,r.val,...(k?[r.n]:[r.u,r.v,bearing(r)??''])])),'text/csv')
 detail()
}
$('ocean').onclick=e=>{const a=e.target.closest('[data-i]');if(a){const r=rows[a.dataset.i];$('nearMsg').textContent='';point=[r.x,r.y];detail()}}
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
 el.innerHTML+=`<strong>${r.val.toFixed(3)} ${units[k]}</strong> `+(k?`<br>觀測總筆數 ${r.n} 筆（各變數有效筆數可能不同）`:dir===null?'靜流':`<strong style="color:var(--sea)">${Math.round(dir)%360}° ${['北','東北','東','東南','南','西南','西','西北'][Math.round(dir/45)%8]}</strong>`)+(!k?`<br><small>東向 ${r.u.toFixed(3)}　北向 ${r.v.toFixed(3)} m/s<br>真北 0°，順時針計算</small>`:'')
 const prof=current.profile(r).sort((a,b)=>a.d-b.d)
 const min=Math.min(...prof.map(a=>a.val)),max=Math.max(...prof.map(a=>a.val)),deep=Math.max(1,...prof.map(a=>a.d))
 const px=a=>52+220*(a.val-min)/(max-min||1),py=a=>35+177*a.d/deep
 el.innerHTML+=`<hr style="border:0;border-top:1px solid #345169;margin:16px 0">垂直剖面 · ${k?vars[k]:'流速'} (${units[k]})<svg viewBox="0 0 310 246" fill="#acc9db" font-size="12">${[0,.5,1].map(t=>`<path stroke="#345169" d="M48 ${35+177*t}h230"/><text x="2" y="${39+177*t}">${+(deep*t).toFixed(1)}</text>`).join('')}<text x="52" y="21">${min.toFixed(2)}</text><text text-anchor="end" x="272" y="21">${max.toFixed(2)}</text><text x="2" y="236">${k?'dbar':'m'}</text><polyline stroke="#61ead1" stroke-width="2" fill="none" points="${prof.map(a=>px(a)+','+py(a)).join(' ')}"/>${prof.map(a=>`<circle cx="${px(a)}" cy="${py(a)}" r="${a.d===z?5:2.6}" fill="${a.d===z?'#ffcc66':'#61ead1'}"><title>${a.d} · ${a.val.toFixed(3)} ${units[k]}</title></circle>`).join('')}</svg><small>黃點為目前層位，線段連接有效資料點。</small>`
}
let first=true
async function draw(){
 const token=++rev,ds=k?'ctd':'adcp'
 buttons('variables',vars,k,i=>{if(!!k!==!!i){z=i?10:30;g=0;p=0;first=true}k=i})
 $('group').hidden=!!k;$('group').selectedIndex=g
 buttons('periods',g?months:seasons,p,i=>p=i)
 $('periods').hidden=false;$('periods').style.display='flex';$('nearMsg').textContent='';$('summaryAtlas').innerHTML='';$('availability').innerHTML='';$('coverageNote').textContent=''
 const levels=g===2?[...new Set(local.map(a=>a.d))].sort((a,b)=>a-b):Core.S.manifest.datasets[ds].levels
 $('layerAtlas').innerHTML=levels.map(d=>`<option value="${d}" ${z===d?'selected':''}>${d} ${k?'dbar':'m'}</option>`).join('')
 $('scopeAtlas').textContent=g===1?'月別推估｜以四季平均流速分量內插，非逐月觀測。':g===2?'使用本機匯入月均值，未經平台品管。':(k?'ODB CTD 2026/12/17 版 · 多年平均 · ':'ODB 多年平均 · ')+(p?['','12–2 月','3–5 月','6–8 月','9–11 月',k?'東北季風 10–4 月':'東北季風 10–3 月',k?'西南季風 5–9 月':'西南季風 4–9 月'][p]:'全年')+' · 非即時海況'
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
 if(!inside(x,y))continue
 const j=b&&idx.get([x,y,d].join())
 if(b&&j===undefined)continue
 const mix=f=>w?c[f][i]*(1-w)+b.cols[f][j]*w:c[f][i]
 const u=k?0:mix('u'),v=k?0:mix('v'),val=k?mix(keys[k]):Math.hypot(u,v)
 if(Number.isFinite(val))all.push({x,y,d,u,v,val,n:k?c.data_no[i]:null})
 }
 }
 rows=all.filter(a=>a.d===z&&inside(a.x,a.y))
 current={initial:first,profile:r=>all.filter(a=>a.x===r.x&&a.y===r.y)}
 if(rows.length)first=false
 drawMap();coverage(ds,token)
 }catch(e){if(token===rev){stop();$('ocean').textContent='圖層載入失敗，請重新選擇時段。';console.error(e)}}
}
draw()
}
async function chlorophyll(){
 const C=window.Core,root=document.getElementById('view-chl')
 if(root.querySelector('#chYear')){if(chlorophyll.draw)chlorophyll.draw();return}
 
 root.innerHTML=`<style>
 #view-chl .chHead{background:linear-gradient(110deg,#062c41,#096458);color:white;border-radius:16px;padding:22px}
 #view-chl .chControls{display:flex;flex-wrap:wrap;gap:14px;align-items:center;margin:12px 0}
 #view-chl select{padding:7px;border-radius:7px;color:#12394b;background:#effaf7}
 #view-chl .chFlex{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin:14px 0}
 #view-chl .chFlex>.card{margin:0;min-width:0}
 #view-chl .chPlot{height:300px}
 #view-chl table{width:100%;white-space:nowrap;border-collapse:collapse}
 #view-chl :is(td,th){text-align:right;padding:9px;border-bottom:1px solid #809da54d}
 #view-chl .chNum{font-size:23px;color:#97ffe0;line-height:1.7}
 #view-chl .chHead a{color:#adffe0}
 @media(max-width:790px){#view-chl .chFlex{grid-template-columns:100%}}
 </style>
 <details class="card" id="chGallery" open style="margin-bottom:16px"><summary style="font-weight:bold;cursor:pointer;font-size:19px">臺灣周邊海域四季葉綠素濃度空間分布圖</summary>
 <div class="chControls"><select id="chFocus" aria-label="四季圖選擇"><option value="4">四季比較</option><option value="1">春季</option><option value="2">夏季</option><option value="3">秋季</option><option value="0">冬季</option></select><button id="chPicture">下載高解析度 PNG</button><button id="chJump">前往互動測站圖 ↓</button></div><div id="chCompare" style="max-width:900px;margin:auto"></div><small>本圖固定使用歷年 5 m Total。圓圈越大代表濃度越高，四季採同一尺度。下方可另選年份、站號及深度。</small></details>
 <div class="chHead"><div style="letter-spacing:2px;color:#9ce8cb">CHLOROPHYLL　/　2004 – 2023</div>
 <div style="font-size:24px;font-weight:bold">葉綠素與海洋環境</div>
 <p>15,002 筆採樣紀錄 · 55 個航次代碼 · 62 個站號　<a href="data/chlorophyll.csv" download="CHLOROPHYLL_2003_01_01_2024_12_19.csv">下載原始 CSV ↓</a></p>
 <div class="chControls"><label>欄位 <select id="chVar"><option>Total</option><option>Big</option><option>Small</option></select></label>
 <label>年份 <select id="chYear"></select></label><label>站號 <select id="chStation"></select></label><label>深度 <select id="chDepth"></select></label></div>
 <div id="chSummary" aria-live="polite"></div><small>依採樣日期分組 · 深度假定為公尺 · 濃度單位與粒徑分界待確認</small></div>
 <div class="card" style="margin-top:14px"><h3>TaiCOFI 測站分布與海流</h3>
<div class="chControls"><select id="chSeason" aria-label="地圖季節"><option value="0">冬季</option><option value="1">春季</option><option value="2">夏季</option><option value="3">秋季</option></select><label><input id="chFlow" type="checkbox" checked> 疊加海流</label><label><input id="chStrict" type="checkbox"> 僅用 2020 報告站位</label><button id="chAll">全部站號</button><button id="chPairs">匯出站位與配對資料</button></div>
<div class="chFlex"><div style="min-width:0"><div id="chGeo"></div><div id="chKey"></div></div><div id="chRead">正在配對四季網格…</div></div>
<small>站位來源為水試所《2020 年臺灣周邊海域漁場環境監測航次報告》表 1（第 12 頁）。第 58–61 站原表空白，以<a href="https://fisheryprogress.org/system/files/action_proof_files/Cruise%20Report%20of%20TaiCOFI%20Surveys%20in%202018.pdf" target="_blank" rel="noopener">2018 年 4 月航次</a>座標補充（虛線圈）。跨年按同站號套用參考位置，非各航次實測位置。地圖僅呈現臺灣附近站位。</small></div>
<div class="chFlex"><div class="card"><h3>月別分布</h3><small>柱高為中位數，點選可查樣本數及四分位數</small><div class="chPlot" id="chMonth"></div></div>
 <div class="card"><h3>歷年變化</h3><small>依站號、深度統計所有年份，缺測年留白</small><div class="chPlot" id="chTrend"></div></div></div>
 <div class="card"><h3>月份 × 採樣深度</h3><small>顯示所選年份及站號的六個主要深度。色階上限取有效格中位數的第 95 百分位，較高值同色，空白為無有效資料。</small><div class="chPlot" id="chHeat"></div></div>
 <div class="card"><h3>四季對照 · 葉綠素、CTD 與 ADCP</h3>
 <p id="chSource"></p><div style="overflow:auto" id="chTable"></div>
 <p id="chNote"></p><small>各欄分別計算中位數，括號為有效筆數或網格數。CTD 採 5 dbar，ADCP 採 30 m 各格平均向量的大小。ODB 為多年季均，無法據此推論同期相關或因果。</small>
 <div class="chControls"><button id="chSave">下載季節對照 CSV</button><button id="chMap">查看海流與水文圖</button></div>
 <details><summary>依固定站位比對 ODB 網格</summary><p>選擇包含 Station,lon,lat 三欄的 CSV，每站一列，東經、北緯用十進位度。僅在瀏覽器讀取。適用於站號與位置固定的航次，按最近 0.25° 網格中心比對，無值不外推。</p>
 <input id="chLoc" type="file" accept=".csv"><button id="chClear">恢復內建站位</button><p id="chMsg"></p></details></div>
 <div class="card"><h3>資料品質與判讀</h3><p>採樣日期 2004/11/04 至 2023/12/10，2013–2015 年缺測。201 筆航次代碼前四碼與採樣年份不同，統計使用 Date。Total 排除 106 筆負值及 1 筆缺值。Big、Small 各自篩選，三欄直接讀取原值。</p>
 <p>相同航次、站號、日期和深度有 167 筆額外紀錄，保留為分筆樣本。不同年份、季節的採樣站位與樣本數不一，圖表以每筆有效樣本等權計算。高值保留，跨年差異可能受採樣組成影響。</p></div>`
 const $=id=>root.querySelector('#ch'+id)
 const raw=await fetch(C.BASE+'data/chlorophyll.csv')
 if(!raw.ok)throw Error('葉綠素資料下載失敗')
 const data=(await raw.text()).trim().split(/\r?\n/).slice(1).map(line=>{
 const [id,c,s,date,z,b,l,t]=line.split(','),m=+date.slice(5,7)
 return {s:+s,y:+date.slice(0,4),m,q:Math.floor(m%12/3),z:+z,Big:+b,Small:+l,Total:+t}
 })
 if(data.length!==15002)throw Error('葉綠素資料不完整')
 const unique=(a)=>[...new Set(a)].sort((a,b)=>a-b)
 const years=Array.from({length:20},(_,i)=>2004+i),months=years.slice(0,12).map((_,i)=>i+1),depths=[5,25,50,75,100,150]
 for(const [id,key] of [['Year','y'],['Station','s'],['Depth','z']]){
 $(id).innerHTML=(id==='Depth'?'':'<option value="0">全部</option>')+unique(data.map(r=>r[key])).map(v=>`<option value="${v}">${v}${key==='z'?' m':''}</option>`).join('')
 }
 $('Depth').value='5'
 const stat=a=>{
 a.sort((a,b)=>a-b)
 const at=p=>{let v=p*(a.length-1),i=Math.floor(v);return a.length?a[i]+(a[Math.ceil(v)]-a[i])*(v-i):null}
 return {n:a.length,v:at(.5),l:at(.25),h:at(.75),top:at(.95)}
 }
 const fmt=x=>x==null?'—':+x.toPrecision(5)
 const seasons=['冬 12–2','春 3–5','夏 6–8','秋 9–11']
 const xy=[[122.0, 24.9], [122.5, 25.0], [123.0, 25.0], [122.5, 24.5], [122.0, 24.5], [121.7, 24.0], [122.0, 23.75], [122.5, 23.75], [123.0, 23.75], [123.0, 23.0], [122.5, 23.0], [122.0, 23.0], [121.5, 23.0], [121.2, 22.7], [121.0, 22.25], [121.5, 22.25], [122.0, 22.25], [122.5, 22.25], [123.0, 22.25], [123.0, 21.5], [122.5, 21.5], [122.0, 21.5], [121.5, 21.5], [121.0, 21.5], [120.5, 21.5], [120.0, 21.5], [119.5, 21.5], [119.0, 21.5], [119.0, 22.0], [119.5, 22.0], [120.0, 22.0], [120.5, 22.0], [120.3, 22.4], [120.0, 22.5], [119.5, 22.5], [119.0, 22.5], [119.0, 23.0], [119.5, 23.0], [120.0, 23.0], [120.0, 23.5], [119.5, 23.5], [119.0, 23.5], [119.0, 24.0], [119.5, 24.0], [120.0, 24.0], [120.5, 24.5], [120.0, 24.5], [119.5, 24.5], [120.0, 25.0], [120.5, 25.0], [121.0, 25.0], [120.5, 25.5], [121.0, 26.0], [121.0, 25.5], [121.5, 25.5], [121.5, 26.0], [122.0, 26.0], [122.52, 26], [123, 26], [123.01, 25.51], [122.51, 25.51], [122.0, 25.5]],extra=id=>id>=58&&id<=61,vectors=[new Map(),new Map(),new Map(),new Map()]
 const preset=()=>new Map(xy.map((p,i)=>[i+1,p]).filter(([id])=>!$('Strict').checked||!extra(id)))
 let env,loc=preset(),download=[],custom=false
 function stationPanel(pool,z,k,y,s,preview=null){
 const season=preview??(+$('Season').value),fields=preview!==null?[new Map(),new Map(),new Map()]:env[season].map(a=>new Map(a.map(r=>[r[0],r[1]])))
 const records=(preview===null?[...loc]:xy.map((p,i)=>[i+1,p])).map(([id,[x,y]])=>{
 const key=grid(x,y),a=stat(pool.filter(r=>r.s===id&&r.z===z&&r.q===season).map(r=>r[k]))
 const [t,sal,sp]=fields.map(m=>m.get(key)??null)
 const [u,v]=vectors[season].get(key)||[null,null]
 return {id,x,y,a,t,sal,sp,u,v,key,source:custom&&preview===null?'匯入':extra(id)?'201804':'202007'}
 })
 const X=x=>48+(x-119)*110,Y=y=>45+(26-y)*120

 let svg='<svg viewBox="0 -14 538 660" style="display:block;width:100%;background:#081f35;border-radius:14px" fill="#bed7e7" font-size="13" text-anchor="middle">'
 for(let i=0;i<=4;i++)svg+=`<path d="M${X(119+i)} 20V606 M24 ${Y(26-i)}H516" stroke="#b4d4ed" stroke-opacity=".16"/><text x="${X(119+i)}" y="627">${119+i}°E</text><text x="18" y="${Y(26-i)+4}">${26-i}°N</text>`
 svg+=`<text x="260" y="313" font-size="18" stroke="#061829" stroke-width="3" paint-order="stroke" fill="white">臺灣</text>`
 if(preview===null&&$('Flow').checked)for(const [key,[u,v]] of vectors[season]){
 const [x,y]=key.split('|').map(i=>i/4),l=32*Math.hypot(u,v),h=Math.min(4,l*.5)
 if(x<118.75||x>123.25||y<21.5||y>26||!l)continue
 svg+=`<path transform="translate(${X(x)} ${Y(y)}) rotate(${Math.atan2(u,v)*180/Math.PI})" d="M0 ${l/2}V${-l/2}m${-h*.45} ${h}l${h*.45} ${-h} ${h*.45} ${h}" stroke="#bdeaff" stroke-width=".95" fill="none" opacity=".8"/>`
 }
 const colors=['#387bc6','#22bacc','#38d48d','#ffda62','#ff8047','#f1517a']
 // Fixed scale across seasons, fields and years. Keep hit targets independent of marker size.
 const levels=[0,.05,.1,.2,.5,1,2],radii=[3,6,10,16,22,26,30]
 const radius=v=>{
 const i=levels.findIndex(n=>n>v)
 return i<0?30:i===0?3:radii[i-1]+(radii[i]-radii[i-1])*(v-levels[i-1])/(levels[i]-levels[i-1])
 }
 const pigment=v=>colors[[.05,.1,.2,.5,1,Infinity].findIndex(t=>v<t)]
 for(const r of [...records].sort((a,b)=>(b.a.v??0)-(a.a.v??0))){
 const {id,x,y,a}=r,size=a.n?radius(a.v):6
 svg+=`<g data-st="${id}" tabindex="0" role="button" aria-label="第 ${id} 站，${k} ${fmt(a.v)}" style="cursor:pointer" transform="translate(${X(x)} ${Y(y)})"><title>St.${id} · ${x}°E ${y}°N · ${k} ${fmt(a.v)}</title><circle r="13" fill="transparent"/><circle r="${size}" fill="${a.n?pigment(a.v):'#081f35'}" fill-opacity=".78" stroke="${id===s?'#fff799':a.n?'white':'#92a6b7'}" stroke-width="${id===s?2.6:1.2}" stroke-dasharray="${r.source==='201804'?'3 3':'none'}"/><text fill="${id===s?'#fff799':a.n?'white':'#adbfcc'}" stroke="#081f35" stroke-width="2.5" paint-order="stroke" y="${size<9?-size-3:4.5}" font-weight="bold">${id}</text></g>`
 }
 if(preview!==null)return svg.replace('<svg viewBox','<svg width="538" height="660" viewBox').replace('display:block;width:100%;','').replaceAll('tabindex="0" role="button"','').replaceAll('cursor:pointer','cursor:default')+'</svg>'
 $('Geo').innerHTML=svg+'<path d="M375 578h32m-4 -1.8l4 1.8 -4 1.8" stroke="white" fill="none"/><text x="440" y="582">1 m/s</text></svg>'
 satelliteBackdrop($('Geo'),[118.75,21.5,123.25,26.25],[20.5,15,495,570],900,950)
 $('Key').innerHTML=`<svg viewBox="0 0 538 99" style="display:block;width:100%;background:#081f35;border-radius:10px;margin:6px 0" text-anchor="middle" fill="white" font-size="14">${levels.map((v,i)=>`<circle cx="${38+i*77}" cy="36" r="${radius(v)}" fill="${pigment(v)}" stroke="white"/><text x="${38+i*77}" y="88">${v===2?'≥2':v}</text>`).join('')}</svg><b>${k} 濃度中位數</b> · 圓圈越大，濃度越高。各季共用分段線性半徑尺度，2 以上以最大圓顯示。<br>`+colors.map((c,i)=>`<span style="display:inline-block;border-top:5px solid ${c};padding:4px 7px">${['&lt;0.05','0.05–0.1','0.1–0.2','0.2–0.5','0.5–1','≥1'][i]}</span>`).join('')+'　灰色空心圈為缺測'
 const hits=records.filter(r=>r.a.n)
 const rho=f=>{
 const a=hits.filter(r=>r[f]!=null),n=a.length
 const rank=arr=>arr.map(v=>arr.filter(t=>t<v).length+(arr.filter(t=>t===v).length-n)/2)
 const x=rank(a.map(r=>r.a.v)),b=rank(a.map(r=>r[f])),dot=(p,q)=>p.reduce((v,t,i)=>v+t*q[i],0),den=Math.sqrt(dot(x,x)*dot(b,b))
 return `${n>=3&&den?(dot(x,b)/den).toFixed(2):'—'}（${n} 站）`
 }
 const pick=records.find(r=>r.id===s)
 $('Read').innerHTML=`<b>${y||'歷年'} · ${seasons[season]} 月 · ${z} m · ${k}</b><p>${hits.length} / ${records.length} 站有有效樣本。點選站號可連動下方圖表。</p>`+(pick?`<h3>第 ${s} 站</h3>${pick.x}°E　${pick.y}°N · ${pick.source}<p>${k} 中位數 ${fmt(pick.a.v)}（${pick.a.n} 筆）</p>水溫 ${fmt(pick.t)} °C　鹽度 ${fmt(pick.sal)} PSU<p>流速 ${fmt(pick.sp)} m/s　流向 ${pick.sp?Math.round((Math.atan2(pick.u,pick.v)*180/Math.PI+360)%360)%360+'°':'—'}</p>`:s?'此站不在目前的座標表。':'')+`<h3>跨站 Spearman ρ</h3><p>水溫　${rho('t')}</p><p>鹽度　${rho('sal')}</p><p>流速　${rho('sp')}</p><small>依當季各站中位數與最近 0.25° 格點逐項配對。CTD 5 dbar、ADCP 30 m 為多年季均，箭長與流速成正比。所有站均納入地圖與相關計算，單站選擇只用於查值和下方圖表。未校正空間自相關，僅供探索。</small>`
 $('Pairs').onclick=()=>C.download('TaiCOFI-stations.csv',C.toCSV(['Station','lon','lat','position_source','year','season','depth_m',k,'n','grid_lon','grid_lat','T_5dbar','S_5dbar','speed_30m','u_30m','v_30m'],records.map(r=>[r.id,r.x,r.y,r.source,y||'all',seasons[season],z,r.a.v??'',r.a.n,...r.key.split('|').map(v=>v/4),r.t??'',r.sal??'',r.sp??'',r.u??'',r.v??''])),'text/csv')
}
 const label=a=>a.n?`${fmt(a.v)} (${a.n})`:'—'
 const tooltip=a=>a.n?`中位數 ${fmt(a.v)}<br>Q1–Q3　${fmt(a.l)} – ${fmt(a.h)}<br>有效 ${a.n} 筆`:'無有效值'
 function render(){
 const y=+$('Year').value,s=+$('Station').value,z=+$('Depth').value,k=$('Var').value
 const valid=data.filter(r=>loc.has(r.s)&&(!s||r.s===s)&&Number.isFinite(r[k])&&r[k]>=0)
 const pool=valid.filter(r=>!y||r.y===y),layer=pool.filter(r=>r.z===z)
 const calc=arr=>stat(arr.map(r=>r[k]))
 const total=calc(layer)
 $('Summary').innerHTML=`<div class="chNum">${k} 中位數 ${fmt(total.v)}　·　${total.n.toLocaleString()} 筆</div>四分位區間 ${fmt(total.l)} – ${fmt(total.h)}　｜　${new Set(layer.map(r=>r.s)).size} 個站號`
 const base=C.chartBase(),axis=base.axisCommon
 for(const [id,ticks,stats,type] of [['Month',months,months.map(m=>calc(layer.filter(r=>r.m===m))),'bar'],['Trend',years,years.map(t=>calc(valid.filter(r=>r.y===t&&r.z===z))),'line']]){
 C.chart('ch'+id).setOption({...base,grid:{left:8,right:18,top:30,bottom:15,containLabel:true},xAxis:{...axis,type:'category',data:ticks},yAxis:{...axis,type:'value'},tooltip:{...base.tooltip,trigger:'axis',formatter:a=>a.length?a[0].name+(type==='bar'?' 月':' 年')+'<br>'+tooltip(stats[a[0].dataIndex]):''},series:[{type,data:stats.map(a=>a.v),symbolSize:8,showAllSymbol:true,barMaxWidth:35,itemStyle:{color:type==='bar'?'#0fa590':'#398ed3',borderRadius:[5,5,0,0]}}]},true)
 }
 const heat=[]
 depths.forEach((d,i)=>months.forEach((m,j)=>{const a=calc(pool.filter(r=>r.z===d&&r.m===m));if(a.n)heat.push([j,i,a.v,a.n])}))
 C.chart('chHeat').setOption({...base,grid:{left:10,right:14,top:12,bottom:65,containLabel:true},xAxis:{...axis,type:'category',data:months,axisLabel:{...axis.axisLabel,interval:0}},yAxis:{...axis,type:'category',inverse:true,data:depths.map(d=>d+' m')},visualMap:{dimension:2,min:0,max:stat(heat.map(a=>a[2])).top||1,orient:'horizontal',bottom:0,left:'center',itemWidth:12,itemHeight:150,inRange:{color:['#173761','#137ead','#24b894','#d8ed76','#ffac51']}},tooltip:{...base.tooltip,formatter:({data:a})=>`${a[0]+1} 月 · ${depths[a[1]]} m<br>${k} ${fmt(a[2])} · ${a[3]} 筆`},series:[{type:'heatmap',data:heat}]},true)
 if(!env)return
 stationPanel(data.filter(r=>(!y||r.y===y)&&Number.isFinite(r[k])&&r[k]>=0),z,k,y,s)
 $('Source').textContent=loc?'站位模式 · 各季限有有效樣本且提供座標的站號，同格只計一次。':'區域背景 · 附檔無座標。右三欄涵蓋 117–125°E、19–27°N，僅按季節並列，不代表採樣站現場環境。'
 const head=['季節',`${k} (${z} m)`,'水溫 °C','鹽度 PSU','流速 m/s']
 download=[['季節','年份','站號','範圍',...head.slice(1).flatMap(h=>[h,h+' n'])]]
 const summary=seasons.map((name,i)=>{
 const a=layer.filter(r=>r.q===i&&(!loc||loc.has(r.s))),ids=new Set(a.map(r=>grid(...loc.get(r.s))))
 const out=[calc(a),...env[i].map(arr=>stat(arr.filter(r=>!loc||ids.has(r[0])).map(r=>r[1])))]
 download.push([name,y||'全部',s||'全部',loc?'站位':'區域',...out.flatMap(t=>[t.v??'',t.n])])
 return out
 })
 $('Table').innerHTML='<table><thead><tr>'+head.map(t=>`<th>${t}</th>`).join('')+'</tr></thead><tbody>'+summary.map((a,i)=>`<tr><th>${seasons[i]}</th>${a.map(t=>`<td>${label(t)}</td>`).join('')}</tr>`).join('')+'</tbody></table>'
 const rank=summary.map(([a],i)=>({...a,i})).filter(a=>a.n).sort((a,b)=>b.v-a.v)
 $('Note').textContent=rank.length>1?`有資料的 ${rank.length} 季中，${k} 中位數最高為${seasons[rank[0].i]} 月（${fmt(rank[0].v)}），最低為${seasons[rank.at(-1).i]} 月（${fmt(rank.at(-1).v)}）。`:'有效季節不足，無法比較。'
 }
 const grid=(x,y)=>Math.round(x*4)+'|'+Math.round(y*4)
 function drawSeasons(){
 const choice=+$('Focus').value,order=choice===4?[1,2,3,0]:[choice]
 const wide=order.length===4,W=1120,H=wide?1690:1410
 let out=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:100%;height:auto;display:block;margin:auto" font-family="sans-serif" fill="#e3f6ff"><rect width="100%" height="100%" fill="#081f35" rx="20"/><text x="32" y="48" font-size="31" font-weight="700">臺灣周邊海域四季葉綠素濃度空間分布圖</text><text x="32" y="84" font-size="21" fill="#91ddcf">TaiCOFI　2004–2023　｜　5 m　｜　62 站　｜　Total 各站季節中位數</text>`
 const pool=data.filter(r=>r.z===5&&Number.isFinite(r.Total)&&r.Total>=0)
 for(const [j,q] of order.entries()){
 const rows=pool.filter(r=>r.q===q)
 const panel=stationPanel(rows,5,'Total',0,0,q)
 out+=`<g transform="translate(${wide?12+554*(j%2):130} ${(wide?131:157)+Math.floor(j/2)*695}) scale(${wide?1:1.6})"><text x="23" font-size="25" font-weight="bold">${seasons[q]} 月</text><text x="508" text-anchor="end" font-size="19">${rows.length} 筆</text><g transform="translate(0 20)">${panel}</g></g>`
 }
 out+=`<g transform="translate(0 ${H-120})" font-size="18"><text x="35" y="6">濃度參考</text>${[0,.05,.1,.2,.5,1,2].map((v,i)=>`<g transform="translate(${196+137*i} 0)" text-anchor="middle"><circle r="${[3,6,10,16,22,26,30][i]}" fill="${['#387bc6','#22bacc','#38d48d','#ffda62','#ed673d','#bf3364','#bf3364'][i]}" stroke="white"/><text y="51">${v===2?'≥2':v}</text></g>`).join('')}<text x="35" y="91" fill="#b8d5e5">虛線圈為 2018 年 4 月補充站位，其餘依 2020 年報告。2013–2015 年缺測，濃度單位待確認。</text></g></svg>`
 $('Compare').innerHTML=out
 $('Picture').onclick=async()=>{
 const url=URL.createObjectURL(new Blob([out],{type:'image/svg+xml;charset=utf-8'}))
 try{
 const im=new Image();im.src=url;await im.decode()
 const c=document.createElement('canvas');c.width=W*3;c.height=H*3
 c.getContext('2d').drawImage(im,0,0,c.width,c.height)
 const file=await new Promise(resolve=>c.toBlob(resolve,'image/png'))
 if(!file)throw Error()
 const link=document.createElement('a');link.href=URL.createObjectURL(file);link.download=['winter','spring','summer','autumn','seasons'][choice]+'.png';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
 }catch{alert('PNG 產製失敗，請重新整理後再試。')}finally{URL.revokeObjectURL(url)}
 }
}
 $('Focus').onchange=drawSeasons
 $('Jump').onclick=()=>{if(+$('Focus').value!==4){$('Season').value=$('Focus').value;render()}root.querySelector('.chHead').scrollIntoView({block:'start'})}
 drawSeasons()
 chlorophyll.draw=render
 for(const id of ['Year','Depth','Station','Var'])$(id).onchange=render
 $('Season').onchange=$('Flow').onchange=render
 $('Strict').onchange=()=>$('Clear').onclick()
 $('All').onclick=()=>{$('Station').value='0';render()}
 function choose(e){const a=e.target.closest('[data-st]');if(a){$('Station').value=a.dataset.st;render()}}
 $('Geo').onclick=choose
 $('Geo').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose(e)}}
 $('Map').onclick=()=>App.go('atlas')
 $('Save').disabled=true
 $('Save').onclick=()=>C.download('chlorophyll-season.csv',C.toCSV(download[0],download.slice(1)),'text/csv')
 $('Clear').onclick=()=>{custom=false;loc=preset();$('Loc').value='';$('Msg').textContent='';render()}

 $('Loc').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 try{
 const lines=(await f.text()).trim().split(/\r?\n/),m=new Map()
 if(lines.shift().trim()!=='Station,lon,lat'||!lines.length)throw Error()
 for(const line of lines){
 const a=line.split(','),[s,x,y]=a.map(Number)
 if(a.length!==3||!Number.isInteger(s)||s<1||s>62||m.has(s)||!(x>=117&&x<=125&&y>=19&&y<=27))throw Error()
 m.set(s,[x,y])
 }
 custom=true;$('Strict').checked=false;loc=m;$('Msg').textContent=`已套用 ${m.size} 站，僅統計已提供座標的站號。`;render()
 }catch{$('Msg').textContent='格式、站號或範圍錯誤，維持原設定。'}
 }
 render()
 $('Source').textContent='正在載入 ODB 四季網格…'
 try{
 env=await Promise.all([13,14,15,16].map(async p=>{
 const [ct,ad]=await Promise.all([C.loadTile('ctd',p),C.loadTile('adcp',p)])
 return ['t','s','uv'].map(key=>{
 const flow=key==='uv',t=flow?ad:ct,c=t.cols,a=[]
 for(const i of t.byLevel.get(flow?30:5)||[]){
 const x=c.lon[i],y=c.lat[i],v=flow?Math.hypot(c.u[i],c.v[i]):c[key][i]
 if(x>=117&&x<=125&&y>=19&&y<=27&&Number.isFinite(v)){a.push([grid(x,y),v]);if(flow)vectors[p-13].set(grid(x,y),[c.u[i],c.v[i]])}
 }
 return a
 })
 }))
 $('Save').disabled=false;render()
 }catch(e){$('Source').textContent='ODB 資料未完整載入，請重新整理。葉綠素圖表仍可使用。';console.error(e)}
}