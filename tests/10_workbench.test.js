'use strict';
/* Universal workbench: blank projects, multiple boards, placing parts, save/reopen, cross-board wiring,
 * backward compatibility, and the Digital Clock as an optional example only. */
const path = require('path');
const BB = globalThis.BB, Ops = BB.ProjectOps, P = BB.Project, G = BB.Geometry;
const run = (p) => { const s = new BB.Sim.Simulator(P.fromJSON(P.toJSON(p))); s.ok = s.start(); return s; };

test('new project is blank: one empty board + unwired 5 V supply, nothing else', () => {
  const p = Ops.createBlank({ title: 'My filter' });
  eq(p.title, 'My filter'); eq(p.boards.length, 1); eq(p.wires.length, 0); eq(p.labels.length, 0);
  eq(p.parts.map(x => x.type), ['PSU5V']);
  eq(Ops.createBlank({ start: 'board' }).parts.length, 0, 'board only');
  const e = Ops.createBlank({ start: 'empty' }); eq([e.boards.length, e.parts.length, e.wires.length], [0, 0, 0], 'completely empty canvas');
  eq(Ops.createBlank().title, 'Untitled project');
  assert(!/clock/i.test(JSON.stringify(Ops.createBlank())), 'nothing from the clock project');
  const s = run(p); assert(s.ok, 'blank project runs'); eq(s.diagnostics().filter(d => d.level !== 'info').length, 0);
});

test('add boards: automatic non-overlapping placement, ids, PSU avoided', () => {
  const p = Ops.createBlank();
  for (let i = 0; i < 8; i++) Ops.addBoard(p);
  eq(p.boards.map(b => b.id), ['B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9']);
  eq(Ops.boardsOverlap(p), false, 'no overlap');
  const psu = { x: -62, y: 8, w: 52, h: 36 };
  for (const b of p.boards) assert(b.x >= psu.x + psu.w || b.y >= psu.y + psu.h, b.id + ' clear of the supply');
  // a board that was moved by hand into the first free slot is respected
  const q = Ops.createBlank({ start: 'board' }); q.boards[0].x = 195; const nb = Ops.addBoard(q);
  eq(Ops.boardsOverlap(q), false); assert(nb.x !== 195 || nb.y !== 0);
  // empty canvas: first board at the origin
  const e = Ops.createBlank({ start: 'empty' }); eq(Ops.addBoard(e), { id: 'B1', x: 0, y: 0 });
});

test('remove a board together with its parts and wires; other boards untouched', () => {
  const p = Ops.createBlank(); Ops.addBoard(p); Ops.addBoard(p);
  assert(Ops.addPart(p, 'LED', { board: 'B2', px: 10, py: 5 }).ok);
  assert(Ops.addPart(p, '74LS00', { board: 'B3', px: 10, py: 10 }).ok);
  Ops.addWire(p, { hole: 'B2.a11' }, { hole: 'B3.a11' });          // cross-board wire
  Ops.addWire(p, { hole: 'B3.a12' }, { hole: 'B3.TP5' });
  p.labels.push({ name: 'X', hole: 'B2.c11' });
  eq(Ops.boardContents(p, 'B2'), { parts: ['LED1'], wires: ['W1'] });
  Ops.removeBoard(p, 'B2');
  eq(p.boards.map(b => b.id), ['B1', 'B3']); eq(p.parts.map(x => x.id), ['PSU1', 'U1']); eq(p.wires.map(w => w.id), ['W2']); eq(p.labels.length, 0);
  eq(Ops.removeBoard(p, 'B9'), null, 'unknown board');
  eq(Ops.addBoard(p).id, 'B2', 'freed id reused');
});

test('adding components: validated placement, ids from designators, values, collisions refused', () => {
  const p = Ops.createBlank();
  const r = Ops.addPart(p, 'RES', { board: 'B1', px: 4, py: 3 }, { value: 4700 });
  assert(r.ok); eq([r.part.id, r.part.props.value, r.part.props.span], ['R1', 4700, 3]);
  eq(Ops.addPart(p, 'CD4017', { board: 'B1', px: 20, py: 10 }).part.id, 'U1');
  eq(Ops.addPart(p, 'NMOS_2N7000', { board: 'B1', px: 40, py: 3 }).part.id, 'Q1');
  eq(Ops.addPart(p, 'LM358', { board: 'B1', px: 50, py: 10 }).part.id, 'U2', 'visual-only parts place like any other');
  const bad = Ops.addPart(p, 'LED', { board: 'B1', px: 4, py: 3 });
  assert(!bad.ok && /occupied/.test(bad.errors[0]), 'hole collision refused');
  assert(!Ops.addPart(p, '74LS00', { board: 'B1', px: 60, py: 10 }).ok, 'off the board refused');
  assert(!Ops.addPart(p, 'NOPE', {}).ok, 'unknown type refused');
});

