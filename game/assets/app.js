import {surface, count, still, cancelMotion, disposeUI} from './interface-motion.js';
import {gameFeedback} from './feedback.js';
const $=s=>document.querySelector(s), tg=window.Telegram?.WebApp;
tg?.ready(); tg?.expand(); tg?.disableVerticalSwipes?.();
try{tg?.setHeaderColor?.('#FAF8F5');tg?.setBackgroundColor?.('#FAF8F5')}catch{}
const feedback=gameFeedback(tg,$('#sound'));
const colors=['#3A86FF','#FF5A5F','#2EC4B6','#F59E0B','#8338EC','#FF7A00'];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const currency=new Intl.NumberFormat('uk-UA');
const money=n=>currency.format(n)+' Б';
const modeName=m=>m==='quick'?'Швидка':'Класична';
const TOKENS=[
  {name:'Рюкзак',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6V4a3 3 0 0 1 6 0v2"/><rect x="5" y="6" width="14" height="15" rx="4"/><path d="M8 13h8v4H8z"/></svg>'},
  {name:'Кросівка',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16h18v3H3z"/><path d="M5 16l2-7 4 2 3-3 5 4v4"/></svg>'},
  {name:'Літачок',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 3L3 11l7 3 3 7 8-18z"/></svg>'},
  {name:'Стаканчик',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1.5 12h-9z"/><path d="M5 8h14"/><path d="M12 8l2-5"/></svg>'},
  {name:'Навушники',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14a8 8 0 0 1 16 0"/><rect x="3" y="13" width="4" height="7" rx="2"/><rect x="17" y="13" width="4" height="7" rx="2"/></svg>'},
  {name:'Глобус',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="11" r="6"/><path d="M6 11h12"/><path d="M12 5a9 9 0 0 1 0 12"/><path d="M8 21h8M12 17v4"/></svg>'}
];
const flagSvg='<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2" width="2" height="12" rx="1" fill="#5B6073"/><path d="M4 2.5l9 3-9 3z" fill="var(--owner)"/></svg>';
const tileAccent=i=>{
  if(i===0||[3,8,10,13,18].includes(i))return '#E5B800';
  if(i===5||i===15||[1,2,4].includes(i))return '#2EC4B6';
  if([6,7,9].includes(i))return '#8338EC';
  if([11,12,14].includes(i))return '#3A86FF';
  return '#FF5A5F';
};
const specialLabel=(tile,i)=>{
  if(i===0)return '1 Вересня · +160 Б за коло';
  if(i===5)return 'Велика перерва · Відпочинок';
  if(i===15)return 'Після уроків · Тихий сквер';
  if([3,8,10].includes(i))return 'Записка з парти · Шанс';
  if([13,18].includes(i))return 'Фонд класу · Казна';
  return tile.district;
};
const dialog=$('dialog'), sheet=$('#sheet');
const backButton=tg?.isVersionAtLeast?.('6.1') ? tg.BackButton : null;
backButton?.hide();
backButton?.onClick(dismissSheet);
dialog.addEventListener('close',()=>{if(!dialog.open)backButton?.hide()});
let lobby, room, board, roomTab='log', lobbyTab='rooms', busy=false, polling=false, epoch=0, scene, fallback=false, lastVisual, rosterRoom, turnId, resultKey, statusKey, actionKey;
let offset=0, connectionFailed=false;
let deedSignature='';
let feedMarkup, listingMarkup;
let hudRecord={shown:0,target:null,room:null};
let lastEventRoom=null, lastEventRoll=null, eventTimer=0, flipTimer=0;
const ticketKey='lyceum.game.'+(tg?.initDataUnsafe?.user?.id||'session');
let ticket='';
try{ticket=sessionStorage.getItem(ticketKey)||''}catch{}
let closingSheet=false;
function dismissSheet(){
  if(!dialog.open||closingSheet)return;
  closingSheet=true;
  surface(dialog,{y:9,scale:.992},{duration:.12,type:'tween',ease:'easeIn'},()=>{
    if(closingSheet&&dialog.open)dialog.close();
    closingSheet=false;
  });
}
dialog.addEventListener('cancel',e=>{e.preventDefault();dismissSheet()});
dialog.querySelector('.dialog-head').addEventListener('submit',e=>{e.preventDefault();dismissSheet()});
function error(message='',fromSync=false){
  const el=$(dialog.open&&!fromSync?'#sheet-error':'#error');
  // A successful background poll must not erase validation feedback.
  if(fromSync&&!message&&el.dataset.source!=='connection')return;
  el.dataset.source=fromSync?'connection':'action';
  el.textContent=message;el.hidden=!message;
}
function access(show,message){
  $('.access-panel').hidden=!show;
  $('main').hidden=show;
  if(show){
    $('#access-status').textContent=message;
    $('#access-retry').hidden=false;
    if(dialog.open)dialog.close();
  }
}
$('#access-retry').onclick=()=>void poll();
async function api(path,data){
  const options={headers:{'X-Telegram-Init-Data':tg?.initData||'','X-Game-Session':ticket},cache:'no-store'};
  try{options.headers['X-Student-Launch']=sessionStorage.getItem('school-launch')||''}catch{}
  if(AbortSignal.timeout)options.signal=AbortSignal.timeout(12000);
  if(data){options.method='POST';options.headers['Content-Type']='application/json';options.body=JSON.stringify(data)}
  let r;try{r=await fetch('/game/api/'+path,options)}catch{throw Error('Зв’язок перервано. Відновлюємо з’єднання…')}
  const date=Date.parse(r.headers.get('Date'));if(Number.isFinite(date))offset=date+500-Date.now();
  const session=r.headers.get('X-Game-Session');if(session){ticket=session;try{sessionStorage.setItem(ticketKey,session)}catch{}}
  if(r.status===204)return null;
  const result=await r.json().catch(()=>({error:'Сервер тимчасово недоступний.'}));
  if(!r.ok){if(r.status===403){access(true,result.error)}const err=Error(result.error||'Не вдалося виконати дію.');err.status=r.status;throw err}
  return result;
}
function modal(html,section='Монополія',refreshing=false){
  const opening=!dialog.open;
  const reversing=closingSheet;
  closingSheet=false;
  delete sheet.dataset.tile;
  sheet.innerHTML=html;
  $('#sheet-error').hidden=true;
  sheet.querySelector('h2').id='dialog-title';
  $('#sheet-section').textContent=section;
  if(!dialog.open){dialog.showModal();backButton?.show()}
  dialog.scrollTop=0;
  if(opening){dialog.style.transform='';surface(dialog,{y:[16,0],scale:[.988,1]})}
  else if(reversing)surface(dialog,{y:0,scale:1});
  else if(!refreshing)surface(sheet,{x:[7,0]});
}
function btn(label,act,primary=false,disabled=false){return '<button data-act="'+act+'" class="'+(primary?'primary':'')+'" '+(disabled?'disabled':'')+'>'+label+'</button>'}
const me=()=>room?.players.find(p=>p.id===lobby?.me);
const active=()=>room?.players[room.turn];
const mine=()=>active()?.id===lobby?.me;
const ownerName=id=>room?.players.find(p=>p.id===id)?.name||'Вільна ділянка';
const labels=document.createElement('div');
labels.className='labels';
$('#stage').append(labels);
let labelPositions, labelVersion, railTile, lastOwners, captionKey;
const tileMarkup=new WeakMap();
const labelBoxes=[];
const labelSize=new ResizeObserver(entries=>{
  for(const entry of entries){
    const size=entry.borderBoxSize?.[0] ?? entry.borderBoxSize;
    const width=size?.inlineSize ?? entry.target.offsetWidth;
    const height=size?.blockSize ?? entry.target.offsetHeight;
    if(!width || !height)continue;
    const box=labelBoxes[Number(entry.target.dataset.tile)];
    if(box){box.w=width;box.h=height}
  }
  if(labelPositions && !fallback)placeLabels(...labelPositions);
});
function placeLabels(points,width,height){
  labelPositions=[points,width,height];
  for(const box of labelBoxes){
    const [x,y]=points[box.tile];
    const margin=width<760 ? -22 : 10;
    box.visible=x>=margin && y>=margin && x<=width-margin && y<=height-margin;
    box.x=x;box.y=y;
  }
  // Long Ukrainian names need extra clearance on the foreshortened edges.
  // Work in projected pixels with cached border boxes, without measuring layout per frame.
  if(width>=760 && height>=420){
    for(let pass=0;pass<5;pass++){
      let overlap=false;
      for(let i=0;i<labelBoxes.length;i++)for(let j=i+1;j<labelBoxes.length;j++){
        const a=labelBoxes[i], b=labelBoxes[j];
        if(!a.visible||!b.visible)continue;
        const dx=b.x-a.x,dy=b.y-a.y;
        const spread=Math.min((a.w+b.w+5)/(2*Math.max(.01,Math.abs(dx))),
          (a.h+b.h+5)/(2*Math.max(.01,Math.abs(dy))))-1;
        if(spread<=.001)continue;
        const x=dx*spread*.5,y=dy*spread*.5;
        a.x-=x;b.x+=x;a.y-=y;b.y+=y;overlap=true;
      }
      if(!overlap)break;
    }
  }
  for(const box of labelBoxes){
    const label=box.element;
    if(label.hidden===box.visible)label.hidden=!box.visible;
    if(!box.visible)continue;
    const x=Math.round(Math.max(0,Math.min(width-box.w,box.x-box.w/2)));
    const y=Math.round(Math.max(0,Math.min(height-box.h,box.y-box.h/2)));
    if(x===box.left && y===box.top)continue;
    box.left=x;box.top=y;
    label.style.transform='translate3d('+x+'px,'+y+'px,0)';
  }
}
function renderTiles(){
  if(!board)return;
  const version=JSON.stringify([room?.deeds,room?.players.map(p=>[p.id,p.name]),fallback]);
  const changed=version!==labelVersion;
  if(changed){
    const rail=$('#tile-rail');
    const hosts=fallback?[$('#flat'),rail]:[labels,rail];
    for(const host of hosts){
      const overlay=host===labels;
      board.forEach((tile,i)=>{
        const html=tileButton(tile,i,overlay), current=host.children[i];
        if(current && tileMarkup.get(current)===html)return;
        const template=document.createElement('template');template.innerHTML=html;
        const next=template.content.firstElementChild;
        if(current){
          current.className=next.className;
          for(const key of ['--tile','--owner'])current.style.setProperty(key,next.style.getPropertyValue(key));
          current.setAttribute('aria-label',next.getAttribute('aria-label'));current.replaceChildren(...next.childNodes);
        }else{
          host.append(next);
          if(overlay){labelBoxes[i]={tile:i,element:next,w:22,h:22};labelSize.observe(next)}
        }
        const button=current||next;tileMarkup.set(button,html);
        const deed=room?.deeds[i], before=lastOwners?.deeds[i];
        if(deed && lastOwners?.code===room.code && (deed.owner!==before?.owner||deed.level!==before?.level)){
          const label=button.querySelector(overlay?'.index':'.label-copy');
          surface(label,{y:[3,0]});
          if(host.id==='flat')feedback.cue(before?.level<deed.level?'build':'claim');
        }
      });
    }
    lastOwners=room?{code:room.code,deeds:room.deeds}:null;
    if(!fallback && labelPositions)placeLabels(...labelPositions);
    labelVersion=version;
  }
  const tile=room?.deadline?active().pos:null;
  if(!changed && tile===railTile)return;
  for(const host of [fallback?$('#flat'):labels,$('#tile-rail')]){
    host.querySelector('.current-tile')?.classList.remove('current-tile');
    if(tile!==null)host.children[tile]?.classList.add('current-tile');
  }
  if(tile!==railTile && tile!==null){
    const rail=$('#tile-rail'), cell=rail.children[tile];
    rail.scrollTo({left:cell.offsetLeft-rail.offsetLeft,behavior:still()?'instant':'smooth'});
  }
  railTile=tile;
}
function tileButton(tile,i,overlay){
    const deed=room?.deeds[i];
    const owner=deed?room.players.findIndex(p=>p.id===deed.owner):-1;
    const value=tile.price?money(tile.price):specialLabel(tile,i).split(' · ')[0];
    const ownerLabel=deed?ownerName(deed.owner):tile.price?'Вільна ділянка':'';
    const name=(i+1)+'. '+tile.name;
    const stars=deed?.level?'<span class="star-pips" aria-hidden="true">'+'★'.repeat(deed.level)+'</span>':'';
    return '<button data-tile="'+i+'" class="'+(overlay?'tile-label ':'')+(deed?'owned':'')+
      '" style="--tile:'+tileAccent(i)+';--owner:'+(owner>=0?colors[owner%6]:'transparent')+
      '" aria-label="'+esc([name,value,ownerLabel].filter(Boolean).join(' · '))+'">'+
      (overlay?'<span class="index">'+(i+1)+'</span>':'')+
      '<span class="label-copy">'+esc(overlay?tile.name:name)+'</span><small>'+esc(value)+
      (deed?'<span class="owner-flag">'+flagSvg+'</span>'+stars:'')+'</small>'+
      (!overlay&&ownerLabel?'<small>'+esc(ownerLabel)+'</small>':'')+'</button>';
}
function deedState(i){
  return JSON.stringify([room?.code,room?.phase,room?.turn,room?.deeds[i],me()?.cash,room?.players.map(p=>p.out)]);
}
function detail(i){
  if(!board)return;const tile=board[i],d=room?.deeds[i];
  const refreshing=dialog.open&&sheet.dataset.tile===String(i);
  const previousForm=refreshing?$('#offer'):null;
  const draft=previousForm?new FormData(previousForm):null;
  const focused=previousForm?.contains(document.activeElement)?document.activeElement.name:null;
  const previousScroll=dialog.scrollTop;
  const district=tileAccent(i);
  const ownerIdx=d?room.players.findIndex(p=>p.id===d.owner):-1;
  let html='<div class="deed-card"><div class="deed-head" style="--district:'+district+'"><div class="eyebrow">'+esc(specialLabel(tile,i))+'</div><h2>'+esc(tile.name)+'</h2></div>';
  if(scene && tile.price)html+='<div class="deed-preview-wrap" id="deed-tilt"><img class="deed-view" src="'+scene.portrait(i)+'" alt=""></div>';
  if(tile.price){
    const level=d?.level||0;
    const rent=tile.rent*(1+level);
    html+='<div class="stats"><div><small>Ціна ділянки</small><strong>'+money(tile.price)+'</strong></div><div><small>Оренда за візит</small><strong>'+money(rent)+'</strong></div></div>';
    html+='<div class="upgrade-track"><div class="upgrade-stars" aria-label="Рейтинг ділянки '+level+' із 3">'+[1,2,3].map(s=>'<span class="star-slot'+(level>=s?' is-lit':'')+'" aria-hidden="true">★</span>').join('')+'<small>Рейтинг · '+level+'/3</small></div>';
    html+='<div class="rent-steps">'+[0,1,2,3].map(s=>'<span class="rent-step'+(level===s?' is-current':'')+'">'+(s?s+'★':'База')+' · '+money(tile.rent*(1+s))+'</span>').join('')+'</div></div>';
    const ownerChip=ownerIdx>=0?'<span class="owner-pill" style="--seat:'+colors[ownerIdx%6]+'"><span class="token-chip" aria-hidden="true">'+TOKENS[ownerIdx%6].svg+'</span>'+esc(ownerName(d.owner))+'</span>':'<strong>Вільна ділянка</strong>';
    html+='<div class="property-owner">'+ownerChip+(d?'<small>Поліпшення · '+money(tile.upgrade)+'</small>':'')+'</div>';
    if(room?.phase==='buy'&&mine()&&active()?.pos===i&&!d){
      html+='<div class="toolbar" style="margin-top:12px">'+btn('Купити · '+money(tile.price),'buy',true,me().cash<tile.price)+btn('На аукціон','pass')+'</div>';
    }
    if(d && d.owner===lobby.me && mine() && room.phase==='roll'){
      html+=btn('Поліпшити (+★) · '+money(tile.upgrade),'upgrade',true,d.level>=3||me().cash<tile.upgrade);
      html+='<form id="offer"><h3>Передача ділянки</h3><label>Кому запропонувати<select name="to">'+room.players.filter(p=>p.id!==lobby.me&&!p.out).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><label>Ціна, бали (Б)<input name="amount" type="number" inputmode="numeric" min="1" max="1000000" value="'+tile.price+'" required></label><button>Надіслати пропозицію</button></form>';
    }
  }else html+='<p>'+({'Подія':'Випадкова шкільна подія — записка з парти або фонд класу змінює баланс балів.','Старт':'«1 Вересня» · Кожне завершене коло приносить +160 Б.','Відпочинок':'Велика перерва · Тут можна перепочити без сплати оренди.'}[tile.district])+'</p>';
  html+='</div>';
  modal(html,'Клітинка '+(i+1)+' із '+board.length,refreshing);sheet.dataset.tile=i;deedSignature=deedState(i);
  const tiltWrap=$('#deed-tilt');
  if(tiltWrap){
    tiltWrap.onpointermove=e=>{
      if(e.pointerType==='touch')return;
      const r=tiltWrap.getBoundingClientRect();
      if(!r.width||!r.height)return;
      tiltWrap.style.setProperty('--ry',(((e.clientX-r.left)/r.width-.5)*12).toFixed(2)+'deg');
      tiltWrap.style.setProperty('--rx',((-((e.clientY-r.top)/r.height-.5))*12).toFixed(2)+'deg');
    };
    tiltWrap.onpointerleave=()=>{tiltWrap.style.setProperty('--rx','0deg');tiltWrap.style.setProperty('--ry','0deg')};
  }
  const form=$('#offer');
  if(draft&&form){
    form.elements.amount.value=draft.get('amount');
    const recipient=draft.get('to');
    if([...form.elements.to.options].some(option=>option.value===recipient))form.elements.to.value=recipient;
    if(focused)form.elements.namedItem(focused)?.focus({preventScroll:true});
  }
  if(refreshing)dialog.scrollTop=previousScroll;
}
function catalog(){
  if(!board)return;
  modal('<h2>Ділянки ліцею</h2><div class="catalog">'+board.map((tile,i)=>tileButton(tile,i,false)).join('')+'</div>');
}
$('#catalog').onclick=catalog;
$('#help').onclick=()=>modal('<h2>Правила гри</h2><p>Зберіть 2–6 учнів. Кожен починає з 900 Б (шкільних балів) та своєю 3D-фішкою: рюкзак, кросівка, літачок, стаканчик, навушники чи глобус.</p><p>Кидайте кубики, купуйте шкільні кабінети й збирайте бали оренди. За кожне пройдене коло «1 Вересня» нараховується +160 Б.</p><p>Відмовтеся від купівлі, щоб почати аукціон. Перемагає найбільша ставка на момент завершення торгів. Мінімальний крок — 10 Б.</p><p>Перед кидком відкрийте свою ділянку на полі або у вкладці «Власність», щоб додати зірку рейтингу або запропонувати обмін іншому гравцеві.</p><p>Якщо балів бракує на обов’язковий платіж, гравець вибуває. У класичній грі перемагає останній учасник, у швидкій після 12 кіл ходів — власник найбільшого капіталу.</p><p>На рішення є 40 секунд, у швидкій грі — 18. Після цього гра сама кидає кубики, відкриває або завершує аукціон.</p>');
$('#create').onclick=()=>modal(`<h2>Нова кімната</h2><form id="new">
  <fieldset><legend>Режим гри</legend>
    <label><input type="radio" name="mode" value="classic" checked><span>Класична<small>До перемоги одного гравця</small></span></label>
    <label><input type="radio" name="mode" value="quick"><span>Швидка<small>До 12 раундів</small></span></label>
  </fieldset>
  <fieldset><legend>Хто може приєднатися</legend>
    <label><input type="radio" name="access" value="public" checked><span>Усі гравці</span></label>
    <label><input type="radio" name="access" value="private"><span>Друзі за кодом</span></label>
  </fieldset><button class="primary">Створити кімнату</button></form>`,'Ігрові кімнати');
$('#join').onclick=()=>modal('<h2>Вхід за кодом</h2><form id="code"><label>Код кімнати<input name="code" maxlength="10" required autocomplete="off" spellcheck="false" autocapitalize="characters"></label><button class="primary">Приєднатися</button></form>');
function hideEventCard(){
  clearTimeout(eventTimer);clearTimeout(flipTimer);
  $('#event-flip').hidden=true;
  $('#event-card-inner').classList.remove('is-flipped');
}
$('#event-card-dismiss').onclick=hideEventCard;
function checkEventCard(){
  if(!room){lastEventRoom=lastEventRoll=null;hideEventCard();return}
  if(lastEventRoom!==room.code){lastEventRoom=room.code;lastEventRoll=room.roll;hideEventCard();return}
  if(room.roll<=lastEventRoll)return;
  lastEventRoll=room.roll;
  const recent=room.log.slice(-3);
  let found=null;
  for(let k=recent.length-1;k>=0;k--){
    const m=recent[k].match(/^(Перемога на олімпіаді|Ремонт обладнання|Стипендія ліцею|Витрати на екскурсію)\s*·\s*([+-]\d+)/);
    if(m){found=m;break}
  }
  if(!found)return;
  const rollNote=recent.find(line=>/\s·\s\d+\s·\s/.test(line))||'';
  const isFund=rollNote.includes('Науковий грант')||rollNote.includes('Рада ліцею');
  const label=isFund?'Фонд класу':'Записка з парти';
  const deltaNum=Number(found[2]);
  const wrap=$('#event-flip'), inner=$('#event-card-inner'), deltaEl=$('#event-reveal-delta');
  wrap.dataset.kind=isFund?'fund':'note';
  $('#event-cover-kind').textContent=label;
  $('#event-reveal-kind').textContent=label;
  $('#event-reveal-title').textContent=found[1];
  deltaEl.textContent=(deltaNum>0?'+':'')+money(deltaNum);
  deltaEl.classList.toggle('is-loss',deltaNum<0);
  $('#event-reveal-who').textContent=rollNote.split(' · ')[0]||'Шкільна подія';
  inner.classList.remove('is-flipped');
  wrap.hidden=false;
  clearTimeout(flipTimer);clearTimeout(eventTimer);
  const flip=()=>{inner.classList.add('is-flipped');feedback.cue('card')};
  if(still())flip();else flipTimer=setTimeout(flip,780);
  eventTimer=setTimeout(hideEventCard,4200);
}
function renderLobby(){
  if(!lobby)return;
  const rows=lobbyTab==='rooms'?lobby.rooms.map(r=>'<div class="row"><div><strong>'+esc(r.name)+'</strong><small>'+modeName(r.mode)+' · '+r.size+'/6 учасників</small></div><button data-join="'+esc(r.code)+'">Увійти</button></div>'):
    lobby.leaders.map(([name,n],i)=>'<div class="row"><strong>'+ (i+1)+'. '+esc(name)+'</strong><span>Перемог · '+n+'</span></div>');
  const html=rows.join('')||'<p class="empty">'+(lobbyTab==='rooms'?'Поки немає відкритих кімнат.':'Тут з’являться переможці завершених партій.')+'</p>';
  if(html!==listingMarkup){$('#listing').innerHTML=html;listingMarkup=html}
}
function renderFeed(){
  let html='';
  if(roomTab==='assets'){
    html=Object.entries(room.deeds).map(([i,d])=>'<div class="row"><div><strong>'+esc(board[i].name)+'</strong><small>'+esc(ownerName(d.owner))+' · '+'★'.repeat(d.level||0)+' ('+d.level+'/3)</small></div><button data-tile="'+i+'">Деталі</button></div>').join('');
  }else if(roomTab==='chat')html=room.chat.slice().reverse().map(m=>'<p class="line"><strong>'+esc(m.name)+'</strong> · '+esc(m.text)+'</p>').join('');
  else html=room.log.slice().reverse().map(m=>'<p class="line">'+esc(m)+'</p>').join('');
  html=html||'<p class="empty">'+({assets:'Усі ділянки ще вільні.',chat:'Повідомлень ще немає.',log:'Очікуємо на початок партії.'}[roomTab])+'</p>';
  if(html!==feedMarkup){$('#feed').innerHTML=html;feedMarkup=html}
  $('#chat-form').hidden=roomTab!=='chat';
}
function updateClock(){
  const timer=$('#status time');
  if(!timer||!room)return;
  const remaining=Math.max(0,Math.ceil(room.deadline-(Date.now()+offset)/1000));
  const text=remaining+' с';
  if(timer.textContent!==text)timer.textContent=text;
  timer.classList.toggle('is-urgent',remaining>0&&remaining<=8);
}
function updateHudBalance(){
  const hud=$('#hud-balance'), cashEl=$('#hud-cash'), self=me();
  if(!room||!self){hud.hidden=true;hudRecord.room=null;hudRecord.target=null;cancelMotion(cashEl);return}
  hud.hidden=false;
  if(self.out){cancelMotion(cashEl);cashEl.textContent='Вибув(-ла)';hudRecord.target=0;return}
  if(hudRecord.room!==room.code||hudRecord.target===null){
    hudRecord.room=room.code;hudRecord.shown=self.cash;hudRecord.target=self.cash;
    cashEl.textContent=money(self.cash);return;
  }
  if(hudRecord.target!==self.cash){
    const gained=self.cash>hudRecord.target;
    hudRecord.target=self.cash;
    count(cashEl,hudRecord,self.cash,money);
    if(gained&&!still()){
      hud.classList.remove('is-boosting');
      void hud.offsetWidth;
      hud.classList.add('is-boosting');
    }
  }
}
const playerCards=new Map();
function clearCards(){
  for(const {cash,delta,mark} of playerCards.values()){
    cancelMotion(cash);cancelMotion(delta);cancelMotion(mark);
  }
  playerCards.clear();$('#players').replaceChildren();
  turnId=resultKey=statusKey=actionKey=undefined;
}
function renderPlayers(p){
  const host=$('#players'), nextTurn=room.deadline?p.id:null;
  for(const [id,card] of playerCards)if(!room.players.some(q=>q.id===id)){
    [card.cash,card.delta,card.mark].forEach(cancelMotion);card.el.remove();playerCards.delete(id);
  }
  room.players.forEach((q,i)=>{
    let card=playerCards.get(q.id);
    if(!card){
      const el=document.createElement('div');el.className='player';
      el.innerHTML='<div class="avatar"><span class="avatar-face"></span><span class="token-chip" aria-hidden="true"></span></div><strong></strong><small></small><span class="delta" aria-hidden="true" hidden></span><i class="turn-mark" aria-hidden="true"></i>';
      const [avatar,name,cash,delta,mark]=el.children;
      const [face,badge]=avatar.children;
      card={el,avatar,face,badge,name,cash,delta,mark,target:q.cash,shown:q.cash};
      cash.dataset.balance=q.id;playerCards.set(q.id,card);host.append(el);cash.textContent=money(q.cash);
    }
    const {el,face,badge,name,cash,delta,mark}=card;
    el.style.setProperty('--seat',colors[i%6]);
    el.title=q.name+' · '+TOKENS[i%6].name+' · '+board[q.pos].name;
    if(card.seat!==i){badge.innerHTML=TOKENS[i%6].svg;card.seat=i}
    const photo=typeof q.photo==='string'&&q.photo.startsWith('https://')?q.photo:'';
    if(card.photo!==photo||card.nameText!==q.name){
      if(photo){const img=new Image();img.src=photo;img.alt='';face.replaceChildren(img)}
      else face.textContent=q.name[0];
      name.textContent=q.name+(q.id===lobby.me?' · ви':'');card.photo=photo;card.nameText=q.name;
    }
    el.classList.toggle('active',nextTurn===q.id);el.classList.toggle('offline',q.out);
    el.classList.toggle('champion',room.winner===q.id);
    if(nextTurn===q.id && turnId!==undefined && turnId!==nextTurn)surface(mark,{scaleX:[.08,1]});
    if(q.out){
      cancelMotion(cash);cancelMotion(delta);delta.hidden=true;cash.textContent='Вибув(-ла)';
    }else if(card.target!==q.cash){
      const diff=q.cash-card.target;
      count(cash,card,q.cash,money);
      delta.classList.toggle('loss',diff<0);delta.textContent=(diff>0?'+':'')+money(diff);
      delta.hidden=still();
      if(!delta.hidden)surface(delta,{y:[3,0,0,-5],opacity:[.8,1,1,0]},
        {type:'tween',duration:1.12,times:[0,.16,.78,1]},()=>{delta.hidden=true});
    }
    card.target=q.cash;
  });
  if(nextTurn && turnId!==undefined && turnId!==nextTurn && mine())feedback.cue('turn');
  turnId=nextTurn;
}
function render(){
  if(rosterRoom!==room?.code){clearCards();rosterRoom=room?.code}
  const playing=!!room;$('#lobby').hidden=playing;$('#session').hidden=!playing;
  document.body.dataset.phase=room?.phase||'lobby';
  $('#subtitle').textContent=playing?'Кімната '+room.code:'Ігрові кімнати';
  updateHudBalance();
  checkEventCard();
  const nextCaption=(room?.code||'')+'/'+(room?.roll||0);
  if(captionKey!==nextCaption){
    const label=$('#stage-label'), roll=room?.dice?.length;
    label.replaceChildren();
    if(roll){
      const caption=document.createElement('span');caption.className='dice-caption';caption.textContent='Кубики · ';
      label.append(caption);
      room.dice.forEach((value,i)=>{
        if(i)label.append(' + ');
        const face=document.createElement('b');face.className='die-value'+(value===1||value===4?' is-red':'');face.textContent=value;label.append(face);
        if(fallback && lastOwners?.code===room.code && !still()){
          surface(face,{rotate:[i?15:-15,0],y:[-4,0]},{},i?undefined:()=>feedback.cue('impact'));
        }
      });
    }else label.textContent='20 клітинок';
    captionKey=nextCaption;
  }
  const visual=JSON.stringify([room?.code,room?.roll,room?.winner,room?.deeds,room?.players.map(p=>[p.id,p.pos,p.out])]);
  if(visual!==lastVisual){
    lastVisual=visual;
    const snapshot=room;
    queueMicrotask(()=>{
      if(disposed||!scene||lastVisual!==visual)return;
      try{scene.update(snapshot)}catch{useFlatBoard()}
    });
  }
  if(dialog.open && sheet.dataset.tile!==undefined && deedSignature!==deedState(sheet.dataset.tile)){
    detail(Number(sheet.dataset.tile));
  }
  renderTiles();
  if(!playing){$('#result').hidden=true;$('#activity').open=false;renderLobby();return}
  const p=active(), ph=room.phase;let buttons='', title='',caption='';
  $('#result').hidden=ph!=='finished';
  if(ph==='waiting'){title='Збір учасників';caption=room.players.length===1?'Запросіть ще одного гравця, щоб почати.':'Усі на місці? Ведучий може почати гру.';
    if(room.host===lobby.me)buttons+=btn('Почати гру','start',true,room.players.length<2);
    buttons+=btn('Запросити гравців','code-card')+btn('Вийти','leave');}
  else if(ph==='finished'){
    title='Підсумки партії';caption=modeName(room.mode)+' · Ходів зіграно: '+room.moves;
    if(resultKey!==room.winner){
      const standings=room.players.map(q=>{
        const assets=Object.entries(room.deeds).filter(([,deed])=>deed.owner===q.id);
        const capital=assets.reduce((sum,[key,deed])=>sum+board[key].price+board[key].upgrade*deed.level,q.cash);
        return {q,capital};
      }).sort((a,b)=>Number(b.q.id===room.winner)-Number(a.q.id===room.winner)||b.capital-a.capital);
      const ranks=standings.map(({q,capital},i)=>'<div class="rank"><strong>'+(i+1)+'. '+esc(q.name)+'</strong><span>'+money(capital)+'</span></div>').join('');
      $('#result').innerHTML='<div class="winner"><small>Переможець</small><strong>'+esc(ownerName(room.winner))+'</strong></div><div class="standings">'+ranks+'</div>';
      if(turnId!==undefined){
        surface($('#result .winner'),{y:[12,0],scale:[.985,1]});
        $('#result').querySelectorAll('.rank').forEach((row,i)=>surface(row,{x:[9,0]},{delay:.035*Math.min(i+1,5)}));
        feedback.cue('win');
      }
      resultKey=room.winner;
    }
    buttons+=btn('До кімнат','leave',true)
  }
  else{
    title=mine()?'Ваш хід':'Ходить '+p.name;caption=board[p.pos].name;
    if(ph==='roll' && mine())buttons+=btn('Кинути кубики','roll',true);
    if(ph==='buy'){
      caption='Купівля · '+caption+' · '+money(board[p.pos].price);
      if(mine())buttons+=btn('Купити · '+money(board[p.pos].price),'buy',true,me().cash<board[p.pos].price)+btn('На аукціон','pass');
    }
    if(ph==='auction'){title='Аукціон · '+board[room.auction.tile].name;caption=room.auction.bidder?ownerName(room.auction.bidder)+' · '+money(room.auction.amount):'Початкова ставка · 10 Б';
      if(!me().out)buttons+=btn('Підняти до '+money(room.auction.amount+10),'bid',true,me().cash<room.auction.amount+10)}
    if(room.offer){const o=room.offer;caption=ownerName(p.id)+' пропонує ділянку гравцеві '+ownerName(o.to)+'.';
      if(o.to===lobby.me)buttons+=btn('Придбати','accept',true,me().cash<o.amount)+btn('Відхилити','decline')}
    if(me().out)buttons+=btn('Вийти','leave');
    else buttons+=btn('Здатися','confirm-resign');
  }
  const statusState=JSON.stringify([!!room.deadline,title,caption,room.offer]);
  if(statusState!==statusKey){
    $('#status').innerHTML=(room.deadline?'<time></time>':'')+'<strong>'+esc(title)+'</strong><small>'+esc(caption)+'</small>';
    if(room.offer){
      const offer=room.offer;
      $('#status').insertAdjacentHTML('beforeend','<button class="trade-slip" data-tile="'+Number(offer.tile)+'"><span>'+esc(board[offer.tile].name)+'</span><b>'+money(offer.amount)+'</b></button>');
    }
    statusKey=statusState;
  }
  updateClock();
  if(buttons!==actionKey){$('#actions').innerHTML=buttons;actionKey=buttons}
  renderPlayers(p);
  renderFeed();
}
let invitedRoom=new URLSearchParams(location.search).get('join');
async function sync(){
  if(polling||busy||document.hidden)return;const generation=epoch;polling=true;
  try{
    if(room){const next=await api('rooms/'+room.code+'?v='+room.version);if(generation!==epoch)return;if(connectionFailed){connectionFailed=false;error('',true)}if(!next)return;room=next;}
    else{const next=await api('lobby');if(generation!==epoch)return;lobby=next;board=lobby.board;access(false);loadBoard();
      if(lobby.current){const resumed=await api('rooms/'+lobby.current);if(generation!==epoch)return;room=resumed}}
    if(generation===epoch){
      render();error('',true);
      if(invitedRoom){
        const code=invitedRoom;
        invitedRoom=null;
        if(/^[0-9A-F]{10}$/.test(code)&&room?.code!==code){
          if(room)error('Вийдіть із поточної кімнати, перш ніж прийняти інше запрошення.');
          else modal('<h2>Запрошення до кімнати '+esc(code)+'</h2><button class="primary" data-join="'+esc(code)+'">Приєднатися</button>');
        }
      }
    }
  }catch(e){if(generation===epoch){if($('main').hidden)access(true,e.message);connectionFailed=true;if(e.status===404){room=null;render()}error(e.message,true)}}finally{polling=false}
}
async function send(action,values={},enter=false){
  if(busy)return;busy=true;epoch++;error();const wasOpen=dialog.open;
  if(action==='roll')feedback.cue('roll');
  else if(action==='pass'||action==='accept'||action==='decline')feedback.cue('turn');
  try{const next=await api(enter?'rooms':'rooms/'+room.code,{version:room?.version,action,...values});
    if(wasOpen && dialog.open){closingSheet=false;cancelMotion(dialog);dialog.close()}
    if(next.left)room=null;else room=next;
    render();if(enter||next.left)surface($(room?'#session':'#lobby'),{y:[8,0]});return true;
  }catch(e){error(e.message);return false}finally{busy=false;if(!room)void sync()}
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tile!==undefined)detail(Number(b.dataset.tile));
  if(b.dataset.camera)scene?.camera(b.dataset.camera);
  if(b.dataset.join)send('join',{code:b.dataset.join},true);
  if(b.dataset.tab){const nav=b.closest('nav');nav.querySelectorAll('[data-tab]').forEach(tab=>tab.setAttribute('aria-pressed',String(tab===b)));nav.querySelector('.active')?.classList.remove('active');b.classList.add('active');
    if(nav.id==='room-tabs'){roomTab=b.dataset.tab;renderFeed()}else{lobbyTab=b.dataset.tab;renderLobby()}}
  if(b.dataset.act==='confirm-resign'){modal('<h2>Залишити партію?</h2><p>Ви втратите ділянки й вибудете з гри.</p>'+btn('Так, здатися','resign',true));return}
  if(b.dataset.act==='code-card'){
    const link=lobby.invite_base?lobby.invite_base+room.code:'';
    modal('<h2>Запросити гравців</h2><p>Код кімнати · '+esc(room.code)+'</p>'+
      (link?'<label>Посилання в Telegram<input id="invite" readonly value="'+esc(link)+'"></label><button data-act="copy-invite">Копіювати посилання</button><p id="invite-status" role="status"></p>':''));
    return;
  }
  if(b.dataset.act==='copy-invite'){
    const input=$('#invite'), status=$('#invite-status');
    try{await navigator.clipboard.writeText(input.value);status.textContent='Посилання скопійовано.'}
    catch{input.focus();input.select();status.textContent='Скопіюйте виділене посилання.'}
    return;
  }
  if(b.dataset.act){const a=b.dataset.act;send(a,a==='bid'?{amount:room.auction.amount+10}:a==='upgrade'?{tile:sheet.dataset.tile}:{})}
});
document.addEventListener('submit',async e=>{
  const f=e.target;if(!['new','code','offer','chat-form'].includes(f.id))return;
  e.preventDefault();const v=Object.fromEntries(new FormData(f));
  if(f.id==='new')await send('create',{mode:v.mode,private:v.access==='private'},true);
  if(f.id==='code')await send('join',{code:v.code},true);
  if(f.id==='offer')await send('offer',{tile:sheet.dataset.tile,to:v.to,amount:Number(v.amount)});
  if(f.id==='chat-form' && await send('chat',{text:f.querySelector('input').value}))f.reset();
});
function useFlatBoard(){
  if(fallback||disposed)return;
  fallback=true;
  scene?.dispose();scene=null;
  $('#camera').hidden=true;
  labelSize.disconnect();labels.remove();$('#stage canvas')?.remove();
  $('#stage').prepend(Object.assign(document.createElement('div'),{id:'flat',className:'fallback'}));
  render();
}
let loadingBoard=false;
function loadBoard(){
if(loadingBoard)return;loadingBoard=true;
import('./board.js').then(({city})=>{
  if(disposed)return;
  scene=city($('#stage'),detail,placeLabels,feedback.cue);
  $('#stage canvas').addEventListener('webglcontextlost',useFlatBoard,{once:true});
  scene.update(room);
}).catch(useFlatBoard);
}
const fullscreen=$('#fullscreen');
fullscreen.onclick=async()=>{
  try{
    if(tg?.isFullscreen)tg.exitFullscreen();
    else if(tg?.requestFullscreen && tg.isVersionAtLeast?.('8.0'))tg.requestFullscreen();
    else if(document.fullscreenElement)await document.exitFullscreen();
    else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
    else error('Повноекранний режим недоступний.');
  }catch{error('Повноекранний режим недоступний.')}
};
tg?.onEvent?.('fullscreenFailed',()=>error('Повноекранний режим недоступний.'));
let pollTimer, clockTimer, pollGeneration=0,disposed=false;
async function poll(){
  const generation=++pollGeneration;
  clearTimeout(pollTimer);
  if(document.hidden)return;
  await sync();
  if(!disposed&&!document.hidden&&generation===pollGeneration)pollTimer=setTimeout(poll,room?1500:4000);
}
function resume(){
  clearInterval(clockTimer);
  void poll();
  if(document.hidden)return;
  updateClock();
  clockTimer=setInterval(updateClock,1000);
}
document.addEventListener('visibilitychange',resume);
window.addEventListener('online',poll);
window.addEventListener('pagehide',e=>{
  if(e.persisted)return;
  disposed=true;epoch++;pollGeneration++;clearTimeout(pollTimer);clearInterval(clockTimer);
  document.removeEventListener('visibilitychange',resume);window.removeEventListener('online',poll);
  labelSize.disconnect();scene?.dispose();disposeUI();feedback.dispose();
});
resume();
