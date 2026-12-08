// 研究工作台前端发布版（修复版）
// 修复点：
//  1) 对象 URL 泄漏：同一时刻至多保留一份下载对象；替换前先回收旧的；
//     关闭导出窗、切换项目/参与者、撤回许可时立即回收全部存活对象。
//  2) 撤回竞态：准备期间许可版本变化（撤回/切换）时，丢弃迟到的旧响应，
//     不生成新对象、不触发下载；撤回后旧下载链接全部失效。
const el = id => document.getElementById(id);
el('app').innerHTML = `<h1>研究工作台</h1><label>项目 <select id=project><option>研究甲</option><option>研究乙</option><option>研究甲（仅查看）</option></select></label>
 <label>参与者 <select id=person><option>R17</option><option>R28</option></select></label>
 <section id=status>
 <p>预约状态：<output id=st-booking></output></p>
 <p>参加状态：<output id=st-attend></output></p>
 <p>笔记保留：<output id=st-retain></output></p>
 <p>导出许可：<output id=st-export></output></p>
 </section>
 <button id=open>打开导出窗</button><button id=revoke>撤回 R17 导出许可</button>
 <section id=panel hidden><button id=make>下载笔记</button><button id=prepare>重新准备当前文件</button>
 <button id=close>关闭导出窗</button></section>
 <output id=result></output>`;
let withdrawn = false, version = 0, blobUrl = null;
const person = () => el('person').value;
const roles = { '研究甲': 'alpha', '研究乙': 'beta', '研究甲（仅查看）': 'alpha-reader' };
const matches = id => id === 'R17' ? el('project').value !== '研究乙' : el('project').value === '研究乙';
const allowed = id => (id !== 'R17' || !withdrawn) && el('project').value !== '研究甲（仅查看）';
async function login() {
  const response = await fetch('/sample-session', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: roles[el('project').value] })
  });
  if (!response.ok) throw Error('无法建立样例会话');
  await response.json();
  el('project').dataset.session = el('project').value;
}
// 回收当前下载对象：回收后旧链接立即失效，存活对象字节归零。
function reset() {
  if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
}
function show() {
  const id = person(), ok = matches(id);
  el('st-booking').textContent = ok ? '已确认' : '非本项目';
  el('st-attend').textContent = ok ? '已参加' : '非本项目';
  el('st-retain').textContent = ok ? '已保留' : '非本项目';
  el('st-export').textContent = ok
    ? (allowed(id) ? '已许可' : withdrawn ? '许可已撤回' : '当前账号无导出权限')
    : '非本项目';
}
function status(s) { el('result').textContent = s; }
el('open').onclick = () => {
  const id = person();
  if (!matches(id)) { status('非本项目'); return; }
  el('panel').hidden = false; status('导出窗已打开');
};
function switchContext() { el('panel').hidden = true; version += 1; reset(); show(); }
el('project').onchange = async () => { switchContext(); el('open').disabled = true; try { await login(); } finally { el('open').disabled = false; } };
el('person').onchange = switchContext;
// 关闭导出窗即释放下载对象：关窗后浏览器不再占用任何导出字节。
el('close').onclick = () => { el('panel').hidden = true; reset(); status('导出窗已关闭'); };
el('revoke').onclick = async () => {
  const response = await fetch('/withdraw', { method: 'POST' });
  if (!response.ok) { status('无权撤回'); return; }
  // 撤回立即生效：版本号失效化在途准备，回收存活对象，旧链接全部作废。
  withdrawn = true; version += 1; reset(); show();
  status('R17 导出许可已撤回');
};
async function download(force) {
  const id = person();
  if (!matches(id)) { status('非本项目'); return; }
  if (!allowed(id)) { status(el('st-export').textContent); return; }
  const epoch = version; status('正在准备 ' + id);
  if (!blobUrl || force) {
    const response = await fetch(id === 'R17' ? '/notes.txt' : '/r28.txt');
    if (!response.ok) { status('服务拒绝导出'); return; }
    const file = await response.blob();
    if (epoch !== version || withdrawn) { status('准备期间许可已变化，本次结果已丢弃'); return; }
    if (blobUrl) reset();
    blobUrl = URL.createObjectURL(file);
  }
  const a = document.createElement('a'); a.href = blobUrl; a.download = id + '.txt'; a.click(); status(id + ' 已生成');
}
el('make').onclick = () => download(false); el('prepare').onclick = () => download(true);
await login(); show(); el('project').dataset.ready = 'yes';
