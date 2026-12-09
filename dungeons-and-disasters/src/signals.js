import OBR from '@owlbear-rodeo/sdk';

const channel = 'com.partycompass/signals-v1';
const publicKeyField = 'com.partycompass/signal-key';
const algorithm = { name: 'ECDH', namedCurve: 'P-256' };
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encode(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function decode(value) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

async function messageKey(privateKey, publicJwk, operation) {
  const publicKey = await crypto.subtle.importKey('jwk', publicJwk, algorithm, false, []);
  return crypto.subtle.deriveKey(
    { name: 'ECDH', public: publicKey }, privateKey,
    { name: 'AES-GCM', length: 256 }, false, [operation]
  );
}

export async function sendSignal(kind, details = {}) {
  await OBR.broadcast.sendMessage(channel, { kind, ...details }, { destination: 'ALL' });
}

export async function sendMessage(text, selected, excludeGM) {
  const participants = await OBR.party.getPlayers();
  const audience = participants.filter(player => (!selected || selected.includes(player.id)) &&
    (!excludeGM || player.role !== 'GM'));
  if (!selected && !excludeGM) return sendSignal('message', { text });
  const recipients = audience.filter(player => player.metadata?.[publicKeyField]);
  if (!recipients.length || recipients.length !== audience.length) {
    throw new Error('Some recipients are unavailable. Ask them to reload Party Compass or choose other recipients.');
  }

  const pair = await crypto.subtle.generateKey(algorithm, false, ['deriveKey']);
  const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const encrypted = await Promise.all(recipients.map(async player => {
    const key = await messageKey(pair.privateKey, player.metadata[publicKeyField], 'encrypt');
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoder.encode(text));
    return { connection: player.connectionId, iv: encode(iv), body: encode(body) };
  }));
  // Keep each packet below Owlbear's 16 KB broadcast limit.
  for (let offset = 0; offset < encrypted.length; offset += 8) {
    await OBR.broadcast.sendMessage(channel, {
      kind: 'targeted', publicJwk, encrypted: encrypted.slice(offset, offset + 8),
      excludeGM: excludeGM && offset === 0
    }, { destination: 'REMOTE' });
  }
}

export async function watchSignals(show) {
  const [connectionId, role] = await Promise.all([OBR.player.getConnectionId(), OBR.player.getRole()]);
  const pair = await crypto.subtle.generateKey(algorithm, false, ['deriveKey']);
  const publicJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  OBR.broadcast.onMessage(channel, event => {
    void handle(event).catch(error => console.warn('Party Compass could not display a room signal', error));
  });
  await OBR.player.setMetadata({ [publicKeyField]: publicJwk });

  async function handle({ data, connectionId: senderConnection }) {
    const kind = data?.kind;
    if (!['message', 'targeted', 'wave'].includes(kind)) return;
    const own = senderConnection === connectionId;
    const sender = own ? await OBR.player.getName() :
      (await OBR.party.getPlayers()).find(player => player.connectionId === senderConnection)?.name;
    if (!sender) return;
    if (kind === 'wave') return show({ kind, heading: sender + ' waved' });
    let text = data.text;
    if (kind === 'targeted') {
      if (role === 'GM' && data.excludeGM === true) {
        return show({ kind: 'notice', heading: 'DM notice', text: sender + ' sent a message with the DM excluded.' });
      }
      const envelope = Array.isArray(data.encrypted) &&
        data.encrypted.find(entry => entry?.connection === connectionId);
      if (!envelope || typeof envelope.body !== 'string' || envelope.body.length > 4000) return;
      const key = await messageKey(pair.privateKey, data.publicJwk, 'decrypt');
      const body = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: decode(envelope.iv) }, key, decode(envelope.body));
      text = decoder.decode(body);
    }
    if (typeof text !== 'string' || !text.trim() || text.length > 350) return;
    show({ kind: 'message', heading: 'Message from ' + sender, text });
  }
}

const notesChannel = 'com.partycompass/notes-v1';
const sheetChannel = 'com.partycompass/sheet-v1';
const sheetLimit = 20 * 1024 * 1024;
const transferChunk = 6000;

export function watchNoteRequests(readNotes) {
  return watchPrivateRequests(notesChannel,()=>encoder.encode(readNotes().slice(0,20000)));
}

export function watchSheetRequests(readSheet) {
  return watchPrivateRequests(sheetChannel,async()=>{
    const pdf=await readSheet();
    return pdf instanceof Blob && pdf.size<=sheetLimit ? new Uint8Array(await pdf.arrayBuffer()) : null;
  });
}

