import {iconImage} from './icons.mjs';
import OBR, {buildImage,isImage} from '@owlbear-rodeo/sdk';
import { DEFAULTS, PROFILE, SETTINGS, makePortrait, optionalNumber, safePortrait, settingsOf } from './character.js';
import { getCharacter, putCharacter } from './storage.js';
import { sendMessage, sendSignal, watchSignals, watchNoteRequests, requestPlayerNotes, watchSheetRequests, requestPlayerSheet } from './signals.js';
import { initiativeOrder, makeRoll, resetInitiative, rollInitiative } from './initiative.js';
import './style.css';
import {showIntro} from './intro.js';
import {adjustedHealth,healthAppearance} from './health.mjs';
import {drawAttackControls,playAttack,watchAttacks,drawAttack,drawCombatants,createCombatPreview,attackKind,watchAttackControls} from './table-tools.js';

const pdfTools = () => import('./pdf.js');

const app = document.querySelector('#app');
const view = new URLSearchParams(location.search).get('view');
const demo = !OBR.isAvailable;
const url = (page, params = {}) => new URL('./index.html?' + new URLSearchParams({ view: page, ...params }), location.href).href;
const icon = new URL('./helm.svg', location.href).href;
const joinPartyId='com.partycompass/join-party';
const membershipKey='com.partycompass/party-membership';
const tokenStatusId='com.partycompass/token-status';
const tokenStatusKey=id=>tokenStatusId+'/'+id;
const introId='com.partycompass/arrival';
const checkInId = 'com.partycompass/check-in';
const sheetId = 'com.partycompass/sheet';
const composeId = 'com.partycompass/compose';
const hudId = 'com.partycompass/hud';
const vitalsId = hudId + '/vitals';
const toolbarId = sheetId + '/button';
const CARD_WIDTH = 180;
const CARD_HEIGHT = 128;
const DM_CARD_HEADER = 24;
const DM_ATTACK_ROW_HEIGHT = 42;
const DM_CARD_RIGHT = 52;
const VITALS_HEIGHT = 272;
const VITALS_BOTTOM = 48;
const VITALS_RIGHT = 14;
document.body.classList.add(['hud', 'vitals', 'notes-button', 'sheet-button', 'signal', 'effect', 'intro'].includes(view) ? 'hud' : view === 'background' ? 'background' : demo ? 'preview' : 'interface');

const demoCharacters = [
  { name: 'Rowan', ac: 16, hp: 22, max: 29, tempHp: '5', actions: 2, bonus: 1 },
  { name: 'Juniper', ac: 14, hp: 11, max: 18 },
  { name: 'Ash', ac: 18, hp: 31, max: 34 }
];
let demoSettings = { ...DEFAULTS };
let demoCharacter;
let demoLeftParty=false;
let demoPartyToken;
let demoInitiative = [];
let playerId;
let gm = false;

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function setButtonIcon(button, kind, label) {
  button.replaceChildren(iconImage(kind));
  button.title = label;
  button.setAttribute('aria-label',label);
}

function status(node, message, error = false) {
  node.textContent = message;
  node.classList.toggle('error', error);
}

function key() {
  const identity = demo ? ['preview'] : [OBR.room.id, playerId];
  if (!demo && identity.some(value => !value)) throw new Error('Owlbear could not identify this room or player. Reopen the room and try again.');
  return PROFILE + JSON.stringify(identity);
}

const displayDefaults={cards:true,healthBar:true,weapon:true,magic:true,mapButtons:true};
const displayKey=()=>key()+(gm?'/dm-display':'/player-display');
function displayPrefs(){
  const result={...displayDefaults};
  try{
    const saved=JSON.parse(localStorage.getItem(displayKey()));
    for(const name of Object.keys(result))if(typeof saved?.[name]==='boolean')result[name]=saved[name];
  }catch{/* Use defaults if browser preferences are unavailable. */}
  return result;
}
function hudSettings(config){
  const prefs=displayPrefs();
  const bar=config.bar&&prefs.healthBar;
  return {...config,bar,cards:prefs.cards,enabled:config.enabled&&(gm?(prefs.cards||bar):prefs.cards)};
}
function watchDisplay(callback){
  window.addEventListener('storage',event=>{if(event.key===displayKey())callback();});
  window.addEventListener('dds-display',callback);
}
async function activate(character, persist = true) {
  if (persist) await putCharacter(key(), character);
  if (demo) {
    demoCharacter = character.summary;
    drawPreview();
  } else {
    await OBR.player.setMetadata({ [PROFILE]: character.summary });
  }
}

