import { analyzeCase, cases, model } from './engine.mjs';

const $ = (selector) => document.querySelector(selector);
const e = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const number = new Intl.NumberFormat('zh-TW');
const currency = (value) => `NT$${number.format(value)}`;
const riskText = { high: '高風險', medium: '中風險', low: '低風險' };
const decisions = { escalate: '轉交複核', verify: '聯繫確認', clear: '解除警示' };
const storageKey = 'kuan-qian-shao.review.v1';
const analysis = new Map(cases.map(c => [c.id, analyzeCase(c)]));
const priority = [...cases].sort((a, b) => analysis.get(b.id).score - analysis.get(a.id).score || a.time.localeCompare(b.time));
const state = { selected: priority[0]?.id, graph: 'map', ledgerScope: 'recipient', view: 'workbench', log: [] };

const shapes = {
  list: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16m3-11h6m-6 5h6"/>',
  search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.8 4.8"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2"/><path d="M7 3v4m10-4v4M4 10h16"/>',
  graph: '<circle cx="5" cy="6" r="2.2"/><circle cx="5" cy="18" r="2.2"/><circle cx="17" cy="12" r="3"/><path d="m7 7 7.2 3.6M7 17l7.2-3.6"/>',
  file: '<path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8Zm0 0v5h5M8 12h8m-8 4h6"/>',
  record: '<path d="M13 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-7m-7 3 1-4 7-7 2 2-7 7Z"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  shield: '<path d="M12 3 4 6v5.5c0 4.8 4.1 7.9 8 9.5 3.9-1.6 8-4.7 8-9.5V6ZM8.5 12l2.5 2.5 4.5-5"/>',
  inspect: '<path d="M3 12h4l3-7 4 14 3-9 2 2h2"/>',
  trend: '<path d="M3 18 9 12l4 3 8-10m-6 0h6v6"/>',
  fund: '<circle cx="12" cy="12" r="8.5"/><path d="M15 8.8h-4.2c-2.6 0-2.7 3.2 0 3.2h2.4c2.7 0 2.6 3.2 0 3.2H9m3-8.1V17"/>',
  out: '<path d="M4 19h13m-4-13h7v7m0-7L9 17"/>',
  user: '<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20v-1.2c0-3.5 3.1-5.4 7-5.4s7 1.9 7 5.4V20"/>',
  users: '<circle cx="9" cy="8" r="3.4"/><path d="M3 19v-.6c0-3.3 2.6-5.4 6-5.4s6 2.1 6 5.4v.6m-.3-13.7a3.3 3.3 0 0 1 0 6.4m2 2c2.5.5 4 2.2 4 4.5V19"/>',
  bank: '<path d="m3 9 9-6 9 6ZM4 20h16M7 11v6m5-6v6m5-6v6"/>',
  wallet: '<path d="M18.5 7V5a1.5 1.5 0 0 0-1.8-1.5l-11 2A2 2 0 0 0 4 7.5v11A1.5 1.5 0 0 0 5.5 20H20V7H6m14 5h-5v4h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5v6l4 2"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5Zm-9 9 9 5 9-5m-18 4 9 5 9-5"/>',
  history: '<path d="M4 11a8 8 0 1 1 2 7m-2-7V5m0 6h6m2-4v5l3 2"/>'
};
function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="ico" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes[name] || ''}</svg>`;
}
function pill(level) {
  return `<span class="pill ${level}"><i></i>${riskText[level]}</span>`;
}
function loadLog() {
  try {
    const decode = raw => {
      try { return JSON.parse(raw); } catch { return null; }
    };
    const legacy = decode(localStorage.getItem(storageKey));
    const records = Array.isArray(legacy) ? [...legacy] : [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(storageKey + '.')) records.push(decode(localStorage.getItem(key)));
    }
    return records.filter(r => r && analysis.has(r.caseId) && Object.hasOwn(decisions, r.kind) &&
      typeof r.note === 'string' && Number.isFinite(Date.parse(r.at))).sort((a,b) => Date.parse(b.at) - Date.parse(a.at));
  } catch { return []; }
}
function latest(id) { return state.log.find(r => r.caseId === id); }
let toastTimer;
function toast(message) {
  $('#toast').textContent = message;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('#toast').hidden = true; }, 4200);
}
function stamp(at) {
  return new Intl.DateTimeFormat('zh-TW', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    hour12: false, timeZone: 'Asia/Taipei'
  }).format(new Date(at));
}
function matches(c) {
  const query = $('#case-search').value.trim().toLocaleLowerCase();
  const risk = $('#queue-risk').value;
  const status = $('#queue-status').value;
  return [c.id, c.customer, c.recipient, c.purpose].join(' ').toLocaleLowerCase().includes(query) &&
    (risk === 'all' || risk === analysis.get(c.id).level) &&
    (status === 'all' || (status === 'done') === Boolean(latest(c.id)));
}
function renderQueue() {
  const visible = priority.filter(matches);
  if (!visible.some(c => c.id === state.selected)) {
    state.selected = visible[0]?.id;
    state.graph = 'map';
    state.ledgerScope = 'recipient';
  }
  $('#queue-count').textContent = `${visible.length} 件`;
  $('#case-list').innerHTML = visible.length ? visible.map(c => {
    const info = analysis.get(c.id);
    return `<button class="case-row" data-case-id="${e(c.id)}" aria-pressed="${c.id === state.selected}">
      <span class="case-top"><span class="case-id">${e(c.id)}</span>${pill(info.level)}</span>
      <span class="case-bottom"><strong>${e(c.purpose)}</strong><span class="amount">${currency(c.amount)}</span></span>
      <span class="case-context"><span>${e(c.customer)} · ${e(c.time)}</span><span>${latest(c.id) ? e(decisions[latest(c.id).kind]) : '待審查'}</span></span>
    </button>`;
  }).join('') : `<div class="empty"><h3>沒有符合的案件</h3><button type="button" class="btn secondary" id="clear-filters">清除篩選</button></div>`;
}
function resetFilters() {
  $('#case-search').value = '';
  $('#queue-risk').value = 'all';
  $('#queue-status').value = 'all';
}
function renderWorkbench() {
  renderQueue();
  renderDetails();
}
function selectedCase() { return cases.find(c => c.id === state.selected); }
function facts(c) {
  return [['付款方', c.customer], ['入帳方', c.recipient], ['用途', c.purpose]].map(([label, value]) =>
    `<span class="fact"><span>${label}</span><b>${e(value)}</b></span>`).join('');
}
function renderDetails() {
  const c = selectedCase(), target = $('#case-detail');
  if (!c) {
    target.innerHTML = '<div class="panel empty"><h2>沒有可檢視的案件</h2><p>調整左側篩選條件以顯示案件。</p></div>';
    return;
  }
  const a = analysis.get(c.id);
  target.innerHTML = `<article class="panel case-sheet" aria-label="${e(c.id)} 交易摘要">
    <div class="detail-top"><div class="detail-meta">${icon('file')}<h2 class="case-id">${e(c.id)}</h2><span class="meta-state">${latest(c.id) ? e(decisions[latest(c.id).kind]) : '待審查'}</span></div>
      <button class="btn primary" id="open-decision">${icon('record')}記錄審查決定</button></div>
    <div class="detail-summary"><div><span class="amount-label">待轉帳金額 <span class="amount-time">· ${e(c.time)}</span></span>
      <div class="main-amount"><small>NT$</small>${number.format(c.amount)}</div><div class="facts">${facts(c)}</div></div>
      <div class="score-box ${a.level}"><div class="score-label">審查分數</div><div class="score-line"><strong>${a.score}</strong><small>/ 100</small></div>${pill(a.level)}</div></div>
    <section class="network-panel" aria-label="交易關聯與明細">
      <div class="graph-head"><div class="graph-title">${icon('graph')}<h3 id="graph-caption">${state.graph === 'map' ? '交易關聯圖' : '交易明細'}</h3></div>
        <div class="chart-switch" role="group" aria-label="交易證據檢視方式"><button id="graph-map" data-graph="map" aria-pressed="${state.graph === 'map'}">關聯圖</button><button id="graph-table" data-graph="ledger" aria-pressed="${state.graph === 'ledger'}">交易明細</button></div></div>
      <div id="graph-body"></div>
    </section></article>
    <section id="evidence" class="panel evidence-panel" aria-labelledby="evidence-title">
      <div class="evidence-head"><div class="section-heading"><span>${icon('inspect')}</span><h2 id="evidence-title">風險訊號</h2></div><small>${a.signals.length} 項觀察</small></div>
      <p class="evidence-summary">${e(a.summary)}</p><div class="signal-list">${a.signals.map((s,i) =>
      `<div class="signal ${s.severity}"><span class="signal-mark">${icon(['user','trend','users','out'][i] || 'inspect')}</span><div><strong>${e(s.label)}</strong><p>${e(s.detail)}</p></div></div>`).join('')}</div>
      <div class="recommendation">${icon('shield')}<span><b>處置建議</b> ${e(a.recommendation)}</span></div>
    </section>`;
  renderGraph();
}

const mobileChart = window.matchMedia('(max-width: 600px)');
const graphColors = { proposed: '#ffac83', historical: '#adbfcb', source: '#b8dece', target: '#ffb38e' };
function nodeIcon(node) {
  if (node.role === 'target') return 'bank';
  if (node.role === 'outlet') return 'wallet';
  return node.role === 'sender' && node.id.includes('rest') ? 'users' : 'user';
}
function makeGraph(net) {
  const compact = mobileChart.matches;
  const inputs = net.nodes.filter(n => n.role === 'source' || n.role === 'sender');
  const positions = new Map();
  inputs.forEach((n, i) => {
    const x = inputs.length > 1 ? 48 + i * 240 / (inputs.length - 1) : 168;
    positions.set(n.id, compact ? { x, y: 25 } : { x: 20, y: inputs.length > 1 ? 31 + i * 130 / (inputs.length - 1) : 96 });
  });
  for (const n of net.nodes) {
    if (n.role === 'target') positions.set(n.id, compact ? {x:168,y:116} : {x:403,y:96});
    if (n.role === 'outlet') positions.set(n.id, compact ? {x:168,y:199} : {x:651,y:96});
  }
  const edgeLabels = [];
  const paths = net.edges.map(edge => {
    const from = positions.get(edge.from), to = positions.get(edge.to);
    const isCurrent = edge.kind === 'proposed', outgoing = edge.kind === 'outgoing';
    const tone = isCurrent ? 'proposed' : 'historical';
    let d, lx, ly;
    if (compact) {
      const startY = from.y + (outgoing ? 18 : 13), endY = to.y - (outgoing ? 20 : 22);
      const middleY = (startY + endY) / 2;
      const dx = outgoing ? 0 : Math.sign(from.x - to.x) * 14;
      d = `M${from.x} ${startY} C${from.x} ${middleY+7} ${to.x+2*dx} ${middleY+7} ${to.x+dx} ${endY+Math.abs(dx)/4}`;
      lx = outgoing ? from.x - 40 : from.x; ly = startY + (outgoing ? 20 : 21);
    } else if (outgoing) {
      d = `M${from.x+35} ${from.y} H${to.x-27}`; lx = (from.x+to.x)/2; ly = from.y-11;
    } else {
      const startX = from.x + 148;
      const dy = Math.sign(from.y - to.y) * 14;
      d = `M${startX} ${from.y} H238 C310 ${from.y} 308 ${to.y+dy} ${to.x-36+Math.abs(dy)*.22} ${to.y+dy}`;
      lx = startX + 46; ly = from.y - 9;
    }
    edgeLabels.push(`<text x="${lx}" y="${ly}" text-anchor="middle" font-size="${compact?11:13}" font-weight="600" fill="${graphColors[tone]}" stroke="#192f43" stroke-width="4" paint-order="stroke">${e(edge.label)}</text>`);
    return `<path d="${d}" fill="none" stroke="${graphColors[tone]}" stroke-width="${isCurrent ? 2.3 : 1.6}" ${isCurrent ? '' : 'stroke-dasharray="5 4"'} marker-end="url(#arrow-${tone})"/>`;
  }).join('');
  const nodes = net.nodes.map(n => {
    const {x, y} = positions.get(n.id);
    const incoming = n.role === 'source' || n.role === 'sender';
    const accent = n.role === 'target' ? graphColors.target : n.role === 'source' ? graphColors.source : '#deeaed';
    const role = {source:'本次付款人', target:'本次收款戶', sender:'歷史匯入', outlet:'歷史轉出'}[n.role];
    const symbol = `<svg x="-9" y="-9" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="${accent}" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">${shapes[nodeIcon(n)]}</svg>`;
    if (!compact && incoming) return `<g transform="translate(${x} ${y})"><rect y="-21" width="148" height="42" rx="7" fill="#233e50" stroke="${n.role==='source'?'#79ac9c':'#536a79'}"/><g transform="translate(20 0)">${symbol}</g><text x="39" y="-3" fill="${accent}" font-size="14" font-weight="650">${e(n.label)}</text><text x="39" y="12" fill="#b6c9d1" font-size="10.5">${role}</text></g>`;
    const radius = compact ? (n.role==='target'?19:13) : (n.role==='target'?26:20);
    const cx = compact && !incoming ? 29 : 0;
    const textY = compact ? (incoming?-17:-1) : radius + 21;
    return `<g transform="translate(${x} ${y})">${n.role==='target'?`<circle r="${radius+5}" fill="none" stroke="#be8063" stroke-opacity=".55"/>`:''}
      <circle r="${radius}" fill="${n.role==='target'?'#563e35':'#2a4656'}" stroke="${accent}" stroke-width="${n.role==='target'?1.8:1}"/>${symbol}
      <text x="${cx}" y="${textY}" fill="${accent}" font-weight="660" font-size="${compact?12:15}" text-anchor="${cx?'start':'middle'}">${e(n.label)}</text>
      ${(!compact || !incoming)?`<text x="${cx}" y="${textY+15}" fill="#b8cbd3" font-size="${compact?10:11}" text-anchor="${cx?'start':'middle'}">${role}</text>`:''}</g>`;
  }).join('');
  return `<svg id="network-graph" class="net-svg" role="img" aria-label="資金流向圖，可切換交易明細檢視每筆金流" viewBox="${compact?'0 -6 340 228':'0 0 730 193'}">
    <defs>${['proposed','historical'].map(t => `<marker id="arrow-${t}" markerWidth="6" markerHeight="6" refX="5.4" refY="3" orient="auto"><path d="M0 0 6 3 0 6z" fill="${graphColors[t]}"/></marker>`).join('')}</defs>${paths}${edgeLabels.join('')}${nodes}</svg>`;
}
function renderGraph() {
  const c = selectedCase(), body = $('#graph-body');
  if (!c || !body) return;
  const data = analysis.get(c.id);
  const ledger = state.graph === 'ledger';
  $('#graph-caption').textContent = ledger ? '交易明細' : '交易關聯圖';
  for (const btn of document.querySelectorAll('[data-graph]')) btn.setAttribute('aria-pressed', String(btn.dataset.graph === state.graph));
  if (ledger) {
    const payer = state.ledgerScope === 'payer';
    const rows = payer ? data.payerLedger : data.ledger;
    const labels = {proposed:'本次待轉帳', incoming:'歷史匯入', outgoing:'歷史轉出', 'payer-outgoing':'付款人轉出'};
    body.innerHTML = `<div class="ledger">
      <div class="ledger-head"><div class="ledger-scopes" role="group" aria-label="選擇交易明細範圍">
      <button id="recipient-history" data-scope="recipient" aria-pressed="${!payer}">收款戶近 24 小時</button>
      <button id="payer-history" data-scope="payer" aria-pressed="${payer}">付款人近 30 天</button></div><small>${rows.length} 筆</small></div>
      ${payer ? `<p class="baseline-note">${e(data.signals[1].detail)}</p>` : ''}
      <div class="ledger-scroll" tabindex="0" role="region" aria-label="可捲動的交易明細"><table><caption class="sr-only">${payer?'付款人近 30 天轉出':'本次申請及收款戶近 24 小時'}的模擬交易明細，由新至舊排序</caption><thead><tr><th>時間</th><th>類別</th><th>轉出戶</th><th>收款戶</th><th>金額</th></tr></thead><tbody>${rows.map(r => `<tr class="${r.kind==='proposed'?'proposed':''}"><td>${e(r.time.slice(5))}</td><td>${e(labels[r.kind])}</td><td>${e(r.from)}</td><td>${e(r.to)}</td><td>${currency(r.amount)}</td></tr>`).join('')}</tbody></table></div></div>`;
  } else {
    body.innerHTML = `<div class="plot">${makeGraph(data.network)}</div><div class="graph-footer"><div class="legend"><span><i></i>本次待轉帳</span><span><i></i>歷史交易</span></div><span>收款戶近 24 小時金流</span></div>`;
  }
}