function watchPrivateRequests(channel,readBytes) {
  return OBR.broadcast.onMessage(channel, event => {
    void (async () => {
      const {data,connectionId}=event;
      if(data?.kind!=='request'||typeof data.id!=='string'||!data.publicJwk)return;
      const participants=await OBR.party.getPlayers();
      const sender=participants.find(player=>player.connectionId===connectionId);
      if(sender?.role!=='GM'||data.player!==await OBR.player.getId()||
        (data.connection&&data.connection!==await OBR.player.getConnectionId()))return;
      const bytes=await readBytes();
      if(bytes===null){
        await OBR.broadcast.sendMessage(channel,{kind:'unavailable',id:data.id},{destination:'REMOTE'});
        return;
      }
      const pair=await crypto.subtle.generateKey(algorithm,false,['deriveKey']);
      const publicJwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
      const key=await messageKey(pair.privateKey,data.publicJwk,'encrypt');
      const total=Math.max(1,Math.ceil(bytes.length/transferChunk));
      for(let index=0;index<total;index++){
        const iv=crypto.getRandomValues(new Uint8Array(12));
        const body=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes.slice(index*transferChunk,(index+1)*transferChunk));
        await OBR.broadcast.sendMessage(channel,{
          kind:'response',id:data.id,index,total,publicJwk,iv:encode(iv),body:encode(body)
        },{destination:'REMOTE'});
      }
    })().catch(error=>console.warn('Could not respond to a notes request',error));
  });
}

export async function requestPlayerNotes(player) {
  const bytes=await requestPrivateBytes(notesChannel,player,80000,'Notes');
  return decoder.decode(bytes);
}

export async function requestPlayerSheet(player) {
  const bytes=await requestPrivateBytes(sheetChannel,player,sheetLimit,'Character sheet');
  return new Blob([bytes],{type:'application/pdf'});
}

async function requestPrivateBytes(channel,player,limit,label){
  if(await OBR.player.getRole()!=='GM')throw Error('Only the DM can view another player’s '+label.toLowerCase()+'.');
  const id=crypto.randomUUID();
  const pair=await crypto.subtle.generateKey(algorithm,false,['deriveKey']);
  const publicJwk=await crypto.subtle.exportKey('jwk',pair.publicKey);
  return new Promise((resolve,reject)=>{
    const chunks=new Map();
    let timer, key, total, done=false;
    function finish(error,bytes){
      if(done)return;
      done=true;
      clearTimeout(timer);
      unsubscribe();
      if(error)reject(error);
      else resolve(bytes);
    }
    function waitForResponse(){
      clearTimeout(timer);
      timer=setTimeout(()=>finish(Error(label+' unavailable. Ask this player to open the extension in the room.')),10000);
    }
    const unsubscribe=OBR.broadcast.onMessage(channel,({data,connectionId})=>{
      if(connectionId!==player.connectionId||data?.id!==id||done)return;
      if(data.kind==='unavailable'){
        finish(Error('This player has no uploaded character PDF.'));
        return;
      }
      if(data.kind!=='response'||!Number.isInteger(data.total)||data.total<1||
        data.total>Math.ceil(limit/transferChunk)||!Number.isInteger(data.index)||
        data.index<0||data.index>=data.total||typeof data.body!=='string'||data.body.length>8100)return;
      if(total!==undefined&&total!==data.total)return;
      total=data.total;
      waitForResponse();
      void (async()=>{
        key??=messageKey(pair.privateKey,data.publicJwk,'decrypt');
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(data.iv)},await key,decode(data.body));
        if(done)return;
        chunks.set(data.index,new Uint8Array(bytes));
        if(chunks.size!==total)return;
        const size=[...chunks.values()].reduce((sum,chunk)=>sum+chunk.length,0);
        if(size>limit)throw Error(label+' exceeds the transfer limit.');
        const result=new Uint8Array(size);
        let offset=0;
        for(let index=0;index<total;index++){
          const chunk=chunks.get(index);
          result.set(chunk,offset);
          offset+=chunk.length;
        }
        finish(null,result);
      })().catch(finish);
    });
    waitForResponse();
    void OBR.broadcast.sendMessage(channel,{kind:'request',id,player:player.id,connection:player.connectionId,publicJwk},{destination:'REMOTE'}).catch(finish);
  });
}