async function drawCheckIn(root, close) {
  const stored = await getCharacter(key());
  root.innerHTML = `
    <div class="panel">
      <header><img src="${icon}" alt=""><h1>Character check-in</h1></header>
      <p id="intro"></p>
      <div class="actions">
        <button type="button" class="primary" id="new">New</button>
        <button type="button" id="continue">Continue</button>
        <button type="button" id="close">Close</button>
      </div>
      <section id="resume" hidden>
        <h2>Does your sheet need an update?</h2>
        <div class="actions">
          <button type="button" class="primary" id="use">Use saved sheet</button>
          <button type="button" id="update">Upload updated PDF</button>
        </div>
      </section>
      <form id="upload" hidden>
        <label>Character sheet PDF<input required name="sheet" type="file" accept=".pdf,application/pdf"></label>
        <label id="portrait-field">Character portrait<input name="portrait" type="file" accept="image/png,image/jpeg,image/webp"></label>
        <label>Character name<input name="name" maxlength="64" required></label>
        <div class="stats">
          <label>Armor class<input name="ac" type="number" min="0" max="999999"></label>
          <label>Current HP<input name="hp" type="number" min="0" max="999999"></label>
          <label>Maximum HP<input name="max" type="number" min="1" max="999999"></label>
          <label>DEX modifier<input name="dex" type="number" min="-20" max="20"></label>
          <label>Initiative modifier<input name="initiative" type="number" min="-20" max="20"></label>
          <label>Actions<input name="actions" type="number" min="0" max="99"></label>
          <label>Bonus actions<input name="bonus" type="number" min="0" max="99"></label>
        </div>
        <div class="actions"><button class="primary" type="submit">Save and join</button></div>
      </form>
      <p class="status" role="status" aria-live="polite"></p>
    </div>`;
  const find = selector => root.querySelector(selector);
  const note = find('.status');
  const intro = find('#intro');
  const resume = find('#resume');
  const form = find('form');
  const fields = form.elements;
  let mode;
  let parsed;
  intro.textContent = stored ? 'Saved character: ' + stored.summary.name : 'Choose New to import your character sheet. You can also add a portrait.';

  function showUpload(nextMode) {
    mode = nextMode;
    parsed = null;
    resume.hidden = true;
    form.reset();
    find('#portrait-field').firstChild.textContent = mode === 'new' ? 'Character portrait (optional)' : 'Replace portrait (optional)';
    form.hidden = false;
    status(note, '');
    fields.sheet.focus();
  }

  find('#new').onclick = () => showUpload('new');
  find('#update').onclick = () => showUpload('update');
  find('#close').onclick = close;
  if (!stored) showUpload('new');
  find('#continue').onclick = () => {
    form.hidden = true;
    resume.hidden = !stored;
    status(note, stored ? '' : 'There is no saved character for this room in this browser. Choose New.');
    if (stored) find('#use').focus();
  };

  async function complete(work) {
    const buttons = [...root.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    status(note, '');
    try {
      await work();
      await close();
    } catch (error) {
      status(note, error.message || 'Could not save the character.', true);
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  }

  find('#use').onclick = () => complete(() => activate(stored, false));
  fields.sheet.onchange = async () => {
    const file = fields.sheet.files[0];
    parsed = null;
    for (const name of ['name', 'ac', 'hp', 'max', 'dex','initiative','actions','bonus']) fields[name].value = '';
    if (!file) return;
    try {
      const result = await (await pdfTools()).readSheet(file);
      if (fields.sheet.files[0] !== file) return;
      parsed = { file, tempHp:result.tempHp };
      for (const name of ['name', 'ac', 'hp', 'max', 'dex','initiative','actions','bonus']) {
        fields[name].value = (result[name] === '' ? null : result[name]) ??
          (mode === 'update' ? stored.summary[name] : undefined) ?? '';
      }
      if (result.currentMissing && mode === 'update' && stored.summary.hp != null) {
        fields.hp.value = Math.min(stored.summary.hp, result.max ?? stored.summary.hp);
      }
      status(note, result.currentMissing && result.max !== null
        ? 'Current HP was blank on the PDF. Review the starting HP and other imported fields.'
        : 'Review the imported fields before saving.');
    } catch (error) {
      if (fields.sheet.files[0] === file) status(note, error.message, true);
    }
  };

  form.onsubmit = event => {
    event.preventDefault();
    return complete(async () => {
      const sheet = fields.sheet.files[0];
      if (parsed?.file !== sheet) throw new Error('Wait for the PDF to finish importing and review the fields.');
      const name = fields.name.value.trim();
      if (!name) throw new Error('Enter a character name.');
      const file = fields.portrait.files[0];
      const portrait = file ? await makePortrait(file) : mode === 'update' ? (stored.summary.portrait ?? '') : '';
      const summary = {
        name, portrait, tokenPortrait: file ? '' : stored?.summary.tokenPortrait ?? '', ac: optionalNumber(fields.ac.value),
        hp: optionalNumber(fields.hp.value), max: optionalNumber(fields.max.value),
        dex: (await pdfTools()).sheetNumber(fields.dex.value,-20,20),
        initiative: (await pdfTools()).sheetNumber(fields.initiative.value,-20,20),
        actions: optionalNumber(fields.actions.value) ?? 1,
        bonus: optionalNumber(fields.bonus.value) ?? 1,
        actionsMax: optionalNumber(fields.actions.value) ?? 1,
        bonusMax: optionalNumber(fields.bonus.value) ?? 1,
        tempHp: parsed.tempHp ?? (mode==='update'?stored.summary.tempHp:0) ?? 0
      };
      if(summary.hp!==null&&summary.max!==null&&summary.hp>summary.max)throw Error('Current HP cannot exceed maximum HP.');
      await activate({ pdf: sheet, summary });
    });
  };
}

function makeHealthSummary(character) {
  const card = element('article',undefined,'card health-only');
  const hp = optionalNumber(character.hp), max = optionalNumber(character.max);
  const details = element('div');
  details.append(element('strong',character.name));
  if(hp!==null)details.append(element('small','HP '+hp+(max?'/'+max:'')));
  if(optionalNumber(character.tempHp)>0)details.append(element('small','+'+character.tempHp+' temp'));
  if(hp!==null&&max>0){
    const bar = element('progress');
    bar.style.accentColor = healthAppearance(hp,max).color;
    bar.max = max;
    bar.value = Math.min(hp,max);
    bar.setAttribute('aria-label',character.name+' hit points');
    details.append(bar);
  }
  card.append(details);
  return card;
}

function makeControls() {
  const controls = element('div', undefined, 'hud-controls');
  const wave = element('button', '👋');
  const message = element('button', '💬');
  wave.setAttribute('aria-label', 'Wave to everyone');
  message.setAttribute('aria-label', 'Send a message');
  setButtonIcon(wave,'wave','Wave to everyone');
  setButtonIcon(message,'pigeon','Send a message');
  wave.onclick = () => {
    wave.disabled = true;
    const work = demo ? Promise.resolve(showSignal({ kind: 'wave', heading: 'You waved' })) : sendSignal('wave');
    void work.catch(reportError).finally(() => setTimeout(() => { wave.disabled = false; }, 1200));
  };
  message.onclick = () => void openComposer().catch(reportError);
  controls.append(wave, message);
  return controls;
}

let vitalUpdates = Promise.resolve();
function changeVitals(change) {
  vitalUpdates = vitalUpdates.catch(()=>{}).then(async()=>{
    const record = await getCharacter(key());
    const previous = demo ? demoCharacter ?? demoCharacters[0] : record?.summary;
    if(!previous)throw Error('Upload a character sheet first.');
    return activate({...record,summary:change(previous)},!demo||Boolean(record?.pdf));
  });
  return vitalUpdates;
}

const healthAdjustId = vitalsId+'/adjust';
async function openHealthAdjust(){
  if(!demo)return openPopup(healthAdjustId,'adjust-health',320,230);
  const dialog=document.querySelector('dialog');
  drawHealthAdjust(dialog,()=>dialog.close());
  dialog.showModal();
}

function openPopup(id,page,width,height,params={}){
  return OBR.modal.open({id,url:url(page,{...params,width,height}),fullScreen:true,hidePaper:true,hideBackdrop:true});
}

function renderPopup(id,draw){
  const query=new URLSearchParams(location.search);
  document.body.classList.add('popup-shell');
  app.classList.add('popup-surface');
  app.style.setProperty('--popup-width',(Number(query.get('width'))||400)+'px');
  app.style.setProperty('--popup-height',(Number(query.get('height'))||440)+'px');
  const close=()=>OBR.modal.close(id);
  let beganOutside=false;
  document.body.addEventListener('pointerdown',event=>{beganOutside=!app.contains(event.target);});
  document.body.addEventListener('click',event=>{
    if(beganOutside&&!app.contains(event.target))void close().catch(reportError);
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')void close().catch(reportError);
  });
  return draw(app,close);
}

function dismissDialogOnBackdrop(dialog){
  const outside=event=>{
    const rect=dialog.getBoundingClientRect();
    return event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom);
  };
  let beganOutside=false;
  dialog.addEventListener('pointerdown',event=>{beganOutside=outside(event);});
  dialog.addEventListener('click',event=>{
    if(beganOutside&&outside(event))dialog.close();
  });
}

function drawHealthAdjust(root,close){
  const form=element('form',undefined,'panel');
  form.innerHTML='<h2>Adjust HP</h2><label>Amount<input name="amount" inputmode="numeric" pattern="[0-9]+" value="1" required></label><div class="actions"><button type="submit" value="damage">− Damage</button><button type="submit" value="heal">+ Heal</button><button type="button">Close</button></div><p role="status"></p>';
  form.querySelector('[type=button]').onclick=close;
  form.onsubmit=async event=>{
    event.preventDefault();
    const amount=form.elements.amount.value;
    const damage=event.submitter?.value==='damage';
    const buttons=[...form.querySelectorAll('button')];
    buttons.forEach(button=>{button.disabled=true;});
    try{
      await changeVitals(previous=>({...previous,...adjustedHealth(previous,amount,damage)}));
      await close();
    }catch(error){
      form.querySelector('[role=status]').textContent=error.message;
    }finally{
      buttons.forEach(button=>{button.disabled=false;});
    }
  };
  root.replaceChildren(form);
}

const attackSettingsId = toolbarId+'/attack-settings';
function drawAttackSettings(root,close){
  const panel=element('div',undefined,'panel attack-settings-panel');
  drawAttackControls(panel,()=>window.dispatchEvent(new Event('dds-attack-settings')));
  const done=element('button','Done');
  done.onclick=()=>void Promise.resolve(close()).catch(reportError);
  panel.append(done);
  root.replaceChildren(panel);
}

async function openAttackSettings(){
  if(!demo)return openPopup(attackSettingsId,'attack-settings',400,380);
  const dialog=document.querySelector('dialog');
  drawAttackSettings(dialog,()=>dialog.close());
  dialog.showModal();
}

function attackSettingsButton(){
  const button=element('button',undefined,'attack-settings-button');
  setButtonIcon(button,'gear','Attack and Magic settings');
  button.onclick=()=>void openAttackSettings().catch(reportError);
  return button;
}

function drawVitals(root, character, settings, details) {
  root.replaceChildren();
  if (!character) return;
  root.append(makeVitals(character,settings,false,details));
}

let sparklePatternCount = 0;
function makeVitals(character, settings, compact = false, details) {
  const prefs = displayPrefs();
  const hud = element('article', undefined, compact?'player-vitals mini-vitals':'player-vitals');
  hud.setAttribute('aria-label', character.name + ' character and actions');
  const art = element('div',undefined,'vitals-art');
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 360 176');
  svg.setAttribute('aria-hidden','true');
  function path(d,color,width,length=100){
    const stroke=document.createElementNS(svg.namespaceURI,'path');
    for(const [key,value] of Object.entries({d,stroke:color,fill:'none','stroke-width':width,'stroke-linecap':'round',pathLength:100,'stroke-dasharray':length+' 100'})){
      stroke.setAttribute(key,value);
    }
    svg.append(stroke);
    return stroke;
  }
  const healthWidth = 13;
  const actions = [
    {field:'actions',label:'Actions',radius:71,width:healthWidth/2,color:'#59baff',empty:'#283b4a'},
    {field:'bonus',label:'Bonus',radius:80,width:healthWidth/4,color:'#ffca55',empty:'#493e2b'}
  ];
  for(const counter of actions){
    const {field,radius,width,color,empty}=counter;
    const current=character[field]??1;
    const max=Math.max(current,character[field+'Max']??1);
    if(!max)continue;
    const span=270-44/Math.sqrt(max);
    const angle=(span-180)*Math.PI/180;
    const route='M '+(274-radius)+' 86 A '+radius+' '+radius+' 0 1 1 '+(274+radius*Math.cos(angle))+' '+(86+radius*Math.sin(angle));
    path(route,'#0b1216',width+3);
    path(route,empty,width);
    if(current)path(route,color,width,100*current/max);
  }
  const hp = optionalNumber(character.hp), max = optionalNumber(character.max);
  const showHealth=settings.enabled&&settings.bar&&(compact||prefs.healthBar)&&hp!==null&&max>0;
  const temporary=Math.max(0,Number(character.tempHp)||0);
  if(showHealth){
    const route='M 11 147 H 274 A 61 61 0 1 0 213 86';
    const health=healthAppearance(hp,max);
    path(route,'#0b1216',healthWidth+6);
    path(route,'#293c37',healthWidth);
    if(health.ratio)path(route,health.color,healthWidth,health.ratio*100);
    if(temporary){
      const length=Math.min(100,temporary/max*100);
      path(route,'#df641e',7,length);
      const pattern=document.createElementNS(svg.namespaceURI,'pattern');
      pattern.id='temp-hp-sparkles-'+(++sparklePatternCount);
      pattern.setAttribute('patternUnits','userSpaceOnUse');
      pattern.setAttribute('width','18');
      pattern.setAttribute('height','9');
      const glints=document.createElementNS(svg.namespaceURI,'path');
      glints.setAttribute('d','M4 2l.6 1.4L6 4l-1.4.6L4 6l-.6-1.4L2 4l1.4-.6z M13 6l1 1-1 1-1-1z');
      glints.setAttribute('fill','#fff0ac');
      glints.classList.add('vitals-temp');
      pattern.append(glints);
      svg.prepend(pattern);
      path(route,'url(#'+pattern.id+')',7,length);
    }
  }
  const portrait = tokenPortrait(character.tokenPortrait) || safePortrait(character.portrait);
  const face = portrait ? element('img', undefined, 'portrait') : element('span', character.name[0].toUpperCase(), 'portrait');
  if(portrait){
    face.referrerPolicy='no-referrer';
    face.src=portrait;
    face.alt='';
    face.onerror=()=>face.replaceWith(element('span',character.name[0].toUpperCase(),'portrait'));
  }
  const attacks=element('div',undefined,'vitals-attacks');
  const name = document.createElementNS(svg.namespaceURI,'text');
  const font = 'italic 700 100px Georgia, serif';
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  const bounds = measure.measureText(character.name);
  const inkWidth = bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight;
  // The name ends before the rings, and the tallest glyph starts at their peak.
  const nameLeft=11;
  const nameBaseline=93;
  const labelGap=5;
  const size=Math.min(16000/Math.max(1,inkWidth),(details?.title?6300:8700)/Math.max(1,bounds.actualBoundingBoxAscent),
    1600/Math.max(1,bounds.actualBoundingBoxDescent),105);
  const nameTop=nameBaseline-bounds.actualBoundingBoxAscent*size/100;
  const nameBottom=nameBaseline+bounds.actualBoundingBoxDescent*size/100;
  name.setAttribute('x',String(nameLeft+bounds.actualBoundingBoxLeft*size/100));
  name.setAttribute('y',String(nameBaseline));
  name.setAttribute('font-size',String(size));
  name.setAttribute('class','vitals-name');
  name.textContent=character.name;
  svg.append(name);

  const labels=[];
  if(details?.title){
    const title=document.createElementNS(svg.namespaceURI,'text');
    title.textContent=quotedPlayerTitle(details);
    measure.font='700 21px Georgia, serif';
    const bounds=measure.measureText(title.textContent);
    const center=nameLeft+inkWidth*size/200;
    const maxWidth=2*Math.min(center-2,184-center);
    const scale=Math.min(1,maxWidth/Math.max(1,bounds.actualBoundingBoxLeft+bounds.actualBoundingBoxRight));
    const inkCenter=(bounds.actualBoundingBoxRight-bounds.actualBoundingBoxLeft)/2;
    title.setAttribute('x',String(center-inkCenter*scale));
    title.setAttribute('y',String(nameTop-labelGap-bounds.actualBoundingBoxDescent*scale));
    title.setAttribute('fill',tokenStatusColor(details)??'#efcb69');
    title.setAttribute('font-size',String(21*scale));
    title.setAttribute('class','vitals-player-title');
    svg.append(title);
    labels.push(details.title);
  }
  labels.push(character.name+' character and actions');
  const ac=optionalNumber(character.ac);
  if(compact&&settings.armor&&ac!==null){
    const armor=document.createElementNS(svg.namespaceURI,'text');
    armor.textContent='AC '+ac;
    measure.font='700 22px system-ui';
    const bounds=measure.measureText(armor.textContent);
    armor.setAttribute('x',String(nameLeft+bounds.actualBoundingBoxLeft));
    armor.setAttribute('y',String(nameBottom+labelGap+bounds.actualBoundingBoxAscent));
    armor.setAttribute('class','mini-vitals-ac');
    svg.append(armor);
    labels.push(armor.textContent);
  }
  hud.setAttribute('aria-label',labels.join(' · '));
  if(!compact)for(const [label,kind,visible] of [['Attack','Weapon',prefs.weapon],['Magic','Spell',prefs.magic]]){
    if(!prefs.mapButtons||!visible)continue;
    const button=element('button');
    setButtonIcon(button,attackKind(kind),label);
    button.onclick=()=>void playAttack(kind,demo).catch(reportError);
    attacks.append(button);
  }
  if(attacks.childElementCount)attacks.append(attackSettingsButton());
  art.append(svg,face,attacks);
  const controls=element('div',undefined,'vitals-counters');
  const healthControls=element('div',undefined,'hp-controls');
  if(showHealth){
    const total=element('strong','HP');
    const value=compact?element('span',undefined,'mini-vitals-value'):total;
    if(settings.numbers){
      if(compact)total.append(value);
      value.append((compact?'':' ')+hp+'/'+max);
    }
    if(temporary&&settings.numbers){
      const extra=element('span',' +'+character.tempHp,'vitals-temp-amount');
      extra.setAttribute('aria-label',character.tempHp+' temporary hit points');
      value.append(extra);
    }
    healthControls.append(total);
    const adjust=element('button','Adjust HP');
    adjust.className='adjust-hp-button';
    adjust.onclick=()=>void openHealthAdjust().catch(reportError);
    if(!compact)healthControls.append(adjust);
  }
  controls.append(healthControls);
  for(const {field,label} of actions){
    const value=character[field]??1;
    const group=element('div',undefined,field+'-controls');
    const count=value+'/'+Math.max(value,character[field+'Max']??1);
    const total=element('strong',compact&&field==='actions'?'Action':label);
    if(compact)total.append(element('span',count,'mini-vitals-value'));
    else total.append(' '+count);
    group.append(total);
    if(!compact)for(const [symbol,delta] of [['−',-1],['+',1]]){
      const button=element('button',symbol);
      button.setAttribute('aria-label',(delta<0?'Spend ':'Add ')+label.toLowerCase());
      button.disabled=delta<0?value<=0:value>=99;
      button.onclick=()=>void changeVitals(previous=>{
        const old=previous[field]??1;
        const next=Math.min(99,Math.max(0,old+delta));
        return {...previous,[field]:next,[field+'Max']:Math.max(old,next,previous[field+'Max']??1)};
      }).catch(reportError);
      group.append(button);
    }
    controls.append(group);
  }
  hud.classList.toggle('has-temp-hp',showHealth&&temporary>0);
  hud.append(art,controls);
  applyTokenStatus(hud,details,compact);
  return hud;
}

const groupsId = toolbarId+'/groups';
const groupKey = id => 'com.partycompass/group/'+id;
const groupColors = new Map([
  ['none',['Full Group','']],
  ['red',['Red','#542b32']],
  ['orange',['Orange','#593820']],
  ['gold',['Gold','#4e411e']],
  ['green',['Green','#214937']],
  ['blue',['Blue','#233c5a']],
  ['purple',['Purple','#422e58']]
]);
const previewGroups = new Map();
const previewGroupId = character => character===(demoCharacter??demoCharacters[0])?'self':character.name;

async function drawGroups(root,close){
  const panel=element('div',undefined,'panel group-panel');
  const rows=element('div',undefined,'group-rows');
  const feedback=element('p');
  feedback.setAttribute('role','status');
  const done=element('button','Done');
  done.onclick=()=>void Promise.resolve(close()).catch(reportError);
  const quick=element('button','Quick group all');
  const actions=element('div',undefined,'group-actions');
  actions.append(quick,done);
  panel.append(element('h2','Party groups'),rows,feedback,actions);
  root.replaceChildren(panel);

  let activeRoster=[];
  let activeMembers=new Map();
  async function assign(ids,color){
    if(demo){
      for(const id of ids)previewGroups.set(id,color);
      drawPreview();
    }else{
      await OBR.room.setMetadata(Object.fromEntries(ids.map(id=>[groupKey(id),color==='none'?undefined:color])));
    }
  }
  quick.onclick=async()=>{
    quick.disabled=true;
    try{
      await assign(activeRoster.map(character=>activeMembers.get(character).id),'none');
      if(demo)renderPreview();
      status(feedback,'Everyone is in Full Group.');
    }catch(error){
      status(feedback,error.message||'Could not update the party groups.',true);
    }finally{quick.disabled=!activeRoster.length;}
  };

  function render(roster,members){
    activeRoster=roster;
    activeMembers=members;
    quick.disabled=!roster.length;
    rows.replaceChildren();
    for(const character of roster){
      const {id,color}=members.get(character);
      const label=element('label',undefined,'group-row');
      const picker=element('select');
      picker.setAttribute('aria-label',character.name+' group color');
      for(const [key,[name]] of groupColors)picker.add(new Option(name,key));
      picker.value=groupColors.has(color)?color:'none';
      picker.onchange=async()=>{
        const next=picker.value;
        picker.disabled=true;
        try {
          await assign([id],next);
          if(demo)renderPreview();
          status(feedback,character.name+' group updated.');
        }catch(error){
          picker.value=groupColors.has(color)?color:'none';
          status(feedback,error.message||'Could not update this group.',true);
        }finally{picker.disabled=false;}
      };
      label.append(element('span',character.name),picker);
      rows.append(label);
    }
    if(!roster.length)rows.append(element('p','No characters checked in.'));
  }
  function renderPreview(){
    const roster=previewRoster();
    render(roster,new Map(roster.map(character=>{
      const id=previewGroupId(character);
      return [character,{id,color:previewGroups.get(id)}];
    })));
  }
  if(demo)return renderPreview();
  await watchRoom((roster,_settings,_hud,_order,_own,members)=>render(roster,members));
}

async function openGroups(){
  if(!demo)return openPopup(groupsId,'groups',360,380);
  const dialog=document.querySelector('dialog');
  await drawGroups(dialog,()=>dialog.close());
  dialog.showModal();
}

function tintCard(card,group){
  const color=groupColors.get(group)?.[1];
  if(color)card.style.backgroundColor=color;
  return card;
}

const previewStatusKey='dds-preview-token-status';
const previewTokenStatuses=new Map();
function syncPreviewStatuses(value){
  previewTokenStatuses.clear();
  try{
    for(const [id,details] of JSON.parse(value??'[]'))previewTokenStatuses.set(id,details);
  }catch{/* Ignore stale preview data. */}
}
const tokenConditions=[
  ['fatigue','Fatigue','#c29a70'],
  ['inspiration','Inspiration','#f0d46c'],
  ['disadvantage','Disadvantage','#b789d6'],
  ['hostile','Hostile','#f0786e'],
  ['custom','Custom ring',null]
];
const ringColor=value=>/^#[0-9a-f]{6}$/i.test(value??'')?value:'#70c8ab';

function tokenStatusColor(details){
  if(!details)return null;
  if(details.custom)return ringColor(details.color);
  return tokenConditions.filter(([field])=>details[field]===true).at(-1)?.[2]??null;
}

function quotedPlayerTitle(details){
  return '“'+details.title+'”';
}

function makePlayerTitle(details){
  const title=element('span',quotedPlayerTitle(details),'player-card-title');
  title.style.color=tokenStatusColor(details)??'#efcb69';
  return title;
}

function applyTokenStatus(card,details,showCaption=true){
  if(!details)return;
  const color=tokenStatusColor(details);
  if(color){
    card.style.setProperty('--status-ring',color);
    card.classList.add('has-status-ring');
  }
  const caption=tokenConditions.filter(([field])=>details[field]===true).map(([,label])=>label).join(' · ');
  if(caption&&showCaption)card.append(element('small',caption,'token-status-caption'));
}

function openTokenStatus(id){
  if(!demo)return openPopup(tokenStatusId,'token-status',400,510,{player:id});
  const dialog=document.querySelector('dialog');
  dialog.showModal();
  return drawTokenStatus(dialog,()=>dialog.close(),id);
}

async function drawTokenStatus(root,close,id){
  if(!gm)throw Error('Only the DM can edit token status.');
  let character,details,selectedPlayer;
  if(demo){
    character=previewRoster().find(member=>previewGroupId(member)===id);
    details=previewTokenStatuses.get(id);
  }else{
    const [players,room,mine]=await Promise.all([OBR.party.getPlayers(),OBR.room.getMetadata(),OBR.player.getMetadata()]);
    selectedPlayer=players.find(player=>player.id===id&&id!==playerId);
    character=(id===playerId?mine:selectedPlayer?.metadata)?.[PROFILE];
    details=room[tokenStatusKey(id)];
  }
  if(!character)throw Error('This character is no longer available.');
  const form=element('form',undefined,'panel token-status-form');
  form.append(element('h2',character.name+' · Token status'));
  for(const [field,label] of tokenConditions){
    const row=element('label');
    const input=Object.assign(element('input'),{type:'checkbox',name:field,checked:details?.[field]===true});
    row.append(input,' '+label);
    form.append(row);
  }
  const custom=element('label','Ring color');
  const color=Object.assign(element('input'),{type:'color',name:'color',value:ringColor(details?.color)});
  custom.append(color);
  custom.hidden=!form.elements.custom.checked;
  form.elements.custom.onchange=()=>{custom.hidden=!form.elements.custom.checked;};
  const title=element('label','Player title');
  title.append(Object.assign(element('input'),{name:'title',maxLength:64,value:details?.title??''}));
  const sheet=Object.assign(element('button','Character Sheet'),{type:'button'});
  sheet.onclick=async()=>{
    try{
      const local=(!demo&&id===playerId)?(await getCharacter(key()))?.pdf:null;
      await drawSelectedSheet(root,close,character,selectedPlayer,local,()=>root.replaceChildren(form),'Back to token status');
    }catch(error){reportError(error);}
  };
  const actions=element('div',undefined,'actions');
  const save=Object.assign(element('button','Save','primary'),{type:'submit'});
  const cancel=Object.assign(element('button','Close'),{type:'button'});
  cancel.onclick=()=>void Promise.resolve(close()).catch(reportError);
  actions.append(save,cancel);
  const feedback=element('p');
  feedback.setAttribute('role','status');
  form.append(custom,title,sheet,actions,feedback);
  form.onsubmit=async event=>{
    event.preventDefault();
    save.disabled=true;
    const update=Object.fromEntries(tokenConditions.map(([field])=>[field,form.elements[field].checked]));
    update.title=form.elements.title.value.trim();
    update.color=ringColor(color.value);
    try{
      if(demo){
        previewTokenStatuses.set(id,update);
        localStorage.setItem(previewStatusKey,JSON.stringify([...previewTokenStatuses]));
        drawPreview();
      }else await OBR.room.setMetadata({[tokenStatusKey(id)]:update});
      await close();
    }catch(error){status(feedback,error.message||'Could not save token status.',true);}
    finally{save.disabled=false;}
  };
  root.replaceChildren(form);
}

function dmAttackRowVisible(){
  const prefs=displayPrefs();
  return gm&&prefs.mapButtons&&(prefs.weapon||prefs.magic);
}

function makeDmAttackRow(){
  const row=element('div',undefined,'dm-attack-row');
  const prefs=displayPrefs();
  for(const [label,kind,visible] of [['Attack','Weapon',prefs.weapon],['Magic','Spell',prefs.magic]]){
    if(!visible)continue;
    const button=element('button');
    setButtonIcon(button,attackKind(kind),label);
    button.onclick=()=>void playAttack(kind,demo).catch(reportError);
    row.append(button);
  }
  row.append(attackSettingsButton());
  return row;
}

function drawHud(root, roster, settings, ownCharacter, members) {
  const config=hudSettings(settings);
  root.replaceChildren();
  const showAttackRow=dmAttackRowVisible();
  if ((!config.enabled || !roster.length)&&!showAttackRow) return;
  const rail = element('aside', undefined, 'rail right ' + (gm ? 'dm-rail' : 'player-rail'));
  rail.setAttribute('aria-label', 'Party portraits');
  const availableHeight=view==='hud'?innerHeight:innerHeight-(gm?VITALS_BOTTOM+50:330);
  const cardSpace=(config.enabled?roster.length:0)*(CARD_HEIGHT+(gm?DM_CARD_HEADER:0));
  rail.classList.toggle('scrollable',cardSpace+(showAttackRow?DM_ATTACK_ROW_HEIGHT:0)>availableHeight);
  if(showAttackRow)rail.append(makeDmAttackRow());
  if(!gm&&ownCharacter){
    const member=members?.get(ownCharacter);
    const nameCard=element('div',ownCharacter.name,'own-card-name');
    if(member?.status?.title)nameCard.prepend(makePlayerTitle(member.status));
    rail.append(tintCard(nameCard,member?.color));
  }
  for(const character of config.enabled?roster:[]){
    if(!gm&&character===ownCharacter)continue;
    const member=members?.get(character);
    const card=tintCard(config.cards?makeVitals(character,config,true,member?.status):makeHealthSummary(character),member?.color);
    if(!config.cards){
      if(member?.status?.title)card.firstElementChild.prepend(makePlayerTitle(member.status));
      applyTokenStatus(card,member?.status);
    }
    if(gm&&member){
      const gear=element('button',undefined,'card-settings');
      setButtonIcon(gear,'gear',character.name+' token settings');
      gear.onclick=()=>void openTokenStatus(member.id).catch(reportError);
      card.classList.add('dm-player-card');
      card.prepend(gear);
    }
    rail.append(card);
  }
  root.append(rail);
}

function previewRoster(){
  const own=demoCharacter??demoCharacters[0];
  const others=demoCharacters.slice(1);
  return demoLeftParty?others:[own,...others];
}

function drawPreview() {
  const rail = document.querySelector('#preview-hud');
  if (!rail) return;
  const roster=previewRoster();
  const ownCharacter=demoLeftParty?undefined:demoCharacter??demoCharacters[0];
  const members=new Map(roster.map(character=>{
    const id=previewGroupId(character);
    return [character,{id,color:previewGroups.get(id),status:previewTokenStatuses.get(id)}];
  }));
  drawHud(rail,roster,demoSettings,ownCharacter,members);
  if(!gm){
    drawVitals(document.querySelector('#preview-vitals'),ownCharacter,demoSettings,members.get(ownCharacter)?.status);
    requestAnimationFrame(()=>{
      const scroll=document.querySelector('.preview-notes-launcher');
      const adjust=document.querySelector('#preview-vitals .adjust-hp-button');
      if(!scroll)return;
      const rect=adjust?.getBoundingClientRect();
      scroll.style.bottom=rect?innerHeight-(rect.top+rect.height/2+scroll.offsetHeight/2)+'px':'49px';
    });
  }
  const list = document.querySelector('#roster');
  drawRoster(list,roster);
}

function drawRoster(list, roster) {
  list.replaceChildren();
  if (!roster.length) list.append(element('li', 'No characters checked in.'));
  for (const character of roster) list.append(element('li', character.name));
}

async function watchRoom(render) {
  let party = [];
  let mine = {};
  let room = {};
  let partyChanged = false;
  let playerChanged = false;
  let roomChanged = false;
  function update() {
    const players = new Map(party.map(player => [player.id, player]));
    players.set(playerId, { id: playerId, metadata: mine });
    const byId = new Map();
    for (const player of players.values()) {
      if(player.metadata?.[membershipKey]?.left===true)continue;
      const character = player.metadata?.[PROFILE];
      if (typeof character?.name === 'string' && character.name.trim()) byId.set(player.id, character);
    }
    const roster = [...byId.values()].sort((a,b) => a.name.localeCompare(b.name));
    const hud = gm ? roster : [byId.get(playerId)].filter(Boolean);
    const members=new Map([...byId].map(([id,character])=>[character,{id,color:room[groupKey(id)],status:room[tokenStatusKey(id)]}]));
    render(roster, settingsOf(room[SETTINGS]), hud, initiativeOrder([...players.values()], room), byId.get(playerId),members);
  }
  OBR.party.onChange(value => { partyChanged = true; party = value; update(); });
  OBR.player.onChange(value => { playerChanged = true; mine = value.metadata; update(); });
  OBR.room.onMetadataChange(value => { roomChanged = true; room = value; update(); });
  window.addEventListener('resize', update);
  const [initialParty, initialMine, initialRoom] = await Promise.all([
    OBR.party.getPlayers(), OBR.player.getMetadata(), OBR.room.getMetadata()
  ]);
  if (!partyChanged) party = initialParty;
  if (!playerChanged) mine = initialMine;
  if (!roomChanged) room = initialRoom;
  update();
}

async function openCheckIn() {
  if (demo) {
    const dialog = document.querySelector('dialog');
    await drawCheckIn(dialog, () => dialog.close());
    dialog.showModal();
    return;
  }
  await openPopup(checkInId,'check-in',470,545);
}

async function openArrival(){
  if(demo){
    const dialog=document.querySelector('dialog');
    if(dialog.open)return;
    dialog.replaceChildren();
    dialog.classList.add('entrance-preview-dialog');
    dialog.show();
    const finish=showIntro(dialog,icon,()=>dialog.close());
    dialog.addEventListener('close',()=>{
      finish();
      dialog.classList.remove('entrance-preview-dialog');
    },{once:true});
    return;
  }
  const [width,height]=await Promise.all([OBR.viewport.getWidth(),OBR.viewport.getHeight()]);
  await OBR.popover.open({
    id:introId,url:url('intro'),width:Math.max(1,Math.min(520,width-24)),height:Math.max(1,Math.min(490,height-24)),
    anchorReference:'POSITION',anchorPosition:{left:width/2,top:height/2},
    transformOrigin:{horizontal:'CENTER',vertical:'CENTER'},hidePaper:true
  });
}

function tokenPortrait(value){
  if(safePortrait(value))return value;
  if(typeof value!=='string'||value.length>6500)return '';
  try {
    const source=new URL(value);
    return source.protocol==='https:'&&!source.username&&!source.password?source.href:'';
  }catch{return '';}
}

async function joinParty(name,source,tokenId){
  const portrait=tokenPortrait(source);
  if(!portrait)throw Error('This token does not have a usable portrait.');
  const stored=await getCharacter(key());
  const previous=demo
    ? demoCharacter??demoCharacters[0]
    : (await OBR.player.getMetadata())[PROFILE]??stored?.summary;
  if(demo){demoLeftParty=false;demoPartyToken=tokenId;}
  await activate({...stored,summary:{name:name.trim().slice(0,64)||'Character',...previous,tokenPortrait:portrait}},!demo||Boolean(stored?.pdf));
  if(demo)showSignal({kind:'notice',heading:'Joined Party'});
  else{
    await OBR.player.setMetadata({[membershipKey]:{tokenId,left:false}});
    await OBR.notification.show('Token portrait added to your party card.','SUCCESS');
  }
}

async function leaveParty(tokenId){
  if(demo){
    if(demoPartyToken&&demoPartyToken!==tokenId)throw Error('Use Leave Party on your joined token.');
    demoLeftParty=true;
    drawPreview();
    return;
  }
  const metadata=await OBR.player.getMetadata();
  const active=metadata[membershipKey];
  if(!metadata[PROFILE]||active?.left)return;
  if(active?.tokenId&&active.tokenId!==tokenId)throw Error('Use Leave Party on your joined token.');
  await OBR.player.setMetadata({[membershipKey]:{tokenId,left:true}});
  await OBR.notification.show('You left the party.','SUCCESS');
}

async function registerJoinParty(){
  const filter={min:1,max:1,every:[{key:'type',value:'IMAGE'},{key:'layer',value:'CHARACTER'}]};
  await OBR.contextMenu.create({
    id:joinPartyId,
    icons:[{icon:new URL('./compass.svg',location.href).href,label:'JOIN PARTY',filter}],
    onClick:({items:[item]})=>{
      if(isImage(item)&&item.layer==='CHARACTER')void joinParty(item.name,item.image.url,item.id).catch(reportError);
    }
  });
  await OBR.contextMenu.create({
    id:joinPartyId+'/leave',
    icons:[{icon:new URL('./compass.svg',location.href).href,label:'Leave Party',filter}],
    onClick:({items:[item]})=>{
      if(isImage(item)&&item.layer==='CHARACTER')void leaveParty(item.id).catch(reportError);
    }
  });
}

async function placeCharacterToken(summary){
  const portrait=tokenPortrait(summary.tokenPortrait)||safePortrait(summary.portrait);
  if(!portrait)throw Error('Upload a portrait or join from a map token first.');
  if(!await OBR.scene.isReady())throw Error('Open a map scene first.');
  const existing=await OBR.scene.items.getItems(item=>item.metadata?.[joinPartyId]===playerId);
  if(existing.length){await OBR.player.select([existing[0].id]);return;}
  const image=new Image();
  image.src=portrait;
  await image.decode();
  const [width,height]=await Promise.all([OBR.viewport.getWidth(),OBR.viewport.getHeight()]);
  const position=await OBR.viewport.inverseTransformPoint({x:width/2,y:height/2});
  const mime=/^data:(image\/[^;]+);/.exec(portrait)?.[1]??'image/png';
  const token=buildImage({url:portrait,mime,width:image.naturalWidth,height:image.naturalHeight},{
    offset:{x:image.naturalWidth/2,y:image.naturalHeight/2},dpi:Math.max(image.naturalWidth,image.naturalHeight)
  }).layer('CHARACTER').name(summary.name).position(position).metadata({[joinPartyId]:playerId}).build();
  await OBR.scene.items.addItems([token]);
}
const notesId='com.partycompass/notes';
const notesButtonId=notesId+'/button';
const notesKey=()=>key()+(demo&&gm?'/dm':'')+'/notes';

function notesButton(){
  const button=element('button',undefined,'notes-launcher');
  setButtonIcon(button,'scroll','Session notes');
  button.onclick=()=>void openNotepad().catch(reportError);
  return button;
}

function openNotepad(){
  if(!demo)return openPopup(notesId,'notes',800,800);
  const dialog=document.querySelector('dialog');
  dialog.classList.add('scroll-preview-dialog');
  dialog.addEventListener('close',()=>dialog.classList.remove('scroll-preview-dialog'),{once:true});
  dialog.showModal();
  return drawNotepad(dialog,()=>dialog.close());
}

async function drawNotepad(root,close){
  const panel=element('div',undefined,'notes-parchment');
  const head=element('header',undefined,'notes-heading');
  const done=element('button','Close');
  done.onclick=()=>void Promise.resolve(close()).catch(reportError);
  head.append(element('h2','Session notes'),done);
  const field=element('textarea');
  field.setAttribute('aria-label','Session notes');
  field.maxLength=20000;
  field.value=localStorage.getItem(notesKey())??'';
  const feedback=element('p',undefined,'notes-status');
  feedback.setAttribute('role','status');
  field.oninput=()=>{
    if(field.readOnly)return;
    try{localStorage.setItem(notesKey(),field.value);feedback.textContent='Saved';}
    catch{feedback.textContent='Notes could not be saved.';}
  };
  panel.append(head,field,feedback);
  root.replaceChildren(panel);
  if(!gm)return;
  const picker=element('select');
  picker.setAttribute('aria-label','Whose notes');
  picker.add(new Option('My notes',''));
  head.insertBefore(picker,done);
  const players=demo?demoCharacters.map(character=>({id:character.name,name:character.name}))
    :(await OBR.party.getPlayers()).filter(player=>player.id!==playerId);
  for(const player of players)picker.add(new Option(player.metadata?.[PROFILE]?.name??player.name,player.id));
  let request=0;
  picker.onchange=async()=>{
    const revision=++request;
    const player=players.find(player=>player.id===picker.value);
    field.readOnly=Boolean(player);
    field.value=player?'':localStorage.getItem(notesKey())??'';
    feedback.textContent=player?'Loading notes…':'';
    if(!player)return;
    try{
      const text=demo?'':await requestPlayerNotes(player);
      if(revision!==request)return;
      field.value=text;
      feedback.textContent=text?'Player notes · read only':'No notes saved.';
    }catch(error){
      if(revision===request)feedback.textContent=error.message;
    }
  };
}

async function openNotesShortcut(){
  const height=await OBR.viewport.getHeight();
  await OBR.popover.open({
    id:notesButtonId,url:url('notes-button'),width:42,height:42,anchorReference:'POSITION',
    anchorPosition:{left:14,top:Math.max(0,height-132)},
    transformOrigin:{horizontal:'LEFT',vertical:'TOP'},hidePaper:true,disableClickAway:true
  });
}

async function background() {
  let desired;
  let displayed;
  let updating = false;
  let active = false;

  async function positionHud() {
    if (updating || !desired) return;
    updating = true;
    try {
      while (desired !== displayed) {
        const next = desired;
        if (!next.count&&!next.showAttackRow) {
          if (active) await OBR.popover.close(hudId);
          active = false;
        } else if (!active || displayed.count !== next.count || displayed.resize !== next.resize || displayed.hasVitals !== next.hasVitals || displayed.showAttackRow !== next.showAttackRow) {
          const [viewportWidth, viewportHeight] = await Promise.all([
            OBR.viewport.getWidth(), OBR.viewport.getHeight()
          ]);
          if (desired !== next) continue;
          const bottom=viewportHeight-(next.hasVitals?VITALS_HEIGHT+VITALS_BOTTOM+4:VITALS_BOTTOM);
          const right=gm?DM_CARD_RIGHT:VITALS_RIGHT;
          const width=Math.max(1,Math.min(CARD_WIDTH+12,viewportWidth-right));
          const height=Math.max(1,Math.min(next.count*(CARD_HEIGHT+(gm?DM_CARD_HEADER:0))+(next.showAttackRow?DM_ATTACK_ROW_HEIGHT:0)+8,bottom-50));
          if (active) await OBR.popover.close(hudId);
          active = false;
          await OBR.popover.open({
            id: hudId, url: url('hud'), width, height,
            anchorReference:'POSITION',anchorPosition:{left:viewportWidth-right,top:Math.max(1,bottom)},
            transformOrigin:{horizontal:'RIGHT',vertical:'BOTTOM'},
            hidePaper: true, disableClickAway: true
          });
          active = true;
        }
        displayed = next;
      }
    } finally {
      updating = false;
    }
  }

  const refresh = () => void positionHud().catch(error => console.error('Could not position Dungeons & Disasters HUD', error));
  let roomDisplay;
  const syncHud=()=>{
    if(!roomDisplay)return;
    desired={
      count:hudSettings(roomDisplay.settings).enabled?roomDisplay.count:0,
      resize:desired?.resize??0,hasVitals:roomDisplay.hasVitals,showAttackRow:dmAttackRowVisible()
    };
    refresh();
  };
  let hasVitals = false;
  let vitalsOpen = false;
  let vitalsUpdate = Promise.resolve();
  function syncVitals(reposition = false) {
    vitalsUpdate = vitalsUpdate.catch(reportError).then(async()=>{
      if (vitalsOpen && (!hasVitals || reposition)) {
        await OBR.popover.close(vitalsId);
        vitalsOpen = false;
      }
      if (!hasVitals || vitalsOpen) return;
      const [width,height] = await Promise.all([OBR.viewport.getWidth(),OBR.viewport.getHeight()]);
      await OBR.popover.open({
        id:vitalsId,url:url('vitals'),width:Math.max(1,Math.min(340,width-24)),height:VITALS_HEIGHT,
        anchorReference:'POSITION',anchorPosition:{left:width-VITALS_RIGHT,top:height-VITALS_BOTTOM},
        transformOrigin:{horizontal:'RIGHT',vertical:'BOTTOM'},hidePaper:true,disableClickAway:true
      });
      vitalsOpen = true;
    });
    return vitalsUpdate;
  }
  await watchRoom((roster, settings, hud) => {
    hasVitals = !gm && hud.length > 0;
    roomDisplay={count:gm?hud.length:roster.length,settings,hasVitals};
    void syncVitals().catch(reportError);
    syncHud();
  });
  let toolbarOpen=false;
  let toolbarUpdate=Promise.resolve();
  function syncToolbar(reposition=false){
    toolbarUpdate=toolbarUpdate.catch(reportError).then(async()=>{
      const visible=displayPrefs().mapButtons;
      if(visible===toolbarOpen&&(!visible||!reposition))return;
      if(visible&&toolbarOpen)await OBR.popover.close(toolbarId);
      if(visible)await openSheetButton();
      else await OBR.popover.close(toolbarId);
      toolbarOpen=visible;
    });
    return toolbarUpdate;
  }
  watchDisplay(()=>{syncHud();void syncToolbar().catch(reportError);});
  window.addEventListener('resize', () => {
    desired = { ...desired, resize: desired.resize + 1 };
    refresh();
    if(!gm)void syncVitals(true).catch(reportError);
    void openNotesShortcut().catch(reportError);
    void syncToolbar(true).catch(reportError);
  });
  await Promise.allSettled([
    syncToolbar(),
    watchSignals(showSignal),
    registerJoinParty(),
    openNotesShortcut(),
    Promise.resolve(watchNoteRequests(()=>localStorage.getItem(notesKey())??'')),
    Promise.resolve(watchSheetRequests(async()=>(await getCharacter(key()))?.pdf)),
    Promise.resolve(watchAttacks(url,reportError,gm))
  ]).then(results => results.forEach(result => {
    if (result.status === 'rejected') console.error(result.reason);
  }));
}

function reportError(error) {
  const text = error?.message || 'Dungeons & Disasters could not complete this action.';
  if (demo) return showSignal({ kind: 'notice', heading: 'Dungeons & Disasters', text });
  void OBR.notification.show(text, 'ERROR').catch(console.error);
}

async function openSheetButton() {
  const width = await OBR.viewport.getWidth();
  return OBR.popover.open({
    id: toolbarId, url: url('sheet-button'), width: Math.min(540, width - 24), height: 48,
    anchorReference: 'POSITION', anchorPosition: { left: width / 2, top: 6 },
    transformOrigin: { horizontal: 'CENTER', vertical: 'TOP' }, hidePaper: true, disableClickAway: true
  });
}

async function drawToolbar(root) {
  const toolbar = element('div', undefined, 'toolbar');
  const sheet = element('button', 'Character Sheet', 'primary');
  const initiative = element('button', 'Initiative');
  const tracker = element('section', undefined, 'initiative-tracker');
  tracker.hidden = true;
  initiative.setAttribute('aria-expanded', 'false');
  setButtonIcon(sheet,'sheet','Character Sheet');
  setButtonIcon(initiative,'dice','Initiative');
  sheet.onclick = () => void (gm?openSheetPicker():openViewer()).catch(reportError);
  const groups=element('button');
  setButtonIcon(groups,'group','Group');
  groups.onclick=()=>void openGroups().catch(reportError);
  toolbar.append(sheet, makeControls(), initiative,groups);
  root.append(toolbar, tracker);
  function applyControls(){
    const prefs=displayPrefs();
    root.hidden=!prefs.mapButtons;
  }
  watchDisplay(applyControls);
  applyControls();

  let order = [];
  let dismissed=false;
  function hideTracker(){
    if(tracker.hidden)return;
    dismissed=true;
    tracker.hidden=true;
    display();
  }
  document.addEventListener('pointerdown',event=>{
    if(!tracker.contains(event.target)&&!initiative.contains(event.target))hideTracker();
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape')hideTracker();
  });
  if(!demo)window.addEventListener('blur',hideTracker);
  function display() {
    initiative.setAttribute('aria-expanded', String(!tracker.hidden));
    if (tracker.hidden) return;
    tracker.replaceChildren();
    const header = element('div', undefined, 'tracker-header');
    const close = element('button', 'Hide');
    close.onclick = () => { hideTracker(); initiative.focus(); };
    header.append(element('h2', 'Initiative order'), close);
    tracker.append(header);

    if (order.length) {
      const list = element('ol');
      for (const entry of order) {
        const row = element('li');
        row.append(element('span', entry.name), element('strong', String(entry.total)));
        row.title = 'd20: ' + entry.roll + ' | DEX modifier: ' + entry.dex;
        list.append(row);
      }
      tracker.append(list);
    } else tracker.append(element('p', 'Waiting for initiative rolls.'));

    if (gm && order.length) {
      const reset = element('button', 'Clear initiative');
      reset.onclick = async () => {
        reset.disabled = true;
        try {
          if (demo) { demoInitiative = []; update(demoInitiative); }
          else await resetInitiative();
        } catch (error) { reportError(error); }
        finally { reset.disabled = false; }
      };
      tracker.append(reset);
    }
  }

  function update(entries) {
    if (JSON.stringify(entries) === JSON.stringify(order)) return;
    order = entries;
    if(!entries.length)dismissed=false;
    if (entries.length&&!dismissed) tracker.hidden = false;
    display();
  }

  let hasCharacter = false;
  initiative.onclick = async () => {
    dismissed=false;
    tracker.hidden = false;
    display();
    if ((gm && !demo && !hasCharacter) || order.some(entry => entry.id === (demo ? 'preview' : playerId))) return;
    initiative.disabled = true;
    try {
      if (demo) {
        const entry = makeRoll(demoCharacter?.name ?? 'Rowan', demoCharacter?.initiative ?? demoCharacter?.dex ?? 2);
        demoInitiative = [{ ...entry, id: 'preview', total: entry.roll + entry.dex }];
        update(demoInitiative);
      } else await rollInitiative();
    } catch (error) { reportError(error); }
    finally { initiative.disabled = false; }
  };

  if (demo) return update(demoInitiative);
  let lastHeight;
  let resizing = false;
  const observer = new ResizeObserver(async () => {
    if (resizing) return;
    resizing = true;
    try {
      let height = Math.ceil(root.getBoundingClientRect().height);
      while (height !== lastHeight) {
        await OBR.popover.setHeight(toolbarId, height);
        lastHeight = height;
        height = Math.ceil(root.getBoundingClientRect().height);
      }
    } catch (error) { reportError(error); }
    finally { resizing = false; }
  });
  observer.observe(root);
  return watchRoom((_roster, _settings, _hud, entries, ownCharacter) => {
    hasCharacter = Boolean(ownCharacter);
    update(entries);
  });
}

const sheetPickerId=sheetId+'/players';
async function openSheetPicker(){
  if(!demo)return openPopup(sheetPickerId,'sheet-picker',820,830);
  const dialog=document.querySelector('dialog');
  dialog.showModal();
  return drawSheetPicker(dialog,()=>dialog.close());
}

async function drawSheetPicker(root,close){
  if(!gm)throw Error('Only the DM can view the party’s sheets.');
  const panel=element('div',undefined,'panel');
  const header=element('header');
  const done=element('button','Close');
  done.onclick=()=>void Promise.resolve(close()).catch(reportError);
  header.append(element('h2','Character sheets'),done);
  const list=element('div',undefined,'sheet-picker-list');
  panel.append(header,list);
  root.replaceChildren(panel);
  const mine=await getCharacter(key());
  const party=demo
    ? previewRoster().map(character=>({id:previewGroupId(character),character}))
    :(await OBR.party.getPlayers())
      .filter(player=>player.id!==playerId&&player.metadata?.[PROFILE]&&!player.metadata?.[membershipKey]?.left)
      .reduce((unique,player)=>unique.has(player.id)?unique:unique.set(player.id,player),new Map());
  const rows=demo?party:[...party.values()].map(player=>({id:player.id,character:player.metadata[PROFILE],player}));
  if(!demo&&mine?.summary)rows.unshift({id:playerId,character:mine.summary});
  for(const {id,character,player} of rows){
    const choice=element('button',character.name);
    choice.onclick=()=>void drawSelectedSheet(root,close,character,player,id===(demo?'self':playerId)?mine?.pdf:null).catch(reportError);
    list.append(choice);
  }
  if(!rows.length)list.append(element('p','No checked-in characters.'));
}

async function drawSelectedSheet(root,close,character,player,localPdf,onBack=()=>drawSheetPicker(root,close),backLabel='Back to players'){
  const panel=element('div',undefined,'panel sheet-viewer');
  const actions=element('div',undefined,'actions');
  const back=element('button',backLabel);
  back.onclick=()=>void Promise.resolve().then(onBack).catch(reportError);
  const done=element('button','Close');
  done.onclick=()=>void Promise.resolve(close()).catch(reportError);
  actions.append(back,done);
  const health=character.hp==null?'—':character.hp+'/'+(character.max??'?');
  panel.append(element('h2',character.name+' · Character Sheet'),actions,
    element('p','AC '+(character.ac??'?')+' · HP '+health+' · Initiative '+(character.initiative??character.dex??'?')+
      ' · Actions '+(character.actions??'?')+' · Bonus '+(character.bonus??'?')));
  const feedback=element('p',player?'Requesting uploaded PDF…':'');
  feedback.setAttribute('role','status');
  panel.append(feedback);
  root.replaceChildren(panel);
  try{
    const file=localPdf??(player?await requestPlayerSheet(player):null);
    if(!panel.isConnected)return;
    if(!file){feedback.textContent='No PDF available for this character.';return;}
    feedback.remove();
    await drawPdfPages(panel,root,file);
  }catch(error){feedback.textContent=error.message;}
}

async function openViewer() {
  if (demo) {
    const dialog = document.querySelector('dialog');
    dialog.showModal();
    return drawViewer(dialog, () => dialog.close());
  }
  return openPopup(sheetId,'sheet',820,830);
}

async function drawViewer(root, close) {
  const character = await getCharacter(key());
  root.replaceChildren();
  const panel = element('div', undefined, 'panel sheet-viewer');
  const title = element('h1', character?.summary.name ?? 'Character sheet');
  const actions = element('div', undefined, 'actions');
  const button = (text, click) => {
    const node = element('button', text);
    node.onclick = () => Promise.resolve().then(click).catch(reportError);
    actions.append(node);
    return node;
  };
  button('Close', close);
  button(character?.pdf ? 'Replace PDF or portrait' : 'Upload sheet and portrait', async () => {
    await close();
    await openCheckIn();
  });
  if(!demo&&character?.summary)button('Place my token',()=>placeCharacterToken(character.summary));
  panel.append(title, actions);
  root.append(panel);
  if (!character?.pdf) {
    panel.append(element('p', 'Import a character PDF to open it here.'));
    return;
  }

  const stats = element('form', undefined, 'sheet-stats');
  stats.innerHTML = `
    <div class="stats">
      <label>Armor class<input name="ac" type="number" min="0" max="999999"></label>
      <label>Current HP<input name="hp" type="number" min="0" max="999999"></label>
      <label>Maximum HP<input name="max" type="number" min="1" max="999999"></label>
      <label>DEX modifier<input name="dex" type="number" min="-20" max="20"></label>
      <label>Temporary HP<input name="tempHp" type="number" min="0" max="999999"></label>
      <label>Actions left<input name="actions" type="number" min="0" max="99"></label>
      <label>Bonus actions left<input name="bonus" type="number" min="0" max="99"></label>
    </div>
    <div class="vital-controls">
      <label>HP amount<input name="amount" type="number" min="1" max="999999" value="1"></label>
      <button type="button" data-health="damage">Damage</button>
      <button type="button" data-health="heal">Heal</button>
    </div>
    <button type="submit">Update HUD stats</button>
    <p role="status"></p>`;
  const { sheetNumber } = await pdfTools();
  for (const field of ['ac','hp','max','dex','tempHp','actions','bonus']) stats.elements[field].value = character.summary[field] ?? '';
  const feedback = stats.querySelector('p');
  for(const control of stats.querySelectorAll('[data-health]'))control.onclick=()=>{
    const hp=sheetNumber(stats.elements.hp.value), max=sheetNumber(stats.elements.max.value,1);
    if(hp===null||max===null||hp>max){status(feedback,'Enter valid current and maximum HP first.',true);return;}
    if(!stats.elements.amount.reportValidity()||!stats.elements.amount.value)return;
    const result=adjustedHealth({hp,max,tempHp:stats.elements.tempHp.value||'0'},stats.elements.amount.value,control.dataset.health==='damage');
    stats.elements.hp.value=result.hp;stats.elements.tempHp.value=result.tempHp??0;
    stats.requestSubmit();
  };
  stats.onsubmit = async event => {
    event.preventDefault();
    const save = stats.querySelector('[type=submit]');
    save.disabled = true;
    try {
      const summary = { ...character.summary,
        ac: sheetNumber(stats.elements.ac.value),
        hp: sheetNumber(stats.elements.hp.value),
        max: sheetNumber(stats.elements.max.value, 1),
        dex: sheetNumber(stats.elements.dex.value, -20, 20),
        tempHp: sheetNumber(stats.elements.tempHp.value)??0,
        actions: sheetNumber(stats.elements.actions.value,0,99)??0,
        bonus: sheetNumber(stats.elements.bonus.value,0,99)??0
      };
      if(summary.hp!==null&&summary.max!==null&&summary.hp>summary.max)throw Error('Current HP cannot exceed maximum HP.');
      await activate({ ...character, summary });
      character.summary = summary;
      status(feedback, 'HUD stats updated.');
    } catch (error) { status(feedback, error.message, true); }
    finally { save.disabled = false; }
  };
  panel.append(stats);
  await drawPdfPages(panel,root,character.pdf);
}

async function drawPdfPages(panel,root,file){
  const {openPdf}=await pdfTools();
  const pageNav = element('div', undefined, 'actions');
  const prev = element('button', 'Previous page');
  const next = element('button', 'Next page');
  const label = element('p', 'Opening PDF…');
  label.setAttribute('role', 'status');
  prev.disabled = next.disabled = true;
  pageNav.append(prev, next, label);
  const canvas = element('canvas', undefined, 'sheet-canvas');
  canvas.setAttribute('aria-label', 'Character PDF page');
  panel.append(pageNav, canvas);

  try {
    const pdf = await openPdf(file);
    if(!panel.isConnected){await pdf.destroy();return;}
    function dispose(){
      observer.disconnect();
      window.removeEventListener('pagehide',dispose);
      if(demo)root.removeEventListener('close',dispose);
      void pdf.destroy();
    }
    const observer=new MutationObserver(()=>{if(!panel.isConnected)dispose();});
    observer.observe(root,{childList:true});
    window.addEventListener('pagehide',dispose,{once:true});
    if(demo)root.addEventListener('close',dispose,{once:true});
    let currentPage = 1;
    async function renderPage(pageNumber) {
      prev.disabled = next.disabled = true;
      const page = await pdf.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1.5 });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
      page.cleanup();
      currentPage = pageNumber;
      label.textContent = 'Page ' + currentPage + ' of ' + pdf.numPages;
      prev.disabled = currentPage === 1;
      next.disabled = currentPage === pdf.numPages;
    }
    prev.onclick = () => void renderPage(currentPage - 1).catch(reportError);
    next.onclick = () => void renderPage(currentPage + 1).catch(reportError);
    await renderPage(1);
  } catch (error) { status(label, error.message, true); }
}

