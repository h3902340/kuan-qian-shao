// All amounts, identifiers, and ledger entries are invented demonstration data.
export function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// The submitted transfer is pending. Both histories contain earlier events only.
export function makeCase(spec, random) {
  const { id, time, customer, recipient, purpose, amount, median, known, senders, quickShare } = spec;
  const account = n => '匯款戶 S' + String(n + 1).padStart(2, '0');
  const baselineMultipliers = [0.6, 0.82, 0.91, 1, 1.12, 1.2, 1.45];
  const customerHistory = baselineMultipliers.map((ratio, index) => ({
    minutesBefore: (3 + index * 4) * 24 * 60,
    recipient: known && index % 2 === 0 ? recipient : '既有戶 P' + (index + 1),
    amount: Math.max(1, Math.round(median * ratio)),
  }));
  const recipientHistory = [];
  // Repeat one sender in larger histories so the model has to count distinct senders.
  const receipts = senders >= 3 ? senders + 1 : senders;
  for (let index = 0; index < receipts; index++) {
    const minutesBefore = 90 + Math.floor(index * 1230 / receipts);
    const value = Math.round((3500 + random() * 23000) / 100) * 100;
    recipientHistory.push({
      direction: 'in', counterparty: account(index % senders), minutesBefore, amount: value,
    });
    const onward = Math.round(value * quickShare);
    if (onward > 0) {
      recipientHistory.push({
        direction: 'out', counterparty: '轉出戶 R01',
        minutesBefore: minutesBefore - (8 + Math.floor(random() * 16)), amount: onward,
      });
    }
  }
  // An ordinary later payment can coexist with zero rapid onward movement.
  if (receipts && quickShare < 0.6) {
    recipientHistory.push({
      direction: 'out', counterparty: '轉出戶 R02', minutesBefore: 12, amount: 1800,
    });
  }
  return { id, date: '2026-12-02', time, customer, recipient, purpose, amount, customerHistory, recipientHistory };
}

const examples = [
  // id, time, customer, recipient, purpose, amount, outgoing median, known payee, sender count, quick share
  ['KS-1201', '14:32', '客戶 A17', '收款戶 B42', '設備訂金', 86000, 10000, false, 7, 0.82],
  ['KS-1202', '14:28', '客戶 A06', '收款戶 B18', '裝修尾款', 68000, 21000, false, 3, 0.14],
  ['KS-1203', '14:24', '客戶 A31', '社區管理戶', '社區管理費', 3600, 3600, true, 12, 0],
  ['KS-1204', '14:19', '客戶 A09', '收款戶 B76', '團購預付款', 42500, 7000, false, 9, 0.69],
  ['KS-1205', '14:16', '客戶 A25', '收款戶 B53', '教材費', 13500, 8000, false, 4, 0.27],
  ['KS-1206', '14:11', '客戶 A12', '收款戶 B07', '房租', 18500, 18000, true, 2, 0],
  ['KS-1207', '14:07', '客戶 A42', '收款戶 B61', '材料採購', 39500, 16000, true, 6, 0.57],
  ['KS-1208', '14:03', '客戶 A38', '收款戶 B34', '聚餐分帳', 1800, 3200, false, 0, 0],
];

export const cases = examples.map((row, index) => {
  const [id, time, customer, recipient, purpose, amount, median, known, senders, quickShare] = row;
  return makeCase(
    { id, time, customer, recipient, purpose, amount, median, known, senders, quickShare },
    seededRandom(22230 + 111 * index),
  );
});
