import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeCase, cases, observe } from './engine.mjs';

test('review combines context and movement, including the benign collector', () => {
  const [defaultCase, , community] = cases;
  const first = observe(defaultCase);
  assert.deepEqual([first.median, first.ratio, first.senderCount, first.inbound, first.rapidOut], [10000, 8.6, 7, 126200, 103484]);
  assert.equal(analyzeCase(defaultCase).level, 'high');
  assert.equal(observe(community).senderCount, 12);
  assert.equal(observe(community).rapidOut, 0);
  assert.equal(analyzeCase(community).level, 'low');
  assert.deepEqual([...new Set(cases.map(c => analyzeCase(c).level))].sort(), ['high', 'low', 'medium']);
});

test('only eligible historical events affect features; rapid outflows count once', () => {
  const c = {
    ...cases[0],
    customerHistory: [
      { minutesBefore: 0, recipient: cases[0].recipient, amount: 900 },
      { minutesBefore: 30 * 1440 + 1, recipient: cases[0].recipient, amount: 800 },
      { minutesBefore: 10, recipient: '其他戶', amount: 100 },
      { minutesBefore: 30 * 1440, recipient: '另一戶', amount: 300 },
    ],
    recipientHistory: [
      { minutesBefore: -1, direction: 'in', counterparty: '未來戶', amount: 200 },
      { minutesBefore: 1441, direction: 'in', counterparty: '過期戶', amount: 200 },
      { minutesBefore: 1440, direction: 'in', counterparty: '甲戶', amount: 300 },
      { minutesBefore: 70, direction: 'in', counterparty: '乙戶', amount: 1000 },
      { minutesBefore: 69, direction: 'in', counterparty: '乙戶', amount: 500 },
      { minutesBefore: 40, direction: 'out', counterparty: '丙戶', amount: 450 },
      { minutesBefore: 38, direction: 'out', counterparty: '丁戶', amount: 70 },
    ],
  };
  const f = observe(c);
  assert.deepEqual(
    [f.historyCount, f.known, f.median, f.senderCount, f.inbound, f.rapidOut],
    [2, false, 200, 2, 1800, 450],
  );
  const { payerLedger, signals } = analyzeCase(c);
  assert.deepEqual(payerLedger, [
    { from: c.customer, to: '其他戶', amount: 100, time: '2026-12-02 14:22', kind: 'payer-outgoing' },
    { from: c.customer, to: '另一戶', amount: 300, time: '2026-11-02 14:32', kind: 'payer-outgoing' },
  ]);
  const median = (payerLedger[0].amount + payerLedger[1].amount) / 2;
  assert.match(signals.find(signal => signal.label === '轉帳金額基準').detail, new RegExp('中位數 NT\\$' + median + '，'));
});

test('network groups reconcile with the ledger including pending-vs-settled amounts', () => {
  for (const c of cases) {
    const result = analyzeCase(c);
    assert.ok(result.network.nodes.length >= 2 && result.network.nodes.length <= 5);
    const ids = new Set(result.network.nodes.map(n => n.id));
    const { edges } = result.network;
    for (const edge of edges) assert.ok(ids.has(edge.from) && ids.has(edge.to));
    assert.equal(result.ledger[0].kind, 'proposed');
    assert.equal(result.ledger[0].amount, c.amount);
    for (const kind of ['incoming', 'outgoing', 'proposed']) {
      const total = items => items.filter(i => i.kind === kind).reduce((n, i) => n + i.amount, 0);
      assert.equal(total(edges), total(result.ledger));
    }
    assert.deepEqual(result.ledger.map(r => r.time), result.ledger.map(r => r.time).sort().reverse());
  }
});

test('scores respond to transactions and not to case IDs or written purposes', () => {
  const c = cases[1];
  assert.equal(analyzeCase({ ...c, id: 'OTHER', purpose: '' }).score, analyzeCase(c).score);
  assert.ok(analyzeCase({ ...c, amount: c.amount * 2 }).score > analyzeCase(c).score);
});