function renderHistory() {
  const panel = $('#history-panel');
  panel.className = 'panel history-panel';
  panel.innerHTML = `<div class="history-head">${icon('history')}<h2 class="block-title">處置明細</h2><span class="count">${state.log.length} 筆</span></div>` + (state.log.length ?
    `<div class="history-table-wrap"><table class="history-table"><thead><tr><th>紀錄時間（臺灣）</th><th>案件</th><th>處置</th><th>備註</th></tr></thead><tbody>
    ${state.log.map(r => `<tr><td class="history-time">${e(stamp(r.at))}</td><td><button class="case-link" data-return-case="${e(r.caseId)}">${e(r.caseId)}</button></td><td>${e(decisions[r.kind])}</td><td>${e(r.note || '—')}</td></tr>`).join('')}</tbody></table></div>` :
    '<div class="empty"><h3>尚無審查紀錄</h3><p>在工作台選擇案件並記錄審查決定後，即可在這裡查看。</p><button data-view="workbench" class="btn secondary">前往審查工作台</button></div>');
}
function setView(view) {
  state.view = view;
  const history = view === 'history';
  $('#workspace').hidden = history;
  $('#history-panel').hidden = !history;
  $('#page-title').textContent = history ? '審查紀錄' : '交易審查工作台';
  $('#page-subtitle').textContent = history ? '依時間回查本機儲存的處置與備註。' : '檢視轉帳前的資金關聯與風險訊號，記錄每筆人工審查決定。';
  document.title = `款前哨 ｜ ${$('#page-title').textContent}`;
  for (const b of document.querySelectorAll('nav [data-view]')) {
    if (b.dataset.view === view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  if (history) renderHistory(); else renderWorkbench();
}
function navigate(view) {
  if (window.location.hash === `#${view}`) setView(view);
  else window.location.hash = view;
}
function openDecision() {
  const c = selectedCase();
  if (!c) return;
  const a = analysis.get(c.id);
  $('#decision-form').reset();
  $('#decision-context').textContent = `${c.id} · ${c.purpose} · ${currency(c.amount)}`;
  $('#decision-guidance').textContent = a.recommendation;
  $('#decision-dialog').dataset.caseId = c.id;
  $('#decision-dialog').showModal();
  $('#decision-kind').focus();
}
function saveDecision(event) {
  event.preventDefault();
  const kind = $('#decision-kind').value, caseId = $('#decision-dialog').dataset.caseId;
  if (!Object.hasOwn(decisions, kind) || !analysis.has(caseId)) return;
  const record = {caseId, kind, note: $('#decision-note').value.trim(), at: new Date().toISOString()};
  try {
    const randomId = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16).padStart(8,'0')).join('');
    localStorage.setItem(storageKey + '.' + randomId, JSON.stringify(record));
  } catch {
    $('#decision-error').textContent = '瀏覽器目前無法儲存紀錄。請開啟本機儲存空間後重試。';
    return;
  }
  state.log = loadLog();
  $('#decision-dialog').close();
  renderWorkbench();
  $('#open-decision')?.focus({preventScroll:true});
  toast(`${caseId} 已記錄「${decisions[kind]}」`);
}
function chooseCase(id) {
  state.selected = id;
  state.graph = 'map';
  state.ledgerScope = 'recipient';
  renderWorkbench();
}
$('#model-info').innerHTML = `${icon('info')}<span>模型說明</span>`;
$('#model-info').setAttribute('aria-label','模型說明');
$('#calendar-icon').innerHTML = icon('calendar');
$('#queue-icon').innerHTML = icon('list');
$('#search-icon').innerHTML = icon('search');
for (const b of document.querySelectorAll('.icon-button.dialog-close')) b.innerHTML = icon('close');
document.querySelector('#model-dialog .dialog-help').insertAdjacentHTML('beforebegin',
  `<h3>模擬測試</h3><p>使用 ${number.format(model.trainingSize)} 個模擬案例訓練，另以 ${number.format(model.testSize)} 個同來源模擬案例測試。高優先門檻為 70 分，精確率 ${(model.holdout.precision*100).toFixed(1)}%，召回率 ${(model.holdout.recall*100).toFixed(1)}%。此結果僅反映模擬情境。</p>`);
