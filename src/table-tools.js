import OBR from '@owlbear-rodeo/sdk';
import {iconImage} from './icons.mjs';
import {weapons,spells,paintAttack} from './attacks.mjs';

const itemKey='com.partycompass/combatant';
const effectChannel='com.partycompass/attack';
const effectId='com.partycompass/effect';
const kinds=new Set([...Object.keys(weapons),...Object.keys(spells)]);
const tokenLayers=new Set(['CHARACTER','MOUNT']);
const node=(tag,text)=>Object.assign(document.createElement(tag),text===undefined?{}:{textContent:text});
const button=(text,click)=>Object.assign(node('button',text),{type:'button',onclick:click});
const checked=(form,name)=>form.elements[name].checked;

export function drawAttackControls(root,onChange){
  const form=node('form');
  form.className='attack-choice-groups';
  form.onsubmit=event=>event.preventDefault();
  for(const [name,options] of [['Weapon',weapons],['Spell',spells]]){
    const group=node('fieldset');
    group.append(node('legend',name));
    for(const [key,[label]] of Object.entries(options)){
      const input=Object.assign(node('input'),{type:'radio',name,value:key,checked:attackKind(name)===key});
      input.onchange=()=>{
        localStorage.setItem(effectChannel+'/'+name,key);
        onChange?.();
      };
      const choice=node('label');
      choice.append(input,iconImage(key),node('span',label));
      group.append(choice);
    }
    form.append(group);
  }
  root.append(node('h2','Attack effects'),form);
}
export function watchAttackControls(update){
  window.addEventListener('storage',event=>{
    if(event.key===effectChannel+'/Weapon'||event.key===effectChannel+'/Spell')update();
  });
  window.addEventListener('dds-attack-settings',update);
}

export function attackKind(type){
  const options=type==='Weapon'?weapons:spells;
  const saved=localStorage.getItem(effectChannel+'/'+type);
  return Object.hasOwn(options,saved)?saved:type==='Weapon'?'sword':'lightning';
}

export async function playAttack(type,demo){
  const kind=attackKind(type);
  if(demo){
    const container=node('div');container.className='demo-effect';document.body.append(container);
    return drawAttack(container,kind,{x:innerWidth/2,y:innerHeight/2},()=>container.remove());
  }
  if(!await OBR.scene.isReady())throw Error('Open a scene first.');
  const ids=await OBR.player.getSelection();
  const [target]=await OBR.scene.items.getItems(item=>ids?.includes(item.id)&&tokenLayers.has(item.layer));
  if(!target)throw Error('Select a character or mount token first.');
  if(await OBR.player.getRole()!=='GM'&&target.createdUserId!==await OBR.player.getId())throw Error('Select a token you own.');
  await OBR.broadcast.sendMessage(effectChannel,{kind,itemId:target.id},{destination:'ALL'});
}

