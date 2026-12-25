const $=id=>document.getElementById(id)
const cache=new Map()
function load(k){
 if(!cache.has(k))cache.set(k,fetch('maps/'+k+'.json').then(r=>{if(!r.ok)throw Error(k);return r.json()}))
 return cache.get(k)
}
const blue='#2561eb',teal='#00998c',scale=['#d9e8fc','#adcefc','#78a9f6','#4281ed','#2058c8']
const ids=['region:RU-VLG','region:RU-TY']
const extent=ps=>ps.reduce(([l,b,r,t],[x,y])=>[Math.min(l,x),Math.min(y,b),Math.max(r,x),Math.max(t,y)],[Infinity,Infinity,-Infinity,-Infinity])
const polys=f=>f.geometry.type==='Polygon'?[f.geometry.coordinates]:f.geometry.coordinates
export async function makeMap(features,p,go,icon,format){
 const [nat,parts,grids]=await Promise.all(['country','parts','grids'].map(load))
 const canvas=$('canvas'),ctx=canvas.getContext('2d'),tip=$('tip')
 const storeIds=Object.keys(features).filter(k=>p[k].kind==='store')
 const show={labels:true,roads:true,buildings:true,reach:true,links:true,shops:true}
 let state,W,H,cx,cy,z,base,cos,hit=[],pressed,tiles={},grid=[],stamp=0,frame,selected,metric='population'
 const local=()=>['settlement','store'].includes(state.kind)
 const xy=([x,y])=>state.kind==='country'?[x,y]:[x*cos*111.32,-111.32*y]
 const screen=([x,y])=>[(x-cx)*z+W/2,(y-cy)*z+H/2]
 const at=v=>screen(xy(v))
 const coord=k=>features[k].geometry.coordinates
 const point=k=>at(coord(k))
 const path=(rings,convert=at)=>{
   const a=new Path2D()
   for(const ring of rings){let first=true;for(const pt of ring){const [x,y]=convert(pt);if(first)a.moveTo(x,y);else a.lineTo(x,y);first=false}a.closePath()}
   return a
 }
 const paint=(a,fill,line,width=1)=>{
   if(fill){ctx.fillStyle=fill;ctx.fill(a,'evenodd')}
   if(line){ctx.strokeStyle=line;ctx.lineWidth=width;ctx.stroke(a)}
 }
 const dot=(x,y,r,color,border='white',w=1.5)=>{const a=new Path2D();a.arc(x,y,r,0,Math.PI*2);paint(a,color,border,w);return a}
 const text=(s,x,y,color='#475e79',font='650 12px Manrope',align='center',outline=true)=>{
   ctx.font=font;ctx.textAlign=align;ctx.textBaseline='middle'
   if(outline){ctx.strokeStyle='#ffffffdc';ctx.lineWidth=3;ctx.strokeText(s,x,y)}
   ctx.fillStyle=color;ctx.fillText(s,x,y)
 }
 function tag(s,x,y,id,color=blue,dir=1){
   const font='750 '+(W<600?11:13)+'px Manrope'
   ctx.font=font
   const w=Math.min(W-15,ctx.measureText(s).width+37),h=32
   const left=Math.max(6,Math.min(W-w-6,x-w/2)),top=y+(dir>0?16:-49)
   const a=new Path2D();a.roundRect(left,top,w,h,8)
   ctx.save();ctx.shadowColor='#13356838';ctx.shadowBlur=12;ctx.shadowOffsetY=3;paint(a,'white');ctx.restore()
   text(s,left+12,top+h/2,color,font,'left',false);text('›',left+w-13,top+15,color,'bold 19px Arial','center',false)
   hit.push({a,id})
 }
 let thematic='',hover=null
 const measures={population:'Население',stores:'Магазины',areaPer1000:'м² на 1 000 жителей',foodSalesRub:'Продажи продуктов, ₽'}
 const values=()=>ids.map(id=>p[id].annual[state.year][thematic])
 function fillFor(i){
   if(ids[i]===hover)return '#008e84'
   if(!thematic)return blue
   const v=values()
   return v[i]===Math.max(...v)?'#164ab5':'#72a5ff'
 }
 function country(){
   for(const [k,fill,line] of [['land','#f2f2ef','#d1d6d8'],['ru','#b0bfd0','#f8fbff'],['lake','#deeff8',null],['RU-VLG',fillFor(0),'#fff'],['RU-TY',fillFor(1),'#fff']]){
     const id='region:'+k
     for(const pts of nat[k]){
      const a=path([pts],screen);paint(a,fill,line,k.startsWith('RU')?1.4:.85)
      if(p[id])hit.push({id,a})
     }
   }
   if(show.labels)for(const [s,X,Y] of nat.labels.slice(0,-2)){
     const [x,y]=screen([X,Y])
     if(W<590 && z/base<1.6&&!['КИТАЙ','КАЗАХСТАН','Якутск'].includes(s))continue
     if(s===s.toUpperCase())text(s.split('').join(' '),x,y,'#939f9e','650 11px Manrope','center',false)
     else if(s.includes('море')||s.includes('океан'))text(s,x,y,'#759ab5','italic 13px Georgia','center',false)
     else if(z/base>1.3||!['Казань','Иркутск','Мурманск','Красноярск'].includes(s)){
       dot(x,y,2.7,'#647c95','#f8fbff',1);text(s,x+6,y,'#526b86','600 11px Manrope','left')
     }
   }
   nat.labels.slice(-2).forEach(([s,X,Y],i)=>{
     const [x,y]=screen([X,Y])
     dot(x,y,16,fillFor(i)+'35',null)
     hit.push({id:ids[i],a:dot(x,y,7,fillFor(i),'white',3)})
     tag(s,x,y,ids[i],hover===ids[i]?teal:blue,i===0?-1:1)
   })
 }
 function details(){
   const data=Object.values(tiles)
   const names=[]
   for(const k of [3,0,1,2]){
    if((k===0||k===1)&&!show.roads||k===2&&(!show.buildings||z<45))continue
    ctx.beginPath()
    for(const tile of data)for(const item of tile[k]){
      const named=typeof item[0]==='string',arr=named?item[1]:item
      const x=(arr[0]*cos*.0011132-cx)*z+W/2,y=(-arr[1]*.0011132-cy)*z+H/2
      if(k===2&&(x< -150||x>W+150||y< -150||y>H+150))continue
      ctx.moveTo(x,y)
      for(let i=2;i<arr.length;i+=2)ctx.lineTo((arr[i]*cos*.0011132-cx)*z+W/2,(-arr[i+1]*.0011132-cy)*z+H/2)
      if(named&&z>75&&x>60&&x<W-60&&y>65&&y<H-50)names.push([item[0],x,y])
    }
    if(k===2){ctx.fillStyle='#d5dad8';ctx.fill();ctx.strokeStyle='#c1caca';ctx.lineWidth=.6;ctx.stroke()}
    else if(k===3){ctx.strokeStyle='#99cdeb';ctx.lineWidth=3;ctx.stroke()}
    else {ctx.strokeStyle='#d3d9d9';ctx.lineWidth=k?6:3;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=k?4:1.6;ctx.stroke()}
   }
   if(show.labels){
     const drawn=[]
     for(const [s,x,y] of names)if(!drawn.some(([t,a,b])=>s===t||Math.abs(x-a)<145&&Math.abs(y-b)<38)){
       text(s,x,y,'#71838b','550 11px Manrope');drawn.push([s,x,y])
     }
   }
   if(show.reach&&state.kind==='store'&&state.scenario!=='without'){
     for(const [x,y,c] of grid){
       const [a,b]=at([x,y]),h=.092*z
       ctx.fillStyle=['','#0eae8899','#e8af3888','#ed814975'][c]
       ctx.fillRect(a-h*cos/2,b-h/2,Math.max(1,h*cos-.5),Math.max(1,h-.5))
     }
   }
 }
 function regions(){
   const {kind,id,view,year}=state
   const keys=kind==='region'?view.childIds:[id]
   const values=keys.map(k=>p[k].annual[year][metric]),sorted=[...values].sort((a,b)=>a-b)
   const tags=[]
   keys.forEach((k,i)=>{
     const geo=polys(features[k])
     for(const part of geo){
       const a=path(part)
       const pos=sorted.indexOf(values[i])
       paint(a,kind==='region'?scale[Math.floor(5*pos/keys.length)]:'#e3ecfc','#fff',1.8)
       if(kind==='region')hit.push({a,id:k,detail:format(values[i],metric==='areaPer1000'?1:0)})
     }
     if(kind==='region'&&show.labels){
       const pts=geo.reduce((a,b)=>a[0].length>b[0].length?a:b)[0].map(at)
       const [l,b,r,t]=extent(pts),x=(l+r)/2,y=(b+t)/2
       let s=p[k].label.replace(/ муниципальный .*/,'').replace(/^город /,'')
       if(r-l>55||s==='Вологда'||s==='Кызыл'||s==='Череповец')tags.push([s,x,y,values[i],k])
     }
   })
   const used=[]
   for(const [s,x,y,,k] of tags.sort((a,b)=>b[3]-a[3])){
     if(used.some(([a,b])=>Math.abs(a-x)<100&&Math.abs(b-y)<25))continue
     text(s,x,y,'#243b59','700 11px Manrope');used.push([x,y])
     const a=new Path2D();a.rect(x-38,y-10,76,20);hit.push({a,id:k})
   }
 }
 function markers(){
    const {id,kind,view,closure,scenario,mode}=state
    let ids=kind==='municipality'?view.childIds.filter(k=>p[k].kind==='settlement'):storeIds
    if(kind==='municipality'&&state.retail&&show.shops)ids=ids.concat(storeIds.filter(k=>features[k].properties.municipalityId===id&&!ids.includes(k)))
    if(local()&&!show.shops)ids=[]
    const focus=kind==='store'
    const recipients=closure?.scenarios?.[mode]?.recipients||{}
    const links=focus&&show.links?(scenario==='with'?state.competition.neighbors.map(v=>v.id):Object.keys(recipients)):[]
    const boxes=new Map()
    for(const k of ids){
       if(k===id||links.includes(k)||focus&&closure?.members.includes(k))continue
       const [x,y]=point(k)
       if(x<0||y<0||x>W||y>H)continue
       const size=kind==='municipality'?32:24,key=Math.floor(x/size)+':'+Math.floor(y/size)+p[k].kind
       if(!boxes.has(key))boxes.set(key,[])
       boxes.get(key).push(k)
    }
    function marker(k,isLink=false){
      const [x,y]=point(k),isShop=p[k].kind==='store'
      let color=isLink?teal:isShop?blue:'#405e91'
      if(kind==='settlement'&&p[k].parentId!==id)color='#7b90ad'
      const radius=isShop?12:p[k].population>5000?9:5
      const a=dot(x,y,radius,color,'white',2)
      if(isShop)text('▣',x,y-1,'white','bold 15px Arial','center',false)
      else if(show.labels&&p[k].population>3000)text(p[k].label,x,y-17)
      hit.push({a,id:k})
      if(isLink&&show.labels&&x>0&&x<W)text(scenario==='with'?p[k].label:format(recipients[k]/1e6,2)+' млн ₽',x,y+24)
    }
    for(const items of boxes.values()){
      if(items.length===1){marker(items[0]);continue}
      const [x,y]=point(items[0])
      const a=dot(x,y,items.length>99?19:15,'#2c64d5','white',2)
      text(items.length,x,y,'white','700 12px Manrope','center',false);hit.push({a,items})
    }
    if(kind==='municipality')return
    const [x,y]=point(id)
    for(const k of links){
      const [u,v]=point(k)
      ctx.save();ctx.strokeStyle=teal;ctx.lineWidth=2.5;ctx.setLineDash([6,4]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();ctx.restore()
    }
    links.forEach(k=>marker(k,true))
    const color=scenario==='without'&&focus?'#ba4848':'#12346a'
    hit.push({a:dot(x,y,14,color,'white',3),id})
    text(focus?(scenario==='without'?'×':'▣'):'•',x,y-1,'white','bold 19px Arial','center',false)
    tag(p[id].label,x,y,id,color,-1)
 }
 function draw(){
   if(!state||!W)return
   hit=[];ctx.lineJoin='round';ctx.lineCap='round'
   ctx.fillStyle=state.kind==='country'?'#deeff8':local()?'#eff1eb':'#e6edf2';ctx.fillRect(0,0,W,H)
   if(state.kind==='country')country()
   else if(local()){details();markers()}
   else {regions();if(state.kind==='municipality')markers()}
 }
 function queue(){cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)}
 function requestTiles(){
   if(!local())return
   const start=++stamp
   const x=cx/(cos*111.32),y=-cy/111.32
   const w=Math.min(.27,W/(2*z*cos*111.32))+.07,h=Math.min(.14,H/(2*z*111.32))+.04
   const jobs=[]
   for(let i=Math.floor((x-w)*10/4);i<=Math.floor((x+w)*10/4);i++)
   for(let j=Math.floor((y-h)*5);j<=Math.floor((y+h)*5);j++)if(parts.includes(i+'-'+j))jobs.push(load(i+'-'+j))
   Promise.all(jobs).then(res=>{if(start===stamp){tiles=Object.assign({},...res);queue()}})
 }
 function fit(){
   if(!state||!W)return
   const {id,kind,view}=state
   if(kind==='country'){cx=-440;cy=-740;base=Math.min(W/8710,H/5370)}
   else{
     const pts=local()?[coord(id)]:polys(features[id]).flat(2)
     cos=Math.cos(pts[0][1]*Math.PI/180)
     if(kind==='settlement')pts.push(...view.childIds.map(coord))
     const [l,b,r,t]=extent(pts.map(xy))
     cx=(l+r)/2;cy=(b+t)/2
     base=Math.min(W/(r-l||.01)*.81,H/(t-b||.01)*.73,local()?Math.min(W,H)/(kind==='store'?2.8:3.6):100)
   }
   z=base;queue();requestTiles()
 }
 function resize(){
   if(!canvas.clientWidth)return
   const d=window.devicePixelRatio||1
   const initial=!W||canvas.clientWidth!==W;W=canvas.clientWidth;H=canvas.clientHeight
   canvas.width=W*d;canvas.height=H*d;ctx.setTransform(d,0,0,d,0,0)
   if(initial||!z||z===base)fit();else {queue();requestTiles()}
 }
 new ResizeObserver(resize).observe(canvas)
 function zoom(k,x=W/2,y=H/2){
   const old=z;z=Math.min(Math.max(1000,base*32),Math.max(base*.55,z*k))
   cx+=(x-W/2)*(1/old-1/z);cy+=(y-H/2)*(1/old-1/z)
   tip.hidden=true;queue();requestTiles()
 }
 $('plus').onclick=()=>zoom(1.55);$('minus').onclick=()=>zoom(1/1.55);$('fit').onclick=fit
 canvas.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?1.25:.8,e.offsetX,e.offsetY)}
 const locate=(x,y)=>{const d=window.devicePixelRatio||1;return hit.findLast(v=>ctx.isPointInPath(v.a,x*d,y*d))}
 canvas.onpointerdown=e=>{pressed=[e.offsetX,e.offsetY,cx,cy];canvas.setPointerCapture(e.pointerId);tip.hidden=true;$('layers').hidden=true}
 canvas.addEventListener('pointerleave',()=>{hover=null;tip.hidden=true;queue()})
 canvas.onpointermove=e=>{
   const x=e.offsetX,y=e.offsetY
   if(pressed){cx=pressed[2]-(x-pressed[0])/z;cy=pressed[3]-(y-pressed[1])/z;queue();return}
   const v=locate(x,y);canvas.style.cursor=v?'pointer':'grab';tip.hidden=!v
   if(state.kind==='country'){
     if(hover!==v?.id){hover=v?.id;queue()}
     if(v?.id){
       const id=v.id,y=p[id].annual[state.year]
       tip.textContent=[p[id].label+' · '+state.year,'Жители  '+format(y.population),'Муниципалитеты  '+p[id].municipalities,'Магазины  '+format(y.stores),'Площадь на 1 000 чел.  '+format(y.areaPer1000,1)+' м²','Продукты  '+format(y.foodSalesRub/1e9,2)+' млрд ₽','Открыть регион →'].join('\n')
       tip.style.left=Math.max(4,Math.min(x+15,W-tip.offsetWidth-5))+'px'
       tip.style.top=Math.max(5,Math.min(e.offsetY+12,H-tip.offsetHeight-5))+'px'
     }
     return
   }
   if(v){tip.textContent=v.id?p[v.id].label+(v.detail?' · '+v.detail:''):v.items.length+' объектов · приблизить';tip.style.left=Math.max(2,Math.min(x+12,W-240))+'px';tip.style.top=Math.max(0,y-54)+'px'}
 }

 canvas.onpointercancel=()=>pressed=null
 canvas.onpointerup=e=>{
   if(!pressed)return
   const x=e.offsetX,y=e.offsetY,[a,b]=pressed;pressed=null
   if(Math.hypot(x-a,y-b)>4){requestTiles();return}
   const v=locate(x,y)
   if(v?.id&&v.id!==state.id)go(v.id)
   if(v?.items){if(z>=800)state.pick(v.items);else zoom(2.2,x,y)}
 }
 function controls(){
    const {kind,retail,scenario}=state
    const opts={labels:'Подписи',...(local()?{roads:'Дороги',buildings:'Здания'}:{}),...((local()||kind==='municipality'&&retail)?{shops:'Магазины'}:{}),...(kind==='store'?{links:'Связи с магазинами',reach:'Пешеходный охват'}:{})}
    $('mapbar').innerHTML=(kind==='country'?'<select id="theme" aria-label="Сравнить два региона">'+Object.entries({'':'Доступность данных',...measures}).map(([k,v])=>'<option value="'+k+'" '+(k===thematic?'selected':'')+'>'+v+'</option>').join('')+'</select>':kind==='region'?'<select id="metric" aria-label="Показатель заливки">'+Object.entries({population:'Население',areaPer1000:'м² на 1 000 жителей',stores:'Магазины',foodSalesRub:'Продажи продуктов, ₽'}).map(([k,v])=>'<option value="'+k+'" '+(k===metric?'selected':'')+'>'+v+'</option>').join('')+'</select>':'')+'<button id="layerBtn">'+icon('layers')+' Слои</button>'
    $('layers').hidden=true
    $('layers').innerHTML=Object.entries(opts).map(([k,v])=>'<label><input type="checkbox" data-show="'+k+'" '+(show[k]?'checked':'')+'>'+v+'</label>').join('')
    $('layerBtn').onclick=()=>{$('layers').hidden=!$('layers').hidden}
    $('layers').onchange=e=>{show[e.target.dataset.show]=e.target.checked;legend();queue()}
    if($('theme'))$('theme').onchange=e=>{thematic=e.target.value;queue();legend()}
    if($('metric'))$('metric').onchange=e=>{metric=e.target.value;queue();legend()}
    $('credits').innerHTML=kind==='country'?'<a target="_blank" href="https://www.naturalearthdata.com/">Natural Earth</a> · Схематическая карта':'© <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · 13.12.2026'+(kind==='store'?' · WorldPop 2021':'')
    legend()
 }
 function legend(){
   const {kind,scenario}=state
   let items=kind==='country'?(thematic?[[ '#72a5ff','Меньше'],['#164ab5','Больше'],['#b0bfd0','Вне сравнения']]:[[blue,'Есть детализация'],['#b0bfd0','Без детализации']]):
   kind==='region'?scale.map((c,i)=>[c,i===0?'Меньше':i===4?'Больше':'']):
   kind==='municipality'?[['#405e91','Населённые пункты'],[blue,'Группы точек']]:
   kind==='store'&&show.reach&&scenario!=='without'&&grid.length?[['#0eae88','до 5 мин'],['#e8af38','5–10 мин'],['#ed8149','10–15 мин']]:
   kind==='store'?[[teal,scenario==='with'?'Соседи':'Получатели спроса'],[blue,'Магазины']]:[[blue,'Магазины'],['#7b90ad','Рядом']]
   $('legend').innerHTML=items.map(([c,v])=>'<span><b class="swatch" style="background:'+c+'"></b>'+v+'</span>').join('')
 }
 return s=>{
    const change=selected!==s.id
    if(!state||state.retail!==s.retail)metric=s.retail?'areaPer1000':'population'
    state=s;selected=s.id;tip.hidden=true;hover=null
    if(change){grid=[];tiles={};stamp++;resize();fit()
      const key=s.closure?.groupId||s.key
      if(s.kind==='store'&&grids[key])Promise.all(grids[key].map(k=>load('grid'+k))).then(list=>{
        if(selected!==s.id)return
        grid=list.flatMap(([pos,r])=>r[key].map(([i,k])=>[...pos[i],k]));legend();queue()
      })
    }
    controls();queue()
 }
}