async function openComposer() {
  if (demo) {
    const dialog = document.querySelector('dialog');
    dialog.showModal();
    return drawComposer(dialog, () => dialog.close());
  }
  return openPopup(composeId,'compose',430,440);
}

async function drawComposer(root, close) {
  const participants = demo ? demoCharacters.map((player, id) => ({ ...player, id: String(id), role: 'PLAYER' })) :
    [...new Map((await OBR.party.getPlayers()).map(player => [player.id, player])).values()];
  root.innerHTML = `<form class="panel">
    <h1>Send a message</h1>
    <label>Message<textarea name="text" maxlength="350" required rows="3"></textarea></label>
    <label>Send to<select name="audience"><option value="all">Everyone</option><option value="selected">Selected people</option></select></label>
    <fieldset hidden><legend>Recipients</legend></fieldset>
    <label><input type="checkbox" name="exclude"> Exclude DM from message</label>
    <p id="dm-notice" hidden>The DM will see a notice that a message was sent.</p>
    <div class="actions"><button class="primary" type="submit">Send</button><button type="button" name="cancel">Cancel</button></div>
    <p role="status"></p>
  </form>`;
  const form = root.querySelector('form');
  const list = form.querySelector('fieldset');
  for (const player of participants) {
    const label = element('label');
    const input = element('input');
    input.type = 'checkbox';
    input.value = player.id;
    label.append(input, ' ' + player.name + (player.role === 'GM' ? ' (DM)' : ''));
    list.append(label);
  }
  form.elements.audience.onchange = () => { list.hidden = form.elements.audience.value !== 'selected'; };
  form.elements.exclude.onchange = () => {
    form.querySelector('#dm-notice').hidden = !form.elements.exclude.checked;
  };
  form.elements.cancel.onclick = close;
  form.onsubmit = async event => {
    event.preventDefault();
    const text = form.elements.text.value.trim();
    const exclude = form.elements.exclude.checked;
    const selected = form.elements.audience.value === 'selected'
      ? [...list.querySelectorAll(':checked')].map(input => input.value) : null;
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      if (!text) throw new Error('Enter a message.');
      if (selected && !selected.length) throw new Error('Choose at least one recipient.');
      if (!demo) await sendMessage(text, selected, exclude);
      await close();
      if (demo || selected || exclude) showSignal({ kind: 'message', heading: 'Message sent', text });
    } catch (error) { status(form.querySelector('[role=status]'), error.message, true); }
    finally { submit.disabled = false; }
  };
}

