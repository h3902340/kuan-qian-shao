import { model } from './model.mjs';
export { cases } from './synthetic.mjs';
export { model };

const DAY = 24 * 60;
const money = value => 'NT$' + Math.round(value).toLocaleString('en-US');
const sum = rows => rows.reduce((total, row) => total + row.amount, 0);
export const featureNames = ['newPayee', 'logAmountRatio', 'logSenderCount', 'rapidShare', 'fanInRapidInteraction'];

export function observe(c) {
  const recent = (rows, minutes) => rows.filter(row => row.minutesBefore > 0 && row.minutesBefore <= minutes);
  const customerRows = recent(c.customerHistory, 30 * DAY);
  const recipientRows = recent(c.recipientHistory, DAY);
  const received = recipientRows.filter(row => row.direction === 'in');
  const sent = recipientRows.filter(row => row.direction === 'out');
  const amounts = customerRows.map(row => row.amount).sort((a, b) => a - b);
  const middle = Math.floor(amounts.length / 2);
  const median = amounts.length ? (amounts[middle] + amounts[Math.floor((amounts.length - 1) / 2)]) / 2 : null;
  // Count each outgoing transfer once, even if multiple receipts precede it.
  const rapid = sent.filter(row => received.some(prior => {
    const elapsed = prior.minutesBefore - row.minutesBefore;
    return elapsed > 0 && elapsed <= 30;
  }));
  const senderTotals = new Map();
  for (const row of received) {
    senderTotals.set(row.counterparty, (senderTotals.get(row.counterparty) ?? 0) + row.amount);
  }
  const inbound = sum(received);
  const known = customerRows.some(row => row.recipient === c.recipient);
  return {
    median, ratio: median > 0 ? c.amount / median : null,
    historyCount: customerRows.length, known, senderCount: senderTotals.size,
    inbound, rapidOut: sum(rapid), rapidShare: inbound ? sum(rapid) / inbound : 0,
    customerRows, received, sent, senderTotals,
  };
}

export function featureVector(f) {
  const volume = Math.min(1.5, Math.log2(1 + f.senderCount) / 4);
  const rapid = Math.min(1, f.rapidShare);
  return [
    f.historyCount && !f.known ? 1 : 0,
    Math.max(-0.5, Math.min(1.5, Math.log2(Math.max(0.25, f.ratio ?? 1)) / 4)),
    volume, rapid, volume * rapid,
  ];
}

export function predict(features, fitted = model) {
  const linear = features.reduce((value, feature, i) => value + feature * fitted.weights[i], fitted.intercept);
  return 1 / (1 + Math.exp(-linear));
}

