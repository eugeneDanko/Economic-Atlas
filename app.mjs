import {federal,sources} from './federal.mjs'
import {openAtlas} from './atlas.mjs'
import {makeMap} from './map.mjs'
const $=id=>document.getElementById(id)
const paths={map:'M3 5l6-3 6 3 6-3v17l-6 3-6-3-6 3z M9 2v17M15 5v17',chart:'M4 20V10h3v10zM11 20V4h3v16zM18 20v-7h3v7z',search:'M20 20l-5-5 M17 10a7 7 0 1 1-14 0a7 7 0 1 1 14 0',book:'M12 6Q8 3 2 4v15q6-1 10 2 4-3 10-2V4q-6-1-10 2v15',calendar:'M3 5h18v16H3z M3 10h18M8 3v4M16 3v4',shop:'M4 11v10h16V11M2 10l3-7h14l3 7q-2 5-5 1-2 4-5 0-3 4-5 0-3 4-5-1M9 21v-6h6v6',fit:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',people:'M15 20v-2q0-4-6-4t-6 4v2M12.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M16 4q6 3 0 7M17 15q5 0 4 5',arrow:'M5 12h14M14 6l6 6-6 6',right:'M9 6l6 6-6 6',rub:'M7 21V3h7a5 5 0 0 1 0 10H4M4 17h12',pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0q0 5-8 13M15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0'}
function icon(k,size=18){return '<i><svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[k]+'"/></svg></i>'}
document.querySelectorAll('[data-icon]').forEach(x=>x.outerHTML=icon(x.dataset.icon))
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=(v,n=0)=>v==null?'—':Number(v).toLocaleString('ru-RU',{maximumFractionDigits:n})
const cash=v=>v==null?'—':Math.abs(v)>=1e9?num(v/1e9,2)+' млрд ₽':Math.abs(v)>=1e6?num(v/1e6,2)+' млн ₽':num(v)+' ₽'
const pct=v=>v==null?'—':num(v,2)+'%'
const caption=(s,w=false)=>'<div class="note '+(w?'warn':'')+'">'+s+'</div>'
const lines=items=>'<div class="lines">'+items.map(([a,b])=>'<div><span>'+a+'</span><b>'+b+'</b></div>').join('')+'</div>'
const title=(name,right='')=>'<div class="title"><h2>'+name+'</h2>'+right+'</div>'
const card=(name,body,wide=false)=>'<article class="card '+(wide?'wide':'')+'">'+title(name)+body+'</article>'
const kpis=items=>'<div class="kpis">'+items.map(([name,v,i])=>'<div class="kpi"><div class="label">'+icon(i,16)+name+'</div><b>'+v+'</b></div>').join('')+'</div>'
const bar=(label,value,ratio,id='',color='#306be8')=>'<'+(id?'button data-id="'+id+'"':'div')+' class="bar"><div class="flex"><span>'+label+'</span><strong>'+value+'</strong></div><div class="track"><div style="width:'+(Number.isFinite(ratio)?Math.min(100,Math.max(0,ratio*100)):0)+'%;background:'+color+'"></div></div></'+(id?'button':'div')+'>'
const kinds={country:'Россия',region:'Регион',municipality:'Муниципалитет',settlement:'Населённый пункт',store:'Торговая точка'}
const modes={base:'Базовый',weakOutside:'Слабая внешняя конкуренция',strongOutside:'Сильная внешняя конкуренция',countStress:'Стресс-тест реестра'}
const metricLabels={population:'Население',stores:'Магазины',foodSalesRub:'Продажи продовольствия',areaPer1000:'м² на 1 000 жителей'}
const regs=['region:RU-VLG','region:RU-TY'],pilots=['osm:node/11108771882','osm:node/11045919643']
let atlas,p,features,renderMap,serial=0,S
const norm=s=>s.toLowerCase().replaceAll('ё','е').replace(/[.,]+/g,' ').replace(/\s+/g,' ').trim()
const name=id=>id==='ru'?'Россия':p[id].annual?.[S.year]?.label||p[id].label
const addr=id=>[p[id].street,p[id].house].filter(Boolean).join(', ')
const path=id=>{let a=[];while(id){a.unshift(id);id=p[id].parentId}return a}

const go=id=>set({id,scenario:id===S.id?S.scenario:'with',sector:p[id]?.kind==='store'?'retail':S.sector})
function set(updates){
 const next={...S,...updates}
 const hash=new URLSearchParams(Object.fromEntries(['id','year','tab','sector','mode','scenario'].map(k=>[k,next[k]]))).toString()
 if(location.hash.slice(1)!==hash)location.hash=hash
}
const btn=(id,label)=>'<button data-id="'+id+'">'+label+'</button>'
function mini(id){
 const geom=features[id].geometry
 const rings=(geom.type==='MultiPolygon'?geom.coordinates:[geom.coordinates]).map(x=>x[0])
 const pts=rings.flat(),xx=pts.map(a=>a[0]),yy=pts.map(a=>a[1])
 const l=Math.min(...xx),t=Math.max(...yy),w=Math.max(...xx)-l,h=(t-Math.min(...yy))*1.75
 return '<svg class="mini" viewBox="0 0 '+w+' '+h+'"><path fill="'+(id===regs[0]?'#2865ea':'#06998c')+'" d="'+rings.map(a=>'M'+a.map(([x,y])=>(x-l).toFixed(2)+','+((t-y)*1.75).toFixed(2)).join('L')+'Z').join('')+'"/></svg>'
}
function row(k,desc='',right='',shape=false){
 return '<button class="row" data-id="'+k+'">'+(shape?mini(k):'')+'<span>'+esc(name(k))+(desc?'<small>'+esc(desc)+'</small>':'')+'</span>'+(right?'<strong>'+right+'</strong>':'')+icon('right',16)+'</button>'
}
function list(ids,region=false){
 const el=document.createElement('div')
 el.innerHTML=(ids.length>7?'<input class="filter" placeholder="Найти в списке" aria-label="Найти в списке">':'')+'<div class="listBody"></div>'
 const target=el.querySelector('.listBody')
 function refresh(q=''){
  const filtered=ids.filter(k=>norm(name(k)+' '+addr(k)).includes(norm(q)))
  target.innerHTML=filtered.slice(0,100).map(k=>{
    const a=p[k],y=a.annual?.[S.year]
    return row(k,a.kind==='store'?(addr(k)||'Адрес не указан'):region?num(y.population)+' жителей · '+a.municipalities+' МО':'',
      region?'':a.kind==='store'?'':y?num(S.retail?y.areaPer1000:y.population):num(a.population),region)
  }).join('')||caption('Нет подходящих записей')
  if(filtered.length>100)target.innerHTML+=caption('Первые 100 из '+filtered.length+'. Уточните поиск.')
  target.scrollTop=0
 }
 refresh()
 if(el.querySelector('input'))el.querySelector('input').oninput=e=>refresh(e.target.value)
 return el
}
const sum=(a,f)=>a.reduce((s,x)=>s+f(x),0)
function series(id){
 if(id!=='ru')return S.view.series
 return federal
}
function spark(key,wide=false){
 const data=series(S.id),vs=data.map(a=>a[key]),max=Math.max(...vs),min=Math.min(...vs)
 const w=wide?500:340,h=wide?174:103,a=45,end=w-21,b=h-23
 const xy=vs.map((v,i)=>[a+(end-a)*i/(vs.length-1),12+(b-20)*(max-v)/(max-min||1)])
 const path=xy.map(([x,y])=>x+','+y).join(' L')
 const federalScale=S.id==='ru'?{
   population:[1e6,'млн чел.','Население на 1 января'],turnover:[1e12,'трлн ₽','Оборот розницы'],
   wage:[1000,'тыс. ₽','Средняя зарплата'],unemployment:[1,'%','Безработица'],intensity:[1000,'тыс. ₽','Оборот на жителя']
 }[key]:null
 const fmt=x=>federalScale?num(x/federalScale[0],1):key==='population'?num(x/1000,max>1e5?0:1):key==='foodSalesRub'?num(x/1e9,2):num(x)
 const unit=federalScale?federalScale[1]:key==='population'?'тыс. чел.':key==='foodSalesRub'?'млрд ₽':''
 return title(federalScale?.[2]||metricLabels[key],'<small>'+unit+'</small>')+'<svg class="spark" viewBox="0 0 '+w+' '+h+'"><defs><linearGradient id="grad'+key+'" x2="0" y2="1"><stop stop-color="#4781ff" stop-opacity=".23"/><stop offset="1" stop-color="#4781ff" stop-opacity=".02"/></linearGradient></defs>'+
 [0,.5,1].map(r=>'<path stroke="#d7e1ef" stroke-dasharray="3 3" d="M'+a+' '+(12+r*(b-20))+'H'+end+'"/><text x="0" y="'+(16+r*(b-20))+'">'+fmt(max-r*(max-min))+'</text>').join('')+
 '<path fill="url(#grad'+key+')" d="M'+path+'V'+b+'H'+a+'Z"/><path stroke="#306beb" fill="none" stroke-width="2.7" stroke-linejoin="round" d="M'+path+'"/>'+
 xy.map(([x,y],i)=>'<circle cx="'+x+'" cy="'+y+'" r="3.6" fill="'+(S.year===data[i].year?'#2461ec':'white')+'" stroke="#2461ec" stroke-width="2"><title>'+data[i].year+' · '+(federalScale?num(vs[i]/federalScale[0],3)+' '+unit:num(vs[i],2))+'</title></circle><text text-anchor="middle" x="'+x+'" y="'+(h-3)+'">'+data[i].year+'</text>').join('')+'</svg>'
}
function headline(){
 const {id,kind,retail,year,profile:a}=S
 const ru=kind==='country'
 if(ru)return '<div class="eyebrow">Федеральный уровень</div><div class="flex"><h1>Россия</h1><button class="badge" data-help>Источники ↗</button></div><p class="sub">'+(retail?'Розничная торговля':'По всей стране')+' · '+year+'</p>'
 const meta=kind==='store'?[a.shop==='supermarket'?'Супермаркет':'Магазин у дома',addr(id)].filter(Boolean).join(' · '):kind==='settlement'?'Перепись 2021 · карта 2026':retail?'Розничная торговля · '+year:'Общие показатели · '+year
 return '<div class="eyebrow">'+kinds[kind]+'</div><div class="flex"><h1>'+esc(name(id))+'</h1>'+'</div><p class="sub">'+esc(meta)+'</p>'
}
function metrics(){
 const {kind,profile:a,annual:y,mode,scenario}=S
 if(kind==='store'){
   const sale=S.demand?.sales?.[mode],work=S.labor?.scenarios?.[mode],f=S.finance?.scenarios?.[mode],c=S.closure?.scenarios?.[mode]
   if(scenario!=='with'&&c){
     const x=scenario==='compare'?c.delta:c.after
     return caption((scenario==='compare'?'Изменение':'После закрытия')+' · известные точки МО')+kpis([['Оборот',cash(x.salesRub),'rub'],['Занятость, FTE',num(x.fte,2),'people'],['ФОТ',cash(x.payrollRub),'rub'],['Добавленная стоимость',cash(x.valueAddedRub),'chart']])
   }
   return kpis([['Охват за 15 мин, чел.',num(S.reach?.minutes?.[2]),'people'],['Оборот за год',cash(sale),'rub'],['Занятость, FTE',num(work?.fte,2),'people'],['Добавленная стоимость',cash(f?.valueAddedRub),'chart']])
 }
 if(kind==='country'){
   const turnover=['Оборот розницы',num(y.turnover/1e12,2)+' трлн ₽','shop']
   const pop=['Население',num(y.population/1e6,2)+' млн чел.','people']
   const wage=['Средняя зарплата',cash(y.wage),'rub']
   return kpis(S.retail?[turnover,['Оборот на жителя',cash(y.intensity),'people'],pop,wage]:
     [pop,turnover,wage,['Безработица',pct(y.unemployment),'chart']])
 }
 if(kind==='settlement')return kpis([['Жители · 2021',num(a.population),'people'],['Точки на карте',num(a.mappedRecords),'shop']])
 if(S.retail)return kpis([['Всего магазинов',num(y.stores),'shop'],['Площадь залов',num(y.areaM2/1000,1)+' тыс. м²','layers'],['м² на 1 000 чел.',num(y.areaPer1000,1),'people'],['Продажи продуктов',cash(y.foodSalesRub),'rub']])
 const count=kind==='region'?a.municipalities:a.inhabited
 return kpis([['Население',num(y.population),'people'],[kind==='municipality'?'Пунктов с жителями¹':'Муниципалитеты',num(count),'map'],['Всего магазинов',num(y.stores),'shop'],['Продажи продуктов',cash(y.foodSalesRub),'rub']])+(kind==='municipality'?caption('¹ По переписи 2021 года'):'')
}
function actions(){
 if(S.kind!=='store'||S.year!==2025||!S.closure?.scenarios)return ''
 return '<div class="actions"><div class="switch">'+Object.entries({with:'С точкой',without:'Без точки',compare:'Сравнить'}).map(([k,v])=>'<button data-sc="'+k+'" class="'+(S.scenario===k?'on':'')+'">'+v+'</button>').join('')+'</div><select aria-label="Сценарий спроса" id="mode">'+Object.entries(modes).map(([k,v])=>'<option value="'+k+'" '+(k===S.mode?'selected':'')+'>'+v+'</option>').join('')+'</select></div>'
}
function change(){
 const c=S.closure?.scenarios?.[S.mode]
 if(!c)return ''
 const rows=[['salesRub','Оборот'],['fte','Ставки, FTE'],['payrollRub','ФОТ'],['employerRub','Расходы на труд'],['valueAddedRub','Добавленная стоимость']]
 return '<div class="scroll"><table><thead><tr><th>Точки муниципалитета</th><th>До</th><th>После</th><th>Изменение</th></tr></thead><tbody>'+rows.map(([key,label])=>'<tr><td>'+label+'</td>'+['before','after','delta'].map(k=>'<td class="'+(c[k][key]<0?'neg':'')+'">'+(key==='fte'?num(c[k][key],2):cash(c[k][key]))+'</td>').join('')+'</tr>').join('')+'<tr><td>HHI</td>'+[c.hhiBefore,c.hhiAfter,c.hhiDelta].map(v=>'<td>'+num(v,5)+'</td>').join('')+'</tr></tbody></table></div>'
}
function transfers(){
 const c=S.closure?.scenarios?.[S.mode]
 if(!c)return ''
 return [['Внутри МО',c.localTransferRub],['В другие МО',c.otherMunicipalitiesRub],['Внешние покупки',c.outsideGainRub],['Нет замены за 15 минут',c.noAlternativeRub]].map(([k,v],i)=>bar(k,cash(v),v/c.closed.salesRub,'',i<2?'#0c998b':'#dc9343')).join('')+caption('Внешние покупки могут остаться на территории. Получатели неизвестны.')
}
function links(){
 const c=S.closure?.scenarios?.[S.mode]
 const after=S.scenario!=='with'&&c
 const a=after?Object.entries(c.recipients).map(([id,v])=>[id,'+'+cash(v)]):S.competition.neighbors.map(x=>[x.id,num(x.minutes,1)+' мин'])
 return title(after?'Получатели спроса':'Ближайшие магазины')+(a.map(([id,v])=>row(id,addr(id),v)).join('')||caption('Другие доступные точки в реестре не найдены. Проверьте полноту карты.',true))
}
function warning(){
 if(S.kind!=='store')return ''
 if(S.year!==2025)return caption('Карта и охват по данным 2026 года и населению 2021 года. Экономическая модель доступна за 2025 год. <button data-year="2025">Выбрать 2025</button>',true)
 if(!S.demand?.sales)return caption('Нет маршрутов из смоделированных ячеек. Оборот и последствия закрытия неизвестны.',true)
 const flags=S.finance.inputFlags
 const notes=[]
 if(flags.includes('largeCorrection'))notes.push('значительная поправка населения')
 if(flags.includes('possibleDuplicate'))notes.push('возможный дубль')
 if(flags.includes('allIndustries'))notes.push('зарплата по всем отраслям')
 if(flags.includes('assumedHours'))notes.push('условный график')
 if(S.finance.scenarios[S.mode].costAboveValueAdded)notes.push('расходы на труд выше оценки ВДС')
 return caption('Экономическая модель · 2025'+(notes.length?' · '+notes.join(', '):'')+'.',!!notes.length)
}
function children(){
 const {kind,id,view}=S
 if(kind==='country')return regs
 if(kind==='store')return []
 return [...view.childIds].sort((a,b)=>(p[b].annual?.[S.year]?.population||p[b].population||0)-(p[a].annual?.[S.year]?.population||p[a].population||0))
}
function childTitle(){
 if(S.kind==='country')return title('Регионы с детализацией','<small>2 региона</small>')
 const n=children().filter(k=>S.kind!=='municipality'||p[k].kind==='settlement').length
 return title(({country:'Доступные регионы',region:'Муниципалитеты',municipality:'Населённые пункты',settlement:'Магазины на карте'})[S.kind],'<small>'+num(n)+'</small>')
}
function side(){
 const {kind,year,retail}=S
 const store=kind==='store'
 const a=$('side')
 a.classList.toggle('national',kind==='country')
 if(kind==='country'){
   a.innerHTML=headline()+'<section class="regions">'+childTitle()+'<div id="child"></div></section>'+
     title('Показатели России','<small>'+year+'</small>')+metrics()+'<div class="block">'+spark(retail?'turnover':'population')+'</div>'+
     '<button class="primary" data-tab="info">'+icon('chart')+'Инфографика России '+icon('arrow')+'</button>'+
     caption('Росстат · ЕЭК · <button data-help>Источники и методология</button>')
   addChildren()
   a.scrollTop=0
   return
 }
 a.innerHTML=headline()+actions()+metrics()+warning()+
 (S.annual?'<div class="block">'+spark(retail?'foodSalesRub':'population')+'</div>':'')+
 '<button class="primary" data-tab="info">'+icon('chart')+'Открыть инфографику '+icon('arrow')+'</button>'+
 '<div class="block">'+(store?(S.scenario!=='with'?transfers():'')+links():childTitle()+'<div id="child"></div>')+'</div>'+
 (S.annual?caption('Статистика за '+year+' год охватывает все форматы магазинов. На карте показаны только супермаркеты и магазины у дома из OpenStreetMap.'):'')+
 '<button class="minor" data-help>Источники и методика '+icon('book',15)+'</button>'
 if(!store)addChildren()
 a.scrollTop=0
}
function addChildren(){
 let items=children()
 if(S.kind==='municipality'){
   const orphans=items.filter(k=>p[k].kind==='store');items=items.filter(k=>p[k].kind==='settlement')
   if(orphans.length)$('child').insertAdjacentHTML('afterend','<div class="block">'+title('Точки без привязки к поселению')+orphans.map(k=>row(k,addr(k))).join('')+'</div>')
 }
 if(!items.length){$('child').innerHTML=caption('В этом срезе нет привязанных магазинов. Другие точки могут отсутствовать в реестре.');return}
 if(S.kind==='region'||S.kind==='municipality')$('child').innerHTML='<small>'+(S.kind==='region'?(S.retail?'м² на 1 000 жителей':'Жители · '+S.year):'Жители · 2021')+'</small>'
 $('child').append(list(items,S.kind==='country'))
}
function economics(){
 const {mode,finance:f,labor:l,demand:d,kind}=S
 const s=f?.scenarios?.[mode],work=l?.scenarios?.[mode]
 if(!s)return ''
 return card('Финансы · модель 2025',lines([['Продовольственный оборот',cash(s.salesRub)],['Начисленный ФОТ',cash(s.payrollRub)],['Расходы на труд',cash(s.employerRub)],['Добавленная стоимость',cash(s.valueAddedRub)],['Расходы на труд в обороте',pct(s.laborSharePct)]])+
 caption(kind==='store'?'ВДС условно равна 17% оборота. Расходы на труд включают надбавку 30% к ФОТ.':num(f.calculated)+' групп магазинов · '+modes[mode]+'. Только рассчитанная часть реестра.'))+
 card('Занятость · модель 2025',lines([['Полные ставки, FTE',num(work.fte,2)],['ФОТ за год',cash(work.annualPayrollRub)],...(kind==='store'?[['Часов за неделю',num(l.weeklyHours)],['Ориентир оплаты в месяц',cash(l.monthlyWageRub)],['Людей при полной ставке',num(work.peopleFull)],['Людей при 0,75 ставки',num(work.peopleThreeQuarters)]]:[])])+caption('Сценарная потребность в труде. Фактический штат неизвестен.'))
}
function infographic(){
 const {kind,profile:a,annual:y,view:v,year,scenario,mode,closure:c,demand:d,area,reach,retail}=S
 let body=''
 if(y){
   if(kind==='country'){
     const plots=retail?['turnover','intensity']:['population','turnover','wage','unemployment']
     body+=plots.map(k=>'<article class="card">'+spark(k,true)+'</article>').join('')
     body+=card('Как читать показатели',lines([['Население на 1 января',num(y.population)+' чел.'],['Оборот в текущих ценах',num(y.turnover/1e9,1)+' млрд ₽'],['Годовой оборот на жителя',cash(y.intensity)],['Средняя начисленная зарплата в месяц',cash(y.wage)],['Среднегодовая безработица',pct(y.unemployment)]])+caption('Оборот включает все группы товаров. На жителя рассчитано делением на население на 1 января. Изменение цен влияет на динамику.')+'<button class="minor" data-help>Источники и методология ↗</button>')
   }else body+=card('Динамика за 2020–2025 годы',spark(retail?'foodSalesRub':'population',true))+card('Розничная торговля',spark(retail?'stores':'foodSalesRub',true)+caption('Продажи в текущих ценах. Число магазинов и площадь за 2022–2024 годы по IV кварталу.'))
   if(kind==='country')body+=card('Сравнение двух пилотных регионов · '+year,caption('Продажи продовольствия охватывают только часть розничного оборота.')+Object.entries(metricLabels).map(([k,label])=>'<h3>'+label+'</h3>'+regs.map((id,i)=>{const val=p[id].annual[year][k];return bar(esc(name(id)),k==='foodSalesRub'?cash(val):num(val,1),val/Math.max(...regs.map(j=>p[j].annual[year][k])),id,i?'#099589':'#326aed')}).join('')).join(''))
   if(kind==='region'){
     const list=v.ranking
     body+=card('Площадь залов на 1 000 жителей',caption('Среднее по региону '+num(y.areaPer1000,1)+' м² · '+year)+list.map(id=>{const val=p[id].annual[year].areaPer1000;return bar(esc(name(id)),num(val,1)+' м²',val/p[list[0]].annual[year].areaPer1000,id)}).join(''))
     const ind=a.indicators
     body+=card('Региональные показатели',lines(Object.entries(ind).filter(([k])=>['Y477110071','Y477110360','Y477110005','Y477110378','Y477110418','Y477110223'].includes(k)).map(([k,x])=>[esc(x.label.split(': ')[0])+' · '+x.year,k==='Y477110418'?pct(x.value):cash(x.value*(k==='Y477110378'?1:1e6))]))+caption('Последние доступные значения. Даты указаны отдельно от периода карты.'))
   }
   if(v?.formats)body+=card('Форматы магазинов · 2025',Object.entries(atlas.manifest.formatLabels).map(([k,label])=>bar(esc(label),num(v.formats[k]),(v.formats[k]||0)/y.stores)).join(''))
   if(kind==='municipality'){
     body+=card('Обеспеченность магазинами',lines([['Площадь залов',num(y.areaM2,1)+' м²'],['На 1 000 жителей',num(y.areaPer1000,2)+' м²'],['В регионе на 1 000 жителей',num(p[a.parentId].annual[year].areaPer1000,2)+' м²'],['Записей на карте · 2026',num(a.mappedRecords)]]))
     if(d)body+=card('Спрос жителей · модель 2025',lines([['Исходный ориентир',cash(d.budget)],['Распределено между магазинами',cash(d.assigned[mode])],['Внешние покупки',cash(d.outside[mode])],['Без маршрута за 15 минут',cash(d.noRoute)],['Вне расчёта',cash(d.unmodeled)]]))
   }
   if(retail&&kind!=='country')body+=economics()
 }else if(kind==='settlement'){
   body+=card('Населённый пункт',lines([['Жители · перепись 2021',num(a.population)],['Место по населению в МО',num(a.rank)],['Координаты',features[S.id].geometry.coordinates.slice().reverse().map(x=>num(x,5)).join(' · ')]]))
   if(v.comparison.length)body+=card('Сравнение по численности · 2021',v.comparison.map(k=>bar(esc(name(k)),num(p[k].population),p[k].population/p[v.comparison[0]].population,k)).join(''))
   if(d)body+=card('Спрос жителей · базовая модель 2025',lines([['Всего',cash(d.budget)],['У известных магазинов',cash(d.assigned)],['Внешние покупки',cash(d.outside)],['Без маршрута',cash(d.noRoute)]])+Object.entries(d.destinations).sort((a,b)=>b[1]-a[1]).map(([k,x])=>row(k,addr(k),cash(x))).join(''))
 }else{
   const current=c?.scenarios?.[mode]
   const changes=current?card('Закрытие · '+esc(name(c.municipality)),change()+caption('Изменения рассчитаны для известных магазинов муниципалитета. HHI измеряет концентрацию между точками.'),true)+card('Куда переходит оборот',transfers())+card('Потеря доступа к магазину',[5,10,15].map((n,i)=>{const value=sum(Object.values(c.lostAccessByOrigin),v=>v[i]);return bar('За '+n+' минут',num(value)+' чел.',value/Math.max(1,...[0,1,2].map(j=>sum(Object.values(c.lostAccessByOrigin),v=>v[j]))))}).join('')+caption('Модельные жители всех затронутых пунктов. Пороги не суммируются.')):''
   if(scenario!=='with')body+=changes
   body+=card('Паспорт магазина',lines([['Адрес',esc(addr(S.id)||'Нет адреса')],['Бренд',esc(a.brand||'—')],['Оператор по карте',esc(a.operator||'—')],['Режим работы',esc(a.opening_hours||'Нет данных')],['Площадь основания',area.footprintM2?num(area.footprintM2,1)+' м²':'—'],['Площадь зала по документам','Нет данных'],['Ориентир для расчёта',d?num(d.areaM2,2)+' м²':'—']])+caption('<a target="_blank" rel="noopener" href="'+esc(a.url)+'">OpenStreetMap ↗</a> · '+a.snapshot))+
   card('Пешеходный охват · с точкой',reach?.minutes?reach.minutes.map((x,i)=>bar('До '+[5,10,15][i]+' минут',num(x)+' чел.',x/reach.census)).join('')+caption('Жители своего населённого пункта по модели WorldPop. Не определён маршрут для '+num(reach.unknown)+' чел.')+lines([['Ближайшая точка для',num(S.competition.nearest15)+' чел.'],['Дополнительный путь при закрытии',S.competition.extraMinutes==null?'—':num(S.competition.extraMinutes,1)+' мин']]):caption('Недостаточно данных для оценки охвата.'))
   body+=card('Связи на карте',links())
   if(d?.sales)body+=card('Оборот до закрытия · 2025',Object.entries(d.sales).map(([m,val])=>bar(modes[m],cash(val),val/Math.max(...Object.values(d.sales)),'',m===mode?'#1462ed':'#9ab8ed')).join('')+caption('Сопоставление сценариев спроса. Фактическая выручка неизвестна.'))
   if(scenario==='with')body+=economics()+changes
   if(S.pilot)body+=card('Первоначальный пример · отдельно',lines([['Условная зона','2 200 жителей'],['Условные конкуренты','5'],['Зал по допущению','630 м²'],['Средний оборот',cash(S.pilot.extended.annualSalesRub.mean)],['Интервал P10–P90',cash(S.pilot.extended.annualSalesRub.p10)+' – '+cash(S.pilot.extended.annualSalesRub.p90)]])+caption('Условная модель Васильевского. Её допущения отличаются от расчёта карты.'))
 }
 if(kind!=='store')body+='<article class="card">'+childTitle()+'<div id="child"></div></article>'
 $('info').innerHTML='<div class="title"><div>'+headline()+'</div><button class="minor" data-tab="map">'+icon('map')+'На карту</button></div>'+actions()+metrics()+warning()+'<div class="grid">'+body+'</div><button class="minor" data-help>'+icon('book')+'Источники и методика</button>'
 if(kind!=='store')addChildren()
}
function modal(html){
 $('modal').innerHTML=html
 if(!$('dialog').open)$('dialog').showModal()
}
function help(){
 modal('<h2>Как читать атлас</h2><p>Выберите регион, муниципалитет, населённый пункт или магазин. Переход на инфографику сохраняет выбор. Детализация доступна по Вологодской области и Республике Тыва.</p>'+sources+'<h3>Статистика и карта</h3><p>Статистика Росстата в обработке «Если быть точным» — <a href="https://tochno.st/datasets/bdmo" target="_blank">муниципалитеты</a>, <a href="https://tochno.st/datasets/regions_collection" target="_blank">регионы</a> и <a href="https://tochno.st/datasets/allsettlements" target="_blank">перепись</a>. 2020–2025 годы. Значения региона собраны по МО. Прочерк означает отсутствие данных.</p><p>Обзорная карта — <a target="_blank" href="https://www.naturalearthdata.com/">Natural Earth</a>. Детали — © <a target="_blank" href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>, ODbL 1.0, 13.12.2026. Только два формата розницы. Реестр неполный, возможны дубли. Границы ориентировочные.</p><h3>Оценки для магазинов · 2025</h3><p>Население переписи 2021 распределено по весам <a href="https://doi.org/10.5258/SOTON/WP00839" target="_blank">WorldPop R2025A</a>. Цветные ячейки показывают модельную доступность при ходьбе 4,5 км/ч. На карте связи с конкурентами показаны прямыми линиями. Они не обозначают маршрут.</p><p>Муниципальные продажи продовольствия распределены между ячейками. Покупатель выбирает магазины в пределах 15 минут с учётом времени пути и площади. Часть спроса остаётся за пределами реестра. Площадь оценена по формату или сети. Учитываются четыре сценария спроса.</p><p>FTE — эквивалент полной ставки. Занятость усредняется по площади и обороту. Зарплата — муниципальный ориентир. Расходы на труд условно равны 130% ФОТ, добавленная стоимость — 17% оборота.</p><h3>Закрытие</h3><p>Группа возможных дублей исключается целиком. Спрос пересчитывается при прежних внешних условиях без ограничений мощности. Потери относятся только к рассчитанным объектам. Отсутствие известной альтернативы не доказывает отсутствие других магазинов.</p><a target="_blank" href="ATLAS_DATA.md">Техническое описание и формулы ↗</a>')
}
function pick(ids){modal('<h2>Объекты на карте</h2><div id="pick"></div>');$('pick').append(list(ids))}
async function refresh(){
 const ticket=++serial
 const u=new URLSearchParams(location.hash.slice(1))
 const id=Object.hasOwn(p,u.get('id'))?u.get('id'):'ru'
 const kind=p[id]?.kind||'country',year=atlas.manifest.years.includes(+u.get('year'))?+u.get('year'):2025
 const tab=u.get('tab')==='info'?'info':'map'
 const retail=kind==='store'||u.get('sector')==='retail',view=id==='ru'?null:atlas.select(id,year)
 const s={id,year,tab,kind,retail,sector:retail?'retail':'all',view,profile:p[id],pick,
 mode:Object.hasOwn(modes,u.get('mode'))?u.get('mode'):'base',
 scenario:kind==='store'&&['compare','without'].includes(u.get('scenario'))?u.get('scenario'):'with'}
 if(view?.annual)s.annual=view.annual
 if(view&&(kind==='store'||tab==='info'))await Promise.all(['area','reach','competition','closure','finance','labor','demand','scenario'].map(async k=>{
    if(view[k])s[k==='scenario'?'pilot':k]=await view[k]()
 }))
 if(!s.closure?.scenarios)s.scenario='with'
 s.key=s.closure?.groupId||id
 if(ticket!==serial)return
 S=s
 if(id==='ru')S.annual=series(id).find(x=>x.year===year)
 $('year').value=year
 $('crumb').innerHTML=[btn('ru',icon('globe')+' Россия'),...(view?view.path.map(x=>btn(x.id,esc(x.label))):[])].join(icon('right',14))
 $('crumb').scrollLeft=$('crumb').scrollWidth
 document.querySelectorAll('nav button').forEach(x=>x.classList.toggle('on',x.dataset.tab===tab))
 $('industry').value=S.sector
 $('industry').disabled=kind==='store'
 $('up').hidden=!view
 $('up').onclick=()=>go(s.profile.parentId||'ru')
 $('choose').onclick=()=>{modal('<h2>Выбор территории</h2><div id="places"></div>');$('places').append(list([...regs,...regs.flatMap(k=>atlas.select(k,year).childIds)]))}
 if($('side').dataset.id!==id){fold(false);$('side').dataset.id=id}
 $('workspace').hidden=tab!=='map';$('info').hidden=tab==='map'
 if(tab==='map'){$('info').replaceChildren();side();renderMap(S)}
 else{$('side').replaceChildren();infographic()}
 document.title=name(id)+' · Экономический атлас'
 window.scrollTo(0,0)
}
let search
function results(){
 const q=norm($('query').value.trim()).split(/\s+/)
 const ids=q[0]?search.filter(([,v])=>q.every(word=>v.includes(word))).sort((a,b)=>Number(b[1].startsWith(q[0]))-Number(a[1].startsWith(q[0]))).slice(0,35).map(x=>x[0]):[...regs,...pilots]
 $('results').innerHTML='<small>'+(q[0]?'Результаты поиска':'Быстрый переход · поиск по названию или адресу')+'</small>'+ (ids.map(k=>row(k,[kinds[p[k].kind],...path(k).slice(0,-1).map(name),addr(k)].filter(Boolean).join(' · '))).join('')||caption('Совпадений нет'))
 $('results').hidden=false
}
function fold(collapsed){
 $('side').hidden=collapsed
 $('workspace').classList.toggle('collapsed',collapsed)
 const b=$('fold')
 b.setAttribute('aria-expanded',String(!collapsed))
 b.title=collapsed?'Показать статистику':'Скрыть статистику'
 b.setAttribute('aria-label',b.title)
 b.innerHTML=icon('right')+(collapsed?' Сводка':'')
}
async function start(){
 $('fold').onclick=()=>fold(!$('side').hidden)
 const compact=matchMedia('(max-width: 550px)')
 const placeholder=()=>$('query').placeholder=compact.matches?'Поиск по атласу':'Регион, адрес или магазин'
 compact.onchange=placeholder
 placeholder()
 $('choose').innerHTML=icon('right',16)
 $('industry').onchange=e=>set({sector:e.target.value})
 atlas=await openAtlas(new URL('./',import.meta.url));p=atlas.profiles
 const layers=await Promise.all(['region','municipality','settlement','store'].map(k=>atlas.layer(k)))
 features=Object.fromEntries(layers.flatMap(l=>l.features.map(f=>[f.id,f])))
 search=Object.keys(p).map(k=>[k,norm([p[k].label,addr(k),...path(k).slice(0,-1).map(x=>p[x].label),k,p[k].brand,p[k].operator].join(' '))])
 renderMap=await makeMap(features,p,go,icon,num)
 $('year').innerHTML=[...atlas.manifest.years].reverse().map(y=>'<option>'+y+'</option>').join('')
 $('year').onchange=e=>set({year:+e.target.value,scenario:'with'})
 $('query').onfocus=results;$('query').oninput=results
 document.onkeydown=e=>{
  if(e.key==='Escape')$('results').hidden=true
  if(e.key==='/'&&!e.target.matches('input,select')){e.preventDefault();$('query').focus()}
  if(e.key==='Enter'&&e.target===$('query'))$('results').querySelector('button')?.click()
 }
 document.onchange=e=>{if(e.target.id==='mode')set({mode:e.target.value})}
 document.onclick=e=>{
   const b=e.target.closest('button')
   if(!e.target.closest('#find')||b)$('results').hidden=true
   if(!e.target.closest('#layers,#layerBtn'))$('layers').hidden=true
   if(!b)return
   const x=b.dataset
   if(x.id){$('dialog').close();$('query').value='';$('query').blur();go(x.id)}
   if(x.tab)set({tab:x.tab})

   if(x.sc)set({scenario:x.sc})
   if(x.year)set({year:+x.year})
   if(b.id==='help'||'help' in x)help()
   if(b.classList.contains('close'))$('dialog').close()
 }
 window.onhashchange=()=>refresh().catch(fail)
 await refresh()
}
function fail(err){console.error(err);modal('<h2>Не удалось открыть данные</h2><p>Запустите локальный сервер атласа и обновите страницу.</p>'+esc(err.message))}
start().catch(fail)