test('multiple-board connections: a switch on B1 drives an LED on B3 through cross-board wires', () => {
  const p = Ops.createBlank(); Ops.addBoard(p); Ops.addBoard(p);
  const W = (a, b, c) => Ops.addWire(p, typeof a === 'string' ? { hole: a } : a, typeof b === 'string' ? { hole: b } : b, c);
  W({ part: 'PSU1', pin: 1 }, 'B1.TP1', 'red'); W({ part: 'PSU1', pin: 2 }, 'B1.TN1', 'black');
  W('B1.TP50', 'B3.TP1', 'red'); W('B1.TN50', 'B3.TN1', 'black');   // supply carried to the third board (B1 -> B3)
  assert(Ops.addPart(p, 'SW_SLIDE', { board: 'B1', px: 10, py: 3 }).ok);          // T1 a11, COM a12, T2 a13
  W('B1.b11', 'B1.TN6', 'black'); W('B1.b13', 'B1.TP7', 'red');
  assert(Ops.addPart(p, 'RES', { board: 'B3', px: 20, py: 3 }, { value: 330, span: 3 }).ok);   // a21 - a24
  assert(Ops.addPart(p, 'LED', { board: 'B3', px: 23, py: 5 }, { span: 1 }).ok);              // c24 anode, c25 cathode
  W('B3.d25', 'B3.TN20', 'black');
  W('B1.c12', 'B3.b21', 'yellow');                                                              // the cross-board signal
  const s = run(p); assert(s.ok, JSON.stringify(s.diagnostics()));
  s.step(1e4); eq(s.partView('LED1').lit, false);
  s.setPartProp('SW1', 'pos', 1); s.step(1e4); eq(s.partView('LED1').lit, true, 'LED on B3 follows the switch on B1');
  eq(s.groupValueAtHole('B3.a21').v, 1); eq(s.groupValueAtHole('B2.a21').v, 'Z', 'unconnected board stays floating');
});

test('save and reopen: JSON round trip keeps every board, part, prop, wire and label', () => {
  const p = Ops.createBlank({ title: 'Round trip' }); Ops.addBoard(p);
  Ops.addPart(p, 'OSC_CLK', { board: 'B2', px: 5, py: 10 }, { freq: 1000 });
  Ops.addPart(p, 'KEYPAD4X4', { board: 'B1', px: 30, py: 13 });
  Ops.addPart(p, 'DIPSW8', { board: 'B1', px: 5, py: 10 }, { on: [true, false, true, false, false, false, false, true] });
  Ops.addWire(p, { hole: 'B1.a1' }, { hole: 'B2.a40' }, 'purple').points = [{ x: 100, y: 70 }];
  p.labels.push({ name: 'CLK', hole: 'B2.f9' });
  const q = P.fromJSON(P.toJSON(p));
  eq(JSON.parse(P.toJSON(q)), JSON.parse(P.toJSON(p)), 'identical after reopen');
});

test('backward compatibility: projects saved before the catalog update load and simulate unchanged', () => {
  const old = { format: 'bbsim-1', title: 'old', boards: [{ id: 'B1', x: 0, y: 0 }], parts: [{ id: 'PSU1', type: 'PSU5V', x: -60, y: 10, rot: 0, props: { on: true } },
    { id: 'U1', type: '74LS04', board: 'B1', px: 4, py: 10, rot: 0, props: {} }, { id: 'SW1', type: 'SPDT', board: 'B1', px: 20, py: 3, rot: 0, props: { pos: 1 } }],
  wires: [{ id: 'W1', a: { part: 'PSU1', pin: 1 }, b: { hole: 'B1.d5' } }, { id: 'W2', a: { part: 'PSU1', pin: 2 }, b: { hole: 'B1.g11' } },
    { id: 'W3', a: { hole: 'B1.c21' }, b: { hole: 'B1.TN3' } }, { id: 'W4', a: { hole: 'B1.c23' }, b: { part: 'PSU1', pin: 1 } }, { id: 'W5', a: { hole: 'B1.c22' }, b: { hole: 'B1.g5' } }] };
  const s = run(old); assert(s.ok, JSON.stringify(s.diagnostics())); s.step(1e4);
  eq(s.pinValue('U1', 2), 0, 'inverter of HIGH switch'); eq(s.project.wires[0].color, 'green', 'missing colour defaulted');
});

test('Digital Clock is an optional example: loads from its module, unchanged, and is never a default', () => {
  require(path.join(__dirname, '..', 'js/circuit/clock_circuit.js'));
  const clock = BB.Circuits.digitalClock;
  eq([clock.boards.length, clock.wires.length], [7, 458]);
  eq(clock.parts.filter(x => BB.Parts.defs[x.type].category.indexOf('IC') === 0).length, 37);
  const s = run(JSON.parse(JSON.stringify(clock))); assert(s.ok); eq(s.diagnostics().filter(d => d.level === 'error').length, 0);
  for (const start of ['board-psu', 'board', 'empty']) assert(!Ops.createBlank({ start }).parts.some(x => x.type !== 'PSU5V'));
  eq(P.create().parts.map(x => x.type), ['PSU5V'], 'Project.create is still blank');
});