const signalQueue = [];
let displayingSignal = false;
function signalCard(signal) {
  const node = element('aside', undefined, 'signal-card');
  node.setAttribute('role', 'status');
  if (signal.kind === 'wave') node.append(element('span', '👋', 'wave-icon'));
  node.append(element('strong', signal.heading));
  if (signal.text) node.append(element('p', signal.text));
  return node;
}

function showSignal(signal) {
  if (demo) {
    const node = signalCard(signal);
    node.classList.add('signal-preview');
    document.body.append(node);
    const listener=new AbortController();
    function dismiss(){
      listener.abort();
      node.remove();
    }
    document.addEventListener('pointerdown',event=>{
      if(!node.contains(event.target))dismiss();
    },{signal:listener.signal});
    setTimeout(dismiss,4500);
    return;
  }
  if (view !== 'background') {
    void OBR.notification.show(signal.heading, 'SUCCESS').catch(console.error);
    return;
  }
  if (signalQueue.length < 8) signalQueue.push(signal);
  void displaySignals();
}

async function displaySignals() {
  if (displayingSignal) return;
  displayingSignal = true;
  try {
    while (signalQueue.length) {
      const signal = signalQueue.shift();
      const id = 'com.partycompass/signal/' + crypto.randomUUID();
      try {
        const width = await OBR.viewport.getWidth();
        sessionStorage.setItem(id, JSON.stringify(signal));
        await OBR.popover.open({
          id, url: url('signal', { signal: id }), width: Math.min(width - 30, 420),
          height: signal.kind === 'wave' ? 125 : 200, anchorReference: 'POSITION',
          anchorPosition: { left: width / 2, top: 120 },
          transformOrigin: { horizontal: 'CENTER', vertical: 'TOP' },
          hidePaper: true
        });
        await new Promise(resolve => setTimeout(resolve, signal.kind === 'wave' ? 2700 : 6500));
        await OBR.popover.close(id);
      } catch (error) { reportError(error); }
      finally { sessionStorage.removeItem(id); }
    }
  } finally { displayingSignal = false; }
}

