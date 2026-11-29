'use strict';
// Avvia il vero EXE portable: nessun IPC di test è incluso nell'app distribuita.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const net = require('node:net'), { spawn, execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const version = require('../package.json').version;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function freePort() {
  const server = net.createServer(); await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const port = server.address().port; await new Promise(resolve => server.close(resolve)); return port;
}
async function main() {
  assert.equal(process.platform,'win32','Questa prova richiede Windows.');
  const name = `CosmoPass-Portable-${version}-x64.exe`, original = path.resolve('dist',name);
  assert.ok(fs.existsSync(original),`Portable mancante: ${name}`);
  const root = fs.mkdtempSync(path.join(os.tmpdir(),'cosmopass-portable-')), folder = path.join(root,'Chiavetta di prova'); fs.mkdirSync(folder);
  const executable = path.join(folder,name); fs.copyFileSync(original,executable);
  for (const [file,fixture] of [['vaultkey.vk','legacy.vk.fixture'],['vaultkey.salt','legacy.salt.fixture']]) fs.copyFileSync(path.join(__dirname,'../test/fixtures',fixture),path.join(folder,file));
  const legacy = fs.readFileSync(path.join(folder,'vaultkey.vk'));
  const port = await freePort(), env = {...process.env};
  for (const key of ['ELECTRON_RUN_AS_NODE','PORTABLE_EXECUTABLE_DIR','PORTABLE_EXECUTABLE_FILE','PORTABLE_EXECUTABLE_APP_FILENAME']) delete env[key];
  const child = spawn(executable,[`--remote-debugging-port=${port}`,'--remote-debugging-address=127.0.0.1','--disable-gpu',`--user-data-dir=${path.join(root,'profilo')}`],{env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let log='', exited=false, exitCode, ws, rpcId=0;
  child.stdout.on('data',chunk=>{log=(log+chunk).slice(-12000);}); child.stderr.on('data',chunk=>{log=(log+chunk).slice(-12000);});
  const exit = new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>{exited=true;exitCode=code;resolve(code);});});
  const errors=[], requests=[], pending=new Map();
  const end = Date.now()+180000;
  try {
    let target;
    while(Date.now()<end && !target) {
      if(exited) throw new Error(`Portable terminata prima della finestra (${exitCode}). ${log}`);
      try { const response=await fetch(`http://127.0.0.1:${port}/json/list`); const list=await response.json(); target=list.find(item=>item.type==='page'&&item.url.startsWith('file:')&&item.webSocketDebuggerUrl); } catch { /* Attendi l'estrazione della portable. */ }
      if(!target) await delay(250);
    }
    assert.ok(target,'La portable non ha aperto la finestra entro il tempo massimo.');
    ws=new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',()=>reject(new Error('Connessione alla finestra portable fallita.')),{once:true});});
    ws.addEventListener('message',event=>{
      const message=JSON.parse(String(event.data));
      if(message.id){const p=pending.get(message.id);if(p){pending.delete(message.id);clearTimeout(p.timer);message.error?p.reject(new Error(message.error.message)):p.resolve(message.result);}}
      if(message.method==='Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
      if(message.method==='Runtime.consoleAPICalled'&&message.params.type==='error') errors.push('Errore console renderer');
      if(message.method==='Network.requestWillBeSent'&&/^https?:/.test(message.params.request.url)) requests.push(message.params.request.url);
    });
    function rpc(method,params={}){return new Promise((resolve,reject)=>{const id=++rpcId;const timer=setTimeout(()=>{pending.delete(id);reject(new Error(`Timeout CDP ${method}`));},15000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});}
    async function evaluate(expression){const r=await rpc('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result?.value;}
    async function wait(expression){while(Date.now()<end){if(exited)throw new Error(`Portable chiusa durante la prova (${exitCode})`);if(await evaluate(expression))return;await delay(100);}throw new Error(`Attesa scaduta: ${expression}`);}
    await rpc('Runtime.enable');await rpc('Network.enable');
    await wait(`window.vaultAPI && document.querySelector('#usb-select').selectedOptions[0]?.textContent.includes('Chiavetta di prova')`);
    assert.match(await evaluate(`document.querySelector('#usb-select').selectedOptions[0].textContent`),/vaultkey\.vk · presente/);
    assert.equal(await evaluate(`typeof window.require`),'undefined');
    const update=await evaluate(`window.vaultAPI.updateStatus()`);assert.equal(update.success,true);assert.equal(update.update.status,'disabled');assert.match(update.update.message,/portable/);
    await evaluate(`document.querySelector('#master-pwd').value='fixture-v1'; document.querySelector('#unlock-form').requestSubmit(); true`);
    await wait(`document.body.classList.contains('is-open')`);
    assert.deepEqual(fs.readFileSync(path.join(folder,'vaultkey.vk.v1.bak')),legacy);
    assert.equal(JSON.parse(fs.readFileSync(path.join(folder,'vaultkey.vk'),'utf8')).format,'VaultKey/2');
    await evaluate(`document.querySelector('[data-entry-id="legacy"]').click(); true`);
    await wait(`document.querySelector('#entry-name').value === 'Esempio v1'`);
    assert.equal(await evaluate(`document.querySelector('#entry-password').value`),' finta, "password" ');
    await evaluate(`document.querySelector('#btn-lock').click(); true`);await wait(`!document.body.classList.contains('is-open')`);
    const oldFile=fs.readFileSync(path.join(folder,'vaultkey.vk'));
    await evaluate(`document.querySelector('#btn-create-vault').click(); true`);await wait(`document.querySelector('#dialog').open`);
    assert.match(await evaluate(`document.querySelector('#dialog-body').textContent`),/non verrà sostituito né rinominato/);
    await evaluate(`document.querySelector('#new-password').value='master-portable-finta'; document.querySelector('#confirmation').value='master-portable-finta'; document.querySelector('#overwrite').value='SOVRASCRIVI'; document.querySelector('#dialog-ok').click(); true`);
    await wait(`document.body.classList.contains('is-open') && document.querySelector('#usb-select').selectedOptions[0].textContent.includes('cosmopass.vk · presente')`);
    assert.deepEqual(fs.readFileSync(path.join(folder,'vaultkey.vk')),oldFile);assert.ok(fs.existsSync(path.join(folder,'cosmopass.vk')));
    await evaluate(`document.querySelector('#btn-new-entry').click(); true`);await wait(`!document.querySelector('#detail-form').hidden`);
    await evaluate(`document.querySelector('#entry-name').value='Prova portable'; document.querySelector('#entry-password').value='Password finta!'; document.querySelector('#entry-url').value='google.com'; document.querySelector('#detail-form').requestSubmit(); true`);
    await wait(`document.querySelector('#toast-container').textContent.includes('Voce salvata')`);
    assert.equal(await evaluate(`document.querySelectorAll('#toast-container img').length`),0);
    assert.ok(fs.existsSync(path.join(folder,'cosmopass.vk.bak')));
    await evaluate(`document.querySelector('#btn-lock').click(); true`);await wait(`!document.body.classList.contains('is-open')`);
    assert.match(await evaluate(`document.querySelector('#usb-select').selectedOptions[0].textContent`),/cosmopass\.vk · presente/);
    await evaluate(`document.querySelector('#master-pwd').value='master-portable-finta';document.querySelector('#unlock-form').requestSubmit();true`);await wait(`document.body.classList.contains('is-open') && document.querySelector('#entries-list').textContent.includes('Prova portable')`);
    await evaluate(`document.querySelector('#entries-list .entry-item').click();true`);await wait(`document.querySelector('#entry-name').value === 'Prova portable'`);
    await wait(`document.querySelector('#detail-avatar img')?.naturalWidth > 0`);
    assert.equal(await evaluate(`document.querySelector('#detail-avatar img').getAttribute('src')`),'assets/services/google.svg');
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    await evaluate(`document.querySelector('#btn-lock').click();true`);await wait(`!document.body.classList.contains('is-open')`);
    await evaluate(`setTimeout(()=>window.vaultAPI.closeWindow(),100);true`);
    const code=await Promise.race([exit,delay(20000).then(()=>{throw new Error('Portable non terminata dopo la chiusura.');})]);assert.equal(code,0);
    const receipt={version,portable:name,platform:process.platform,arch:process.arch,sha256:createHash('sha256').update(fs.readFileSync(original)).digest('hex'),passed:['avvio EXE portable x64','cartella eseguibile proposta','apertura e migrazione v1','creazione v2 senza alterare legacy','salvataggio nella cartella portable','blocco e riapertura','icone locali','updater disattivato','nessuna richiesta HTTP dal renderer','chiusura senza errori'],limitation:'Cartella temporanea che simula la chiavetta; USB fisica e installer NSIS non provati interattivamente.'};
    fs.writeFileSync('dist/portable-smoke.json',JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt,null,2));
  } finally {
    if(ws)ws.close();
    if(!exited){try{execFileSync('taskkill',['/PID',String(child.pid),'/T','/F'],{stdio:'ignore',windowsHide:true});}catch{}}
    assert.equal(path.dirname(path.resolve(root)),path.resolve(os.tmpdir()));assert.ok(path.basename(root).startsWith('cosmopass-portable-'));
    fs.rmSync(root,{recursive:true,force:true,maxRetries:10,retryDelay:300});
  }
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