function observationGraph(c, f) {
  const nodes = [
    { id: 'source', label: c.customer, role: 'source' },
    { id: 'target', label: c.recipient, role: 'target' },
  ];
  const edges = [];
  function addEdge(from, to, amount, kind) { edges.push({ from, to, label: money(amount), amount, kind }); }
  addEdge('source', 'target', c.amount, 'proposed');
  // The largest individual sender is shown; all remaining senders share one node.
  const senders = [...f.senderTotals.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (senders.length) {
    nodes.push({ id: 'sender-1', role: 'sender', label: senders[0][0] });
    addEdge('sender-1', 'target', senders[0][1], 'incoming');
  }
  if (senders.length > 1) {
    const rest = senders.slice(1);
    const label = rest.length === 1 ? rest[0][0] : '其他 ' + rest.length + ' 戶';
    nodes.push({ id: 'sender-rest', role: 'sender', label });
    addEdge('sender-rest', 'target', rest.reduce((total, [, value]) => total + value, 0), 'incoming');
  }
  if (f.sent.length) {
    const outlets = new Set(f.sent.map(row => row.counterparty));
    nodes.push({ id: 'outlet', role: 'outlet', label: outlets.size === 1 ? f.sent[0].counterparty : '轉出 ' + outlets.size + ' 戶' });
    addEdge('target', 'outlet', sum(f.sent), 'outgoing');
  }
  return { nodes, edges };
}

function transactionLedgers(c, f) {
  // Use UTC arithmetic on the simulated wall time; no dependency on the viewer's timezone.
  const wall = Date.parse(c.date + 'T' + c.time + ':00Z');
  const clock = minutes => new Date(wall - minutes * 60000).toISOString().slice(0, 16).replace('T', ' ');
  const history = [
    ...f.received.map(row => ({ ...row, from: row.counterparty, to: c.recipient, kind: 'incoming' })),
    ...f.sent.map(row => ({ ...row, from: c.recipient, to: row.counterparty, kind: 'outgoing' })),
  ].sort((a, b) => a.minutesBefore - b.minutesBefore);
  const ledger = [
    { from: c.customer, to: c.recipient, amount: c.amount, time: clock(0), kind: 'proposed' },
    ...history.map(({ from, to, amount, minutesBefore, kind }) => ({ from, to, amount, time: clock(minutesBefore), kind })),
  ];
  const payerLedger = [...f.customerRows]
    .sort((a, b) => a.minutesBefore - b.minutesBefore)
    .map(row => ({
      from: c.customer, to: row.recipient, amount: row.amount, time: clock(row.minutesBefore), kind: 'payer-outgoing',
    }));
  return { ledger, payerLedger };
}

const recommendations = {
  high: '建議暫緩本筆轉帳，依行內流程由專員聯繫本人，核對交易目的與收款對象。',
  medium: '建議由專員確認付款用途與雙方關係，依查核結果決定後續處置。',
  low: '建議依一般流程覆核，如另有疑點，可補充查證並留下紀錄。',
};

export function analyzeCase(c) {
  const f = observe(c);
  const score = Math.round(100 * predict(featureVector(f)));
  const level = score >= model.highThreshold ? 'high' : score >= model.mediumThreshold ? 'medium' : 'low';
  const share = Math.round(f.rapidShare * 100);
  const established = f.known ? '已有往來紀錄' : '未見往來紀錄';
  const signals = [
    { label: f.known ? '既有收款對象' : '近 30 天無往來',
      detail: '付款人近 30 天共 ' + f.historyCount + ' 筆轉出，與本收款戶' + established + '。',
      severity: f.known || !f.historyCount ? 'low' : 'medium' },
    { label: '轉帳金額基準',
      detail: f.median ? '近 30 天轉出中位數 ' + money(f.median) + '，本筆為 ' + f.ratio.toFixed(1) + ' 倍。' : '近 30 天無可比較的轉出金額。',
      severity: f.ratio >= 4 ? 'high' : f.ratio >= 2 ? 'medium' : 'low' },
    { label: '收款來源戶數',
      detail: '收款戶近 24 小時收到 ' + f.senderCount + ' 個不同來源匯入，合計 ' + money(f.inbound) + '。',
      severity: f.senderCount >= 5 ? 'medium' : 'low' },
    { label: '短時間資金轉出',
      detail: f.inbound ? '收款後 30 分鐘內觀察到的轉出合計 ' + money(f.rapidOut) + '，相當於近 24 小時入帳額的 ' + share + '%。' : '收款戶近 24 小時沒有入帳紀錄，無法比較短時間轉出占比。',
      severity: f.rapidShare >= 0.6 ? 'high' : f.rapidShare >= 0.25 ? 'medium' : 'low' },
  ];
  let summary;
  if (f.senderCount >= 5 && f.rapidShare >= 0.5) {
    summary = '收款戶近 24 小時收到 ' + f.senderCount + ' 戶匯款，且短時間轉出額達入帳額的 ' + share + '%。';
  } else if (f.known && f.senderCount >= 5 && f.rapidShare < 0.1) {
    summary = '這是既有收款戶。近 24 小時雖有 ' + f.senderCount + ' 戶匯入，短時間轉出額僅占入帳額的 ' + share + '%。';
  } else if (f.ratio !== null) {
    summary = '付款人與此收款戶近 30 天' + established + '，本筆金額為平日轉出中位數的 ' + f.ratio.toFixed(1) + ' 倍。';
  } else {
    summary = '付款人缺乏近期金額基準，可參考收款戶往來紀錄。';
  }
  return { score, level, signals, summary, recommendation: recommendations[level], network: observationGraph(c, f), ...transactionLedgers(c, f) };
}