export function watchAttacks(url,report,gm){
  OBR.broadcast.onMessage(effectChannel,({data})=>void (async()=>{
    if(!kinds.has(data?.kind)||typeof data.itemId!=='string'||!await OBR.scene.isReady())return;
    const [item]=await OBR.scene.items.getItems([data.itemId]);
    if(!item||!tokenLayers.has(item.layer)||!gm&&!item.visible)return;
    const position=await OBR.viewport.transformPoint(item.position);
    await OBR.modal.open({id:effectId,url:url('effect',{kind:data.kind,x:position.x,y:position.y}),
      fullScreen:true,hideBackdrop:true,hidePaper:true,disablePointerEvents:true});
  })().catch(report));
}
export function drawAttack(root,kind,point,done=()=>OBR.modal.close(effectId)){
  if(!kinds.has(kind)||![point.x,point.y].every(Number.isFinite))return void done();
  const canvas=node('canvas');canvas.className='effect-canvas';
  const ratio=devicePixelRatio||1;
  canvas.width=innerWidth*ratio;canvas.height=innerHeight*ratio;
  root.append(canvas);
  const ctx=canvas.getContext('2d');ctx.scale(ratio,ratio);
  const start=performance.now(), duration=matchMedia('(prefers-reduced-motion: reduce)').matches?160:900;
  function frame(now){
    const t=(now-start)/duration;
    if(t>=1){void done();return;}
    ctx.clearRect(0,0,innerWidth,innerHeight);ctx.save();ctx.translate(point.x,point.y);
    paintAttack(ctx,kind,Math.max(0,t));ctx.restore();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

const conditions=['Inspired','Disadvantaged','Hostile','Fatigued'];
export async function drawCombatants(root,report,preview){
  if(!preview&&await OBR.player.getRole()!=='GM')return;
  const heading=node('h2','Scene combatants'),list=node('ul');
  const form=node('form');
  form.innerHTML=`<label>Current HP<input name="hp" type="number" min="0" max="999999" required></label>
    <label>Maximum HP<input name="max" type="number" min="1" max="999999" required></label>
    <label>AC<input name="ac" type="number" min="0" max="999"></label>
    <label>Condition<select name="condition"><option value="">None</option>${conditions.map(condition=>'<option>'+condition+'</option>').join('')}</select></label>
    <label><input name="combat" type="checkbox"> In combat</label>
    <button type="submit">Save selected token</button>`;
  form.hidden=true;
  const message=node('p','Select a token on the scene to edit its combat stats.');
  const edit=button('Load selected token',()=>void (async()=>{
    if(!preview&&!await OBR.scene.isReady())throw Error('Open a scene first.');
    const selected=preview?[preview.selectedId]:await OBR.player.getSelection();
    const matches=i=>selected?.includes(i.id)&&tokenLayers.has(i.layer);
    const [item]=preview?preview.items.filter(matches):await OBR.scene.items.getItems(matches);
    if(!item)throw Error('Select a character or mount token first.');
    form.dataset.token=item.id;
    const stats=item.metadata[itemKey]??{};
    for(const field of ['hp','max','ac','condition'])form.elements[field].value=stats[field]??'';
    form.elements.combat.checked=stats.combat===true;
    message.textContent=item.name;
    form.hidden=false;
  })().catch(report));
  form.onsubmit=event=>{
    event.preventDefault();
    const hp=Number(form.elements.hp.value), max=Number(form.elements.max.value);
    if(hp>max){report(Error('Current HP cannot exceed maximum HP.'));return;}
    const stats={hp,max,ac:form.elements.ac.value,condition:form.elements.condition.value,combat:checked(form,'combat')};
    if(preview){
      const item=preview.items.find(item=>item.id===form.dataset.token);
      Object.assign(item.metadata[itemKey],stats);
      display(preview.items);
      preview.renderTokens();
      return;
    }
    void OBR.scene.items.updateItems([form.dataset.token],items=>{
      for(const item of items)item.metadata[itemKey]={...item.metadata[itemKey],...stats};
    }).catch(report);
  };
  function display(items){
    list.replaceChildren();
    for(const item of items.filter(item=>tokenLayers.has(item.layer)&&item.metadata[itemKey]?.combat)){
      const stats=item.metadata[itemKey];
      const row=node('li',item.name+' · '+stats.hp+'/'+stats.max+' HP'+(stats.ac!==''?' · AC '+stats.ac:'')+(stats.condition?' · '+stats.condition:''));
      list.append(row);
    }
    if(!list.children.length)list.append(node('li','No tokens in combat.'));
  }
  root.append(heading,edit,message,form,list);
  if(preview){display(preview.items);return;}
  OBR.scene.items.onChange(display);
  OBR.scene.onReadyChange(ready=>{if(ready)void OBR.scene.items.getItems().then(display).catch(report);else display([]);});
  if(await OBR.scene.isReady())display(await OBR.scene.items.getItems());
}

export function createCombatPreview(board,join,leave){
  const examples=[
    {id:'guard',name:'Ironwood Guard',layer:'CHARACTER',x:72,y:25,hp:18,max:24,ac:'16',condition:'Hostile'},
    {id:'scout',name:'Ember Scout',layer:'CHARACTER',x:65,y:60,hp:11,max:18,ac:'14',condition:'Inspired'},
    {id:'mule',name:'Pack Mule',layer:'MOUNT',x:79,y:76,hp:9,max:11,ac:'10',condition:''}
  ];
  const preview={
    items:examples.map(({id,name,layer,x,y,...stats})=>({id,name,layer,x,y,metadata:{[itemKey]:{...stats,combat:true}}})),
    selectedId:null
  };
  const menu=node('div');
  menu.className='preview-token-menu';
  menu.hidden=true;
  document.body.append(menu);
  document.addEventListener('pointerdown',event=>{
    if(!menu.contains(event.target))menu.hidden=true;
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!menu.hidden){menu.hidden=true;preview.menuTrigger?.focus();}
  });
  const colors=['#684a29','#61416b','#255662'];
  const tokens=preview.items.map((item,index)=>{
    const token=button('',()=>{
      preview.selectedId=item.id;
      preview.renderTokens();
    });
    token.className='preview-token';
    token.style.left=item.x+'%';
    token.style.top=item.y+'%';
    token.setAttribute('aria-label',item.name);
    const canvas=node('canvas');
    canvas.width=canvas.height=64;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle=colors[index];
    ctx.fillRect(0,0,64,64);
    ctx.fillStyle='#ffe0b6';
    ctx.font='bold 24px Georgia';
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    ctx.fillText(item.name.split(' ').map(word=>word[0]).join(''),32,33);
    const portrait=canvas.toDataURL('image/png');
    const badge=Object.assign(node('img'),{src:portrait,alt:''});
    token.oncontextmenu=event=>{
      event.preventDefault();
      preview.menuTrigger=token;
      const action=button('JOIN PARTY',()=>{
        menu.hidden=true;
        token.focus();
        void join(item.name,portrait,item.id);
      });
      const exit=button('Leave Party',()=>{
        menu.hidden=true;
        token.focus();
        void leave(item.id);
      });
      menu.replaceChildren(action,exit);
      menu.hidden=false;
      const bounds=token.getBoundingClientRect();
      menu.style.left=Math.max(0,Math.min(event.clientX||bounds.left,innerWidth-menu.offsetWidth))+'px';
      menu.style.top=Math.max(0,Math.min(event.clientY||bounds.bottom,innerHeight-menu.offsetHeight))+'px';
      action.focus();
    };
    const name=node('span',item.name);
    const hp=node('progress');
    hp.setAttribute('aria-label',item.name+' health');
    token.append(badge,name,hp);
    board.append(token);
    return {item,token,hp};
  });
  preview.renderTokens=()=>{
    for(const {item,token,hp} of tokens){
      const stats=item.metadata[itemKey];
      token.setAttribute('aria-pressed',String(item.id===preview.selectedId));
      hp.hidden=!stats.combat;
      hp.max=stats.max;
      hp.value=stats.hp;
    }
  };
  preview.renderTokens();
  return preview;
}