async function drawSettings(combatPreview) {
  app.innerHTML = `
    <div class="panel preview-context">
      <header><img src="${icon}" alt=""><h1>Dungeons & Disasters <span class="role-label">${gm ? 'DM' : 'Player'}</span></h1></header>
      <div class="actions"><button class="primary" id="check-in">Character check-in</button><button id="view-sheet">Character sheet</button><button id="replay-intro">Play entrance</button></div>
      <section>
        <h2>My display</h2>
        <div id="display-toggles"></div>
      </section>
      <section ${gm ? '' : 'hidden'}>
        <h2>DM party settings</h2>
        <fieldset style="border:0;padding:0;margin:0">
          <label>Portrait frame
            <select name="frame"><option value="round">Round</option><option value="square">Rounded square</option></select>
          </label>
          <label><input name="enabled" type="checkbox"> Enable party HUD for the room</label>
          <label><input name="bar" type="checkbox"> Enable HP bars for the room</label>
          <label><input name="numbers" type="checkbox"> Show HP numbers</label>
          <label><input name="armor" type="checkbox"> Show armor class</label>
        </fieldset>
        <p id="settings-status" class="status" role="status"></p>
      </section>
      <section><h2>Checked-in party</h2><ul id="roster"></ul></section>
      ${demo ? '<div id="preview-toolbar"></div>' : ''}
    </div>
    ${demo ? '<div id="preview-hud"></div><div id="preview-vitals"></div><dialog aria-label="Character check-in"></dialog>' : ''}`;
  const toggles=app.querySelector('#display-toggles');
  const switches=[['mapButtons','All on-map buttons'],['cards','Player cards'],['healthBar','Health bar'],['weapon','Attack button'],['magic','Magic button']];
  function paintToggles(){
    const preferences=displayPrefs();
    for(const control of toggles.querySelectorAll('button'))control.setAttribute('aria-pressed',String(preferences[control.dataset.preference]));
  }
  for(const [name,text] of switches){
    const control=element('button',text);
    control.type='button';control.dataset.preference=name;
    control.onclick=()=>{
      try{
        const preferences=displayPrefs();
        preferences[name]=!preferences[name];
        localStorage.setItem(displayKey(),JSON.stringify(preferences));
        paintToggles();
        window.dispatchEvent(new Event('dds-display'));
        if(demo)drawPreview();
      }catch(error){reportError(error);}
    };
    toggles.append(control);
  }
  paintToggles();
  const tools=element('div',undefined,'combat-tools');
  for(const [label,draw] of [
    ...(gm?[
      ['Combatants',root=>drawCombatants(root,reportError,combatPreview)]
    ]:[])
  ]){
    const details=element('details'), content=element('section');
    details.append(element('summary',label),content);
    details.addEventListener('toggle',()=>{
      if(!details.open||content.dataset.loaded)return;
      content.dataset.loaded='1';
      Promise.resolve(draw(content)).catch(reportError);
    });
    if(combatPreview&&label==='Combatants')details.open=true;
    tools.append(details);
  }
  app.querySelector('.preview-context').append(tools);
  app.querySelector('#replay-intro').onclick=()=>void openArrival().catch(reportError);
  const fields = app.querySelector('fieldset');
  const settingsStatus = app.querySelector('#settings-status');
  const rosterList = app.querySelector('#roster');
  let saving = false;
  function apply(config) {
    for (const input of fields.elements) {
      if (input.type === 'checkbox') input.checked = config[input.name];
      else input.value = config[input.name];
    }
  }
  app.querySelector('#view-sheet').onclick = () => void openViewer().catch(reportError);
  app.querySelector('#check-in').onclick = () => openCheckIn().catch(error => status(settingsStatus, error.message, true));
  apply(DEFAULTS);
  fields.disabled = true;
  if (!gm) status(settingsStatus, 'Display settings are managed by the GM.');
  fields.onchange = async event => {
    if (!gm || saving) return;
    const input = event.target;
    const value = input.type === 'checkbox' ? input.checked : input.value;
    if (demo) {
      demoSettings = { ...demoSettings, [input.name]: value };
      drawPreview();
      return;
    }
    saving = true;
    fields.disabled = true;
    try {
      const current = settingsOf((await OBR.room.getMetadata())[SETTINGS]);
      const updated = { ...current, [input.name]: value };
      await OBR.room.setMetadata({ [SETTINGS]: updated });
      apply(updated);
      status(settingsStatus, 'Party settings saved.');
    } catch (error) {
      status(settingsStatus, error.message || 'Could not save party settings.', true);
      try { apply(settingsOf((await OBR.room.getMetadata())[SETTINGS])); }
      catch { /* Leave the controls available for retry. */ }
    } finally {
      saving = false;
      fields.disabled = false;
    }
  };
  if (demo) {
    apply(demoSettings);
    fields.disabled = false;
    drawPreview();
    drawToolbar(app.querySelector('#preview-toolbar'));
    window.addEventListener('resize', drawPreview);
  } else {
    await watchRoom((roster, config) => {
      drawRoster(rosterList, roster);
      if (!saving) apply(config);
    });
    fields.disabled = !gm;
  }
}

