'use strict';
const { Circuit } = require('./helpers');
const BB = globalThis.BB, G = BB.Geometry, P = BB.Project, N = BB.Netlist;

test('geometry: 830 holes, strips', () => {
  const all = G.allHoles();
  eq(all.length, 830); eq(new Set(all).size, 830);
  eq(G.stripOf('a5'), 'U5'); eq(G.stripOf('e5'), 'U5'); eq(G.stripOf('f5'), 'L5'); eq(G.stripOf('TP10'), 'TP');
  for (const h of all) assert(G.holeAt(G.parseHole(h).px, G.parseHole(h).py) === h, h);
});

test('project: create / json round trip / errors', () => {
  const p = P.create();
  eq(p.boards.length, 1); eq(p.parts[0].type, 'PSU5V');
  const q = P.fromJSON(P.toJSON(p));
  eq(q.parts.length, 1);
  let msg = ''; try { P.fromJSON('{"format":"x"}'); } catch (e) { msg = e.message; }
  assert(/Unsupported project format/.test(msg), msg);
  msg = ''; try { P.fromJSON('nope'); } catch (e) { msg = e.message; }
  assert(/invalid JSON/.test(msg), msg);
});

test('project: partPins and validatePlacement', () => {
  const p = P.create();
  const u = { id: 'U1', type: '74LS00', board: 'B1', px: 4, py: 10, rot: 0, props: {} };
  const pins = P.partPins(p, u);
  eq(pins[1].hole, 'B1.f5'); eq(pins[7].hole, 'B1.f11'); eq(pins[14].hole, 'B1.e5'); eq(pins[8].hole, 'B1.e11');
  eq(P.validatePlacement(p, u).ok, true);
  p.parts.push(u);
  const v = { id: 'U2', type: '74LS00', board: 'B1', px: 8, py: 10, rot: 0, props: {} };
  const r = P.validatePlacement(p, v);
  assert(!r.ok && /already occupied by U1 pin/.test(r.errors[0]), JSON.stringify(r));
  p.wires.push({ id: 'W1', a: { hole: 'B1.a30' }, b: { hole: 'B1.a31' }, color: 'red' });
  const r2 = P.validatePlacement(p, { id: 'R1', type: 'RES', board: 'B1', px: 29, py: 3, rot: 0, props: {} });
  assert(!r2.ok && /wire W1/.test(r2.errors[0]), JSON.stringify(r2));
  const r3 = P.validatePlacement(p, { id: 'U3', type: '74LS00', board: 'B1', px: 58, py: 10, rot: 0, props: {} });
  assert(!r3.ok && /not over a breadboard hole/.test(r3.errors[0]));
  eq(P.holeOccupant(p).get('B1.f5'), { part: 'U1', pin: 1 });
});

test('netlist: strips, rails, channel isolation, wires, labels', () => {
  const p = P.create();
  p.boards.push({ id: 'B2', x: 200, y: 0 });
  p.wires.push({ id: 'W1', a: { hole: 'B1.a1' }, b: { hole: 'B2.TP3' }, color: 'red' });
  p.labels.push({ name: 'SIG', hole: 'B1.c1' });
  const n = N.build(p);
  const h = (r) => n.nodeOfHole(r);
  eq(h('B1.a5'), h('B1.e5'));            // upper strip
  eq(h('B1.f5'), h('B1.j5'));            // lower strip
  assert(h('B1.e5') !== h('B1.f5'), 'channel isolates e/f');
  assert(h('B1.a5') !== h('B1.a6'));
  eq(h('B1.TP1'), h('B1.TP50')); assert(h('B1.TP1') !== h('B1.TN1')); assert(h('B1.TP1') !== h('B2.TP1'));
  eq(h('B1.d1'), h('B2.TP40'));          // via wire
  eq(n.nodeNames.get(h('B1.a1')), 'SIG');
  eq(h('B9.a1'), -1); eq(h('B1.zz'), -1);
});

test('netlist: part pins join strips; button & seg7 internals', () => {
  const c = new Circuit();
  c.add('BUTTON', 'BTN1'); c.add('SEG7_CA', 'DS1');
  const n = N.build(c.p);
  const np = (k) => n.nodeOfPin.get(k);
  eq(np('BTN1.1'), np('BTN1.2')); eq(np('BTN1.3'), np('BTN1.4')); assert(np('BTN1.1') !== np('BTN1.3'));
  eq(np('DS1.3'), np('DS1.8'));
  assert(!n.staticErrors.some(e => e.level === 'error'), JSON.stringify(n.staticErrors));
});