$('#decision-context').insertAdjacentHTML('afterend','<p class="decision-guidance" id="decision-guidance"></p>');
$('#decision-form .dialog-bottom').insertAdjacentHTML('beforebegin','<p class="form-error" role="alert" id="decision-error"></p>');
$('#decision-dialog').addEventListener('close', () => { $('#decision-error').textContent = ''; });
$('#decision-form').addEventListener('submit',saveDecision);
document.addEventListener('click', event => {
  const b = event.target.closest('button');
  if (!b) return;
  if (b.dataset.view) { navigate(b.dataset.view); return; }
  if (b.id === 'model-info') { $('#model-dialog').showModal(); return; }
  if (b.matches('.dialog-close')) { b.closest('dialog').close(); return; }
  if (b.id === 'open-decision') { openDecision(); return; }
  if (b.dataset.caseId) {
    chooseCase(b.dataset.caseId);
    const active = document.querySelector(`[data-case-id="${CSS.escape(state.selected)}"]`);
    active?.focus({preventScroll:true});
    $('#announcement').textContent = `已選取 ${state.selected}`;
    return;
  }
  if (b.dataset.graph) {
    state.graph = b.dataset.graph;
    if (state.graph === 'map') state.ledgerScope = 'recipient';
    renderGraph();
    return;
  }
  if (b.dataset.scope) {
    state.ledgerScope = b.dataset.scope;
    renderGraph();
    document.querySelector(`[data-scope="${state.ledgerScope}"]`)?.focus({preventScroll:true});
    return;
  }
  if (b.id === 'clear-filters') { resetFilters(); renderWorkbench(); $('#case-search').focus(); return; }
  if (b.dataset.returnCase) {
    resetFilters();
    state.selected = b.dataset.returnCase; state.graph = 'map';
    navigate('workbench');
    return;
  }
});
$('#case-search').addEventListener('input', renderWorkbench);
$('#queue-risk').addEventListener('change', renderWorkbench);
$('#queue-status').addEventListener('change', renderWorkbench);
mobileChart.addEventListener('change', renderGraph);
window.addEventListener('hashchange', () => setView(location.hash === '#history' ? 'history' : 'workbench'));
window.addEventListener('storage', event => {
  if (event.key === storageKey || event.key?.startsWith(storageKey + '.') || event.key === null) {
    state.log = loadLog();
    setView(state.view);
  }
});
state.log = loadLog();
setView(location.hash === '#history' ? 'history' : 'workbench');
