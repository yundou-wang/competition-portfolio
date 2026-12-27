export function authorize(bridge,main,sync){
 const linked=bridge.connected()
 sync.textContent=linked?'已授权':'设备授权'
 main.className='access linksetup'
 main.innerHTML='<h1>私人同步</h1><p id="summary"></p><form id="pair"><label>竞赛私人启用文件（已有时选用）<input type="file" accept=".yunapp" id="activation"></label><div id="first"><label>专用令牌<input type="password" id="pat" autocomplete="off" spellcheck="false" placeholder="github_pat_…" required></label><p><a target="_blank" rel="noopener noreferrer" href="https://github.com/settings/personal-access-tokens/new?name=YUN-Competition-Sync&expires_in=365&contents=write">在 GitHub 生成专用令牌 ↗</a>。仅选择 competition-portfolio-data，Contents 设为 Read and write。</p></div><label>独立同步密码<input type="password" id="phrase" required minlength="12" maxlength="128" autocomplete="new-password" placeholder="首次设置至少 12 位，请妥善保管"></label><label id="repeat">确认同步密码<input type="password" id="confirm" required autocomplete="new-password"></label><label class="remember"><input id="keep" checked type="checkbox">在此设备记住授权（共用设备请取消）</label><p>请保留同步密码。更换令牌后仍需用它解密原有材料。</p><button class="primary">连接私有仓库</button></form><p id="problem" role="alert"></p><div id="finish" hidden><a class="btn" download="竞赛管理私人启用.yunapp" id="export">保存私人启用文件</a><p>在另一端选择此文件并输入同步密码即可。文件包含加密授权，请勿分享。</p><button class="primary" id="done">返回竞赛目录</button></div><button class="danger" id="forget">解除此设备授权</button>'
 const $=id=>main.querySelector('#'+id)
 $('summary').textContent=bridge.error()||(linked?'已连接。可在此更换授权或解除这台设备的连接。':'首次连接填写专用令牌并设置同步密码。另一端可直接使用启用文件。临时授权仅在本页的「管理项目」内查看。')
 $('forget').hidden=!linked
 $('forget').onclick=async()=>{if($('forget').textContent==='解除此设备授权'){$('forget').textContent='再次点击解除，云端文件会保留';return}try{await bridge.forget()}catch(e){$('problem').textContent=e.message}}
 $('activation').onchange=()=>{
  const file=!!$('activation').files[0]
  $('first').hidden=$('repeat').hidden=file
  $('confirm').required=$('pat').required=!file
 }
 $('pair').onsubmit=async e=>{
  e.preventDefault()
  const pass=$('phrase').value,file=$('activation').files[0]
  if(!file&&pass!==$('confirm').value){$('problem').textContent='两次同步密码不一致。';return}
  $('pair').inert=true;$('forget').disabled=true;sync.textContent='正在验证';$('problem').textContent=''
  try{
   await bridge.connect($('pat').value,pass,file,$('keep').checked)
   $('pair').reset();$('pair').hidden=true;$('forget').hidden=true
   $('summary').textContent='已连接，私人项目仅在授权设备上显示。';sync.textContent='已同步'
   $('export').href=await bridge.pack(pass);$('finish').hidden=false;$('done').onclick=bridge.close
  }catch(e){$('problem').textContent=e.message;sync.textContent='未完成连接'}
  finally{$('pair').inert=false;$('forget').disabled=false}
 }
}