async function start() {
  if (demo) {
    gm = new URLSearchParams(location.search).get('role')!=='player';
    syncPreviewStatuses(localStorage.getItem(previewStatusKey));
    window.addEventListener('storage',event=>{
      if(event.key!==previewStatusKey)return;
      syncPreviewStatuses(event.newValue);
      drawPreview();
    });
    const board=element('div',undefined,'preview-board');
    board.innerHTML='<svg viewBox="0 0 600 380"><path d="M90 60h180v65h65V42h175v120h-78v90h83v82H298v-51H180v61H63V205h80v-65H90z" fill="#304644" stroke="#b5966b" stroke-width="4"/><path d="M79 265h411M354 58v264M117 103h131" fill="none" stroke="#776a54" opacity=".5"/><circle cx="373" cy="229" r="28" fill="none" stroke="#bd9865" stroke-width="3"/></svg>';
    board.querySelector('svg').setAttribute('aria-hidden','true');
    document.body.prepend(board);
    const tokens=element('div',undefined,'preview-tokens');
    document.body.append(tokens);
    if(!gm)document.body.classList.add('player-preview');
    watchAttackControls(drawPreview);
    const combatPreview=createCombatPreview(tokens,(name,portrait,id)=>joinParty(name,portrait,id).catch(reportError),id=>leaveParty(id).catch(reportError));
    await drawSettings(gm?combatPreview:undefined);
    dismissDialogOnBackdrop(app.querySelector('dialog'));
    app.append(app.querySelector('#preview-toolbar'));
    const scroll=notesButton();
    scroll.classList.add('preview-notes-launcher');
    app.append(scroll);
    if(!gm){
      const stack=element('div',undefined,'preview-player-stack');
      stack.append(app.querySelector('#preview-hud'),app.querySelector('#preview-vitals'));
      app.append(stack);
      const settings=app.querySelector('.preview-context');
      const toggle=element('button','Settings','preview-settings-toggle');
      toggle.setAttribute('aria-expanded','false');
      settings.hidden=true;
      toggle.onclick=()=>{
        settings.hidden=!settings.hidden;
        toggle.setAttribute('aria-expanded',String(!settings.hidden));
      };
      document.addEventListener('pointerdown',event=>{
        if(!settings.contains(event.target)&&!toggle.contains(event.target)){
          settings.hidden=true;
          toggle.setAttribute('aria-expanded','false');
        }
      });
      app.prepend(toggle);
    }
    return;
  }
  const [id, role] = await Promise.all([OBR.player.getId(), OBR.player.getRole()]);
  playerId = id;
  gm = role === 'GM';
  if (view === 'background') return background();
  if (view === 'intro') return showIntro(app,icon,()=>OBR.popover.close(introId));
  if (view === 'effect'){
    const query=new URLSearchParams(location.search);
    return drawAttack(app,query.get('kind'),{x:Number(query.get('x')),y:Number(query.get('y'))});
  }
  if(view==='notes-button'){app.append(notesButton());return;}
  if(view==='notes'){
    document.body.classList.add('notes-popup');
    return renderPopup(notesId,drawNotepad);
  }
  if (view === 'sheet-button') return drawToolbar(app);
  if (view === 'sheet-picker') return renderPopup(sheetPickerId,drawSheetPicker);
  if (view === 'sheet') return renderPopup(sheetId,drawViewer);
  if (view === 'compose') return renderPopup(composeId,drawComposer);
  if (view === 'signal') {
    const id = new URLSearchParams(location.search).get('signal');
    if (id?.startsWith('com.partycompass/signal/')) {
      const saved = sessionStorage.getItem(id);
      if (saved) app.append(signalCard(JSON.parse(saved)));
    }
    return;
  }
  if(view==='token-status')return renderPopup(tokenStatusId,(root,close)=>drawTokenStatus(root,close,new URLSearchParams(location.search).get('player')));
  if (view === 'groups') return renderPopup(groupsId,drawGroups);
  if (view === 'attack-settings') return renderPopup(attackSettingsId,drawAttackSettings);
  if (view === 'adjust-health') return renderPopup(healthAdjustId,drawHealthAdjust);
  if (view === 'vitals') {
    let latest;
    const repaint=()=>{if(latest)drawVitals(app,latest.character,latest.settings,latest.details);};
    watchDisplay(repaint);
    watchAttackControls(repaint);
    return watchRoom((_roster,settings,_hud,_order,character,members)=>{latest={character,settings,details:members.get(character)?.status};repaint();});
  }
  if (view === 'hud') {
    let latest;
    const repaint=()=>{if(latest)drawHud(app,latest.hud,latest.settings,latest.character,latest.members);};
    watchDisplay(repaint);
    if(gm)watchAttackControls(repaint);
    return watchRoom((roster,settings,hud,_order,character,members)=>{latest={settings,hud:gm?hud:roster,character,members};repaint();});
  }
  if (view === 'check-in') return renderPopup(checkInId,drawCheckIn);
  return drawSettings();
}

function run() {
  start().catch(error => {
    if (view === 'background') {
      console.error('Dungeons & Disasters could not start', error);
      void OBR.notification.show('Dungeons & Disasters could not start. Reopen the room to retry.', 'ERROR').catch(console.error);
    } else {
      app.append(element('p', error.message || 'Dungeons & Disasters could not start.', 'status error'));
    }
  });
}
if (demo) run();
else OBR.onReady(run);
