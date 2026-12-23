/* BB.Netlist - static connectivity (union-find of strips / pins / wires) and static checks (SPEC section 2).
 * Pure data, no DOM. The result is consumed by BB.Sim.Simulator.
 */
(function (BB) {
  'use strict';
  const G = BB.Geometry;
  const defs = BB.Parts.defs;
  const Project = BB.Project;

  const RESISTOR_TYPES = { RES: 1, POT: 1, SIP9: 1 };
  // Behaviour type: parts declared with simAs reuse the model of an existing type (see parts.js).
  const st = (def) => BB.Parts.simType(def);

  /** Minimal union-find. */
  class UF {
    constructor() { this.p = []; }
    make() { this.p.push(this.p.length); return this.p.length - 1; }
    find(x) { const p = this.p; while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }
    union(a, b) { a = this.find(a); b = this.find(b); if (a !== b) this.p[b] = a; }
  }

  /** Build the static netlist of a project. */
  function build(project) {
    Project.normalize(project);
    const diags = [];
    const add = (level, code, msg, extra) => diags.push(Object.assign({ level, code, msg }, extra || {}));

    const uf = new UF();
    const keyIdx = new Map();
    const nid = (key) => { let i = keyIdx.get(key); if (i === undefined) { i = uf.make(); keyIdx.set(key, i); } return i; };
    const boardIds = new Set(project.boards.map(b => b.id));
    for (const b of project.boards) {
      for (let c = 1; c <= 63; c++) { nid(b.id + ':U' + c); nid(b.id + ':L' + c); }
      for (const r of G.RAILS) nid(b.id + ':' + r);
    }

    // ---- parts and their pin nodes ----
    const infos = [];            // per-part info
    const infoById = new Map();
    const pinRaw = new Map();    // 'U1.5' -> raw uf id
    const pinHole = new Map();   // 'U1.5' -> 'B1.e12' | null
    const visualParts = [];      // placement-only parts (excluded from the netlist)
    const visualWireRaw = new Map();
    const visualIds = new Set(project.parts.filter(p => defs[p.type] && defs[p.type].support === 'visual').map(p => p.id));
    for (const part of project.parts) {
      const def = defs[part.type];
      if (!def) { add('error', 'UNKNOWN_PART', `${part.id}: unknown part type "${part.type}"`, { part: part.id }); continue; }
      if (def.support === 'visual') {        // placement only: never part of the electrical model
        visualParts.push({ part, def, holes: Project.partPins(project, part) });
        continue;
      }
      const holes = Project.partPins(project, part);
      const info = { part, def, id: part.id, t: st(def), props: Project.propsOf(part) };
      infos.push(info); infoById.set(part.id, info);
      const onBoard = !def.offboard && !!def.fp;
      if (onBoard && (!part.board || !boardIds.has(part.board))) {
        add('error', 'NOT_ON_BOARD', `${part.id} (${def.name}): not placed on an existing breadboard (board "${part.board || ''}")`, { part: part.id });
      }
      for (const pin of def.pins) {
        const key = part.id + '.' + pin.n;
        const h = holes[pin.n];
        let raw;
        if (onBoard && h && boardIds.has(part.board)) {
          pinHole.set(key, h.hole);
          raw = nid(part.board + ':' + G.stripOf(G.parseRef(h.hole).hole));
        } else {
          pinHole.set(key, null);
          raw = nid('part:' + key);
          if (onBoard && boardIds.has(part.board)) {
            add('error', 'PIN_NOT_INSERTED', `${part.id} (${def.name}): pin ${pin.n} (${pin.name}) is not inserted in any breadboard hole`, { part: part.id, pin: pin.n });
          }
        }
        pinRaw.set(key, raw);
      }
    }

    // ---- hole conflicts (two leads in one hole) ----
    for (const c of Project.scanOccupancy(project).conflicts) {
      const t = (o) => o.part ? `${o.part} pin ${o.pin}` : `wire ${o.wire} end ${o.end}`;
      add('error', 'HOLE_CONFLICT', `Hole ${c.hole} holds two leads: ${t(c.a)} and ${t(c.b)}`, { hole: c.hole });
    }

    // ---- wires ----
    const endNode = (w, k) => {
      const e = w[k];
      if (e && e.hole !== undefined) {
        const r = G.parseRef(e.hole);
        const strip = r && boardIds.has(r.board) ? G.stripOf(r.hole) : null;
        return strip ? nid(r.board + ':' + strip) : -1;
      }
      if (e && e.part !== undefined) { const raw = pinRaw.get(e.part + '.' + e.pin); return raw === undefined ? -1 : raw; }
      return -1;
    };
    for (const w of project.wires) {
      const va = w.a && visualIds.has(w.a.part), vb = w.b && visualIds.has(w.b.part);
      if (va || vb) {                       // lead to an unsimulated part: not connected, but remember what it touches
        const other = va ? (vb ? -1 : endNode(w, 'b')) : endNode(w, 'a'), vid = va ? w.a.part : w.b.part;
        if (other >= 0) (visualWireRaw.get(vid) || visualWireRaw.set(vid, []).get(vid)).push(other);
        continue;
      }
      const a = endNode(w, 'a'), b = endNode(w, 'b');
      if (a < 0 || b < 0) {
        add('error', 'WIRE_END', `Wire ${w.id}: end ${a < 0 ? 'a' : 'b'} does not refer to an existing hole or part pin`, {});
        continue;
      }
      uf.union(a, b);
    }

    // ---- internal permanent connections ----
    for (const info of infos) {
      const d = info.def;
      if (d.internal) for (const [x, y] of d.internal) uf.union(pinRaw.get(info.id + '.' + x), pinRaw.get(info.id + '.' + y));
      if (d.com && d.com.length === 2) uf.union(pinRaw.get(info.id + '.' + d.com[0]), pinRaw.get(info.id + '.' + d.com[1]));
    }

    // ---- compact node indices ----
    const rootIdx = new Map();
    const nodes = [];
    const compact = (raw) => {
      const r = uf.find(raw);
      let i = rootIdx.get(r);
      if (i === undefined) { i = nodes.length; rootIdx.set(r, i); nodes.push({ idx: i, pins: [], holes: null }); }
      return i;
    };
    const nodeOfPin = new Map();
    for (const [key, raw] of pinRaw) {
      const i = compact(raw);
      nodeOfPin.set(key, i);
      nodes[i].pins.push(key);
    }
    // make sure every strip has a node, so that nodeOfHole always answers
    for (const raw of keyIdx.values()) compact(raw);

    function nodeOfHole(ref) {
      const r = typeof ref === 'string' ? G.parseRef(ref) : null;
      if (!r || !boardIds.has(r.board)) return -1;
      const strip = G.stripOf(r.hole);
      if (!strip) return -1;
      const raw = keyIdx.get(r.board + ':' + strip);
      return raw === undefined ? -1 : rootIdx.get(uf.find(raw));
    }

    const nodeNames = new Map();
    for (const l of project.labels) {
      const i = nodeOfHole(l.hole);
      if (i >= 0 && !nodeNames.has(i)) nodeNames.set(i, l.name);
    }

    // ---- supply nodes ----
    const plusNodes = new Set(), gndNodes = new Set();
    for (const info of infos) {
      if (info.t === 'PSU5V') {
        plusNodes.add(nodeOfPin.get(info.id + '.1'));
        gndNodes.add(nodeOfPin.get(info.id + '.2'));
      } else if (info.def.source === 'vcc') plusNodes.add(nodeOfPin.get(info.id + '.1'));
      else if (info.def.source === 'gnd') gndNodes.add(nodeOfPin.get(info.id + '.1'));
    }

    // ---- two-terminal elements used by the simulator and by the 555 analysis ----
    const resistors = [], caps = [], diodes = [];
    const nodeOf = (info, n) => nodeOfPin.get(info.id + '.' + n);
    for (const info of infos) {
      const part = info.part, t = info.t;
      if (t === 'RES') {
        resistors.push({ part: part.id, a: nodeOf(info, 1), b: nodeOf(info, 2), ohms: () => +Project.prop(part, 'value') });
      } else if (t === 'POT') {
        resistors.push({ part: part.id, a: nodeOf(info, 1), b: nodeOf(info, 2), ohms: () => Project.prop(part, 'value') * clamp01(Project.prop(part, 'pos')) });
        resistors.push({ part: part.id, a: nodeOf(info, 2), b: nodeOf(info, 3), ohms: () => Project.prop(part, 'value') * (1 - clamp01(Project.prop(part, 'pos'))) });
      } else if (t === 'SIP9') {
        for (let k = 2; k <= 9; k++) resistors.push({ part: part.id, a: nodeOf(info, 1), b: nodeOf(info, k), ohms: () => +Project.prop(part, 'value') });
      } else if (t === 'CAP_CER' || t === 'CAP_ELEC') {
        caps.push({ part: part.id, type: t, a: nodeOf(info, 1), b: nodeOf(info, 2), farads: () => +Project.prop(part, 'value') });
      } else if (t === 'DIODE') {
        diodes.push({ part: part.id, a: nodeOf(info, 1), k: nodeOf(info, 2) });
      }
    }
    // nodes that carry something other than resistor leads (needed for series-chain reduction)
    for (const n of nodes) {
      n.nonRes = n.pins.some(k => { const inf = infoById.get(k.slice(0, k.lastIndexOf('.'))); return !(inf && RESISTOR_TYPES[inf.t]); });
    }

    const net = {
      project, nodes, nodeOfPin, nodeOfHole, nodeNames, staticErrors: diags,
      parts: infos, partInfo: infoById, pinHole, plusNodes, gndNodes, resistors, caps, diodes, boardIds, visualParts,
    };
    for (const v of visualParts) v.wireNodes = (visualWireRaw.get(v.part.id) || []).map(r => rootIdx.get(uf.find(r)));
    runStaticChecks(net, add);
    reportVisualParts(net, add);
    return net;
  }

  /** Placement-only parts: say clearly that they are not simulated, and warn when the simulated circuit touches them. */
  function reportVisualParts(net, add) {
    for (const v of net.visualParts) {
      const touching = new Set();
      for (const n in v.holes) {
        const h = v.holes[n]; if (!h) continue;
        const nd = net.nodeOfHole(h.hole); if (nd < 0) continue;
        for (const k of net.nodes[nd].pins) touching.add(k.slice(0, k.lastIndexOf('.')));
      }
      for (const nd of v.wireNodes || []) if (nd !== undefined) for (const k of net.nodes[nd].pins) touching.add(k.slice(0, k.lastIndexOf('.')));
      const name = v.def.name;
      if (touching.size) add('warning', 'NOT_SIMULATED_CONNECTED', `${v.part.id} (${name}) is placement only and is NOT simulated, but it shares strips with ${Array.from(touching).slice(0, 4).join(', ')}. Its pins are treated as unconnected, so this part of the circuit will not behave as on a real board.`, { part: v.part.id });
      else add('info', 'NOT_SIMULATED', `${v.part.id} (${name}) is placement only and is not simulated: its pins are treated as unconnected.`, { part: v.part.id });
    }
  }

  function clamp01(x) { x = +x; return x < 0 ? 0 : x > 1 ? 1 : (x === x ? x : 0); }

  // ------------------------------------------------------------------------------------------
  // Static checks
  // ------------------------------------------------------------------------------------------
  function pdesc(info, n) { const p = info.def.pins.find(q => q.n === +n); return `pin ${n} (${p ? p.name : '?'})`; }
  function who(info) { return `${info.id} (${info.part.type})`; }
  const isIcDef = (d) => d.pins.some(p => p.dir === 'pwr') && d.pins.some(p => p.dir === 'gnd') && st(d) !== 'PSU5V' && !d.source;
  function at(net, info, n) { const h = net.pinHole.get(info.id + '.' + n); return h ? ` [hole ${h}]` : ''; }

  function runStaticChecks(net, add) {
    const { plusNodes, gndNodes, nodeOfPin } = net;
    const nodeOf = (info, n) => nodeOfPin.get(info.id + '.' + n);

    // direct short between supplies
    for (const p of plusNodes) if (gndNodes.has(p)) { add('error', 'SHORT', 'SHORT: +5 V connected directly to GND', { node: p }); break; }

    // collect pins per node by role
    const outsByNode = new Map();
    for (const info of net.parts) {
      const d = info.def;
      const isIC = isIcDef(d);

      // ---- supply connections of ICs ----
      if (isIC) {
        const vccPin = d.pins.find(p => p.dir === 'pwr'), gndPin = d.pins.find(p => p.dir === 'gnd');
        const vn = nodeOf(info, vccPin.n), gn = nodeOf(info, gndPin.n);
        if (gndNodes.has(vn) && plusNodes.has(gn)) {
          add('error', 'REVERSED_IC', `${info.id} appears to be inserted backwards (pin 1 / notch): ${info.part.type} ${vccPin.name} pin ${vccPin.n} is on GND and ${gndPin.name} pin ${gndPin.n} is on +5 V`, { part: info.id, pin: vccPin.n });
        } else {
          if (!plusNodes.has(vn)) add('error', 'NO_VCC', `${who(info)}: ${vccPin.name} pin ${vccPin.n} not connected to +5 V${at(net, info, vccPin.n)}`, { part: info.id, pin: vccPin.n, hole: net.pinHole.get(info.id + '.' + vccPin.n) || undefined });
          if (!gndNodes.has(gn)) add('error', 'NO_GND', `${who(info)}: ${gndPin.name} pin ${gndPin.n} not connected to GND${at(net, info, gndPin.n)}`, { part: info.id, pin: gndPin.n, hole: net.pinHole.get(info.id + '.' + gndPin.n) || undefined });
        }
      }

      // ---- two pins of one part inside the same strip (DIP not straddling the channel ...) ----
      if (d.fp && info.part.board && d.type !== 'PSU5V') {
        const intended = new Set();
        if (d.internal) for (const [a, b] of d.internal) intended.add(a + ',' + b);
        if (d.com) intended.add(d.com[0] + ',' + d.com[1]);
        const byStrip = new Map();
        for (const pin of d.pins) {
          const h = net.pinHole.get(info.id + '.' + pin.n);
          if (!h) continue;
          const r = G.parseRef(h);
          const sk = r.board + ':' + G.stripOf(r.hole);
          const prev = byStrip.get(sk);
          if (prev) {
            const a = prev.n, b = pin.n;
            if (intended.has(a + ',' + b) || prev.dir === 'nc' || pin.dir === 'nc') continue;
            const twoLead = d.pins.length === 2;
            add(twoLead ? 'warning' : 'error', 'PINS_SHORTED',
              `${who(info)}: pins ${a} (${prev.name}) and ${b} (${pin.name}) are in the same strip (${h}${prev.hole ? ' / ' + prev.hole : ''}) and are shorted together` +
              (d.render === 'dip' || d.render === 'dipsw' ? ' - the DIP must straddle the centre channel' : ''),
              { part: info.id, pin: b, hole: h });
          } else byStrip.set(sk, { n: pin.n, name: pin.name, dir: pin.dir, hole: h });
        }
      }

      // ---- outputs bookkeeping ----
      for (const pin of d.pins) if (pin.dir === 'out') {
        const nd = nodeOf(info, pin.n);
        if (!outsByNode.has(nd)) outsByNode.set(nd, []);
        outsByNode.get(nd).push({ info, pin });
      }
    }

    // ---- output contention ----
    for (const [nd, list] of outsByNode) {
      const hard = list.filter(o => !(o.info.def.dec && o.info.def.dec.activeLow));    // 74LS47 outputs are open collector
      if (hard.length >= 2) {
        add('warning', 'CONTENTION', 'Output contention: ' + hard.map(o => `${o.info.id} ${pdesc(o.info, o.pin.n)}`).join(' and ') + ' are connected to the same node', { node: nd, part: hard[0].info.id, pin: hard[0].pin.n });
      } else if (hard.length === 1 && (plusNodes.has(nd) || gndNodes.has(nd))) {
        const o = hard[0];
        add('warning', 'OUTPUT_ON_SUPPLY', `${o.info.id} (${o.info.part.type}) ${pdesc(o.info, o.pin.n)}: output connected directly to a supply rail`, { node: nd, part: o.info.id, pin: o.pin.n });
      }
    }

    // ---- floating inputs ----
    const driverNode = new Set();
    for (const nd of plusNodes) driverNode.add(nd);
    for (const nd of gndNodes) driverNode.add(nd);
    for (const nd of outsByNode.keys()) driverNode.add(nd);
    for (const info of net.parts) {
      const t = info.t;
      if (RESISTOR_TYPES[t] || info.def.contact || info.def.sw || t === 'DIODE' || info.def.internal) for (const pin of info.def.pins) driverNode.add(nodeOf(info, pin.n));
    }
    for (const info of net.parts) {
      const d = info.def;
      if (!d.logic) continue;
      const unusedGateIn = new Set();
      if (d.gates) for (const g of d.gates) {
        const all = g.ins.concat([g.out]);
        if (all.every(n => net.nodes[nodeOf(info, n)].pins.length === 1)) for (const n of g.ins) unusedGateIn.add(n);
      }
      for (const pin of d.pins) {
        if (pin.dir !== 'in' || pin.pullup) continue;
        const nd = nodeOf(info, pin.n);
        if (driverNode.has(nd)) continue;
        const unused = unusedGateIn.has(pin.n);
        const what = d.logic === 'CMOS' ? 'floating input (CMOS input reads unknown)' : 'floating input (TTL reads HIGH)';
        add(unused ? 'info' : 'warning', unused ? 'UNUSED_GATE_INPUT' : 'FLOATING_INPUT',
          `${who(info)}: ${pdesc(info, pin.n)}${at(net, info, pin.n)}: ${what}${unused ? ' - unused gate' : ''}`,
          { part: info.id, pin: pin.n, hole: net.pinHole.get(info.id + '.' + pin.n) || undefined, node: nd });
      }
    }

    // ---- polarised / LED checks ----
    const onRail = (nd) => plusNodes.has(nd) || gndNodes.has(nd);
    for (const info of net.parts) {
      const t = info.t;
      if (t === 'CAP_ELEC') {
        const p = nodeOf(info, 1), m = nodeOf(info, 2);
        if (gndNodes.has(p) && plusNodes.has(m)) add('error', 'CAP_REVERSED', `${who(info)}: electrolytic capacitor connected backwards (+ pin 1 on GND, - pin 2 on +5 V)`, { part: info.id, pin: 1 });
      } else if (t === 'LED') {
        const a = nodeOf(info, 1), k = nodeOf(info, 2);
        if (onRail(a) && onRail(k) && a !== k) add('warning', 'LED_NO_RESISTOR', `${who(info)}: both pins are directly on supply rails without a series resistor`, { part: info.id });
      } else if (t === 'NE555') {
        const r = analyze555(net, info.part);
        if (!r.ok) add('warning', 'NE555_CONFIG', `${who(info)}: not in a recognised astable configuration (${r.reason})`, { part: info.id });
      }
    }
  }

  // ------------------------------------------------------------------------------------------
  // NE555 astable analysis (shared with the simulator). Uses static nodes only.
  // ------------------------------------------------------------------------------------------
  function analyze555(net, part) {
    const nd = (n) => net.nodeOfPin.get(part.id + '.' + n);
    const vcc = nd(8), gnd = nd(1), dis = nd(7), thr = nd(6), trig = nd(2);
    const fail = (reason) => ({ ok: false, reason, r1: 0, r2: 0, c: 0, tHighNs: 0, tLowNs: 0, freq: 0 });
    if (trig !== thr) return fail('TRIG (pin 2) must be tied to THR (pin 6)');
    if (dis === thr) return fail('DIS (pin 7) is connected directly to THR (pin 6): R2 missing');
    if (dis === vcc) return fail('DIS (pin 7) is connected directly to VCC: R1 missing');

    let edges = [];
    for (const r of net.resistors) if (r.a !== r.b) edges.push({ a: r.a, b: r.b, r: r.ohms() });
    const keep = new Set([vcc, gnd, dis, thr]);
    // reduce series chains: a node touched only by two resistor leads is a joint
    for (let guard = 0; guard < 1000; guard++) {
      const deg = new Map();
      for (const e of edges) { deg.set(e.a, (deg.get(e.a) || 0) + 1); deg.set(e.b, (deg.get(e.b) || 0) + 1); }
      let joint = -1;
      for (const [n, dg] of deg) if (dg === 2 && !keep.has(n) && !net.nodes[n].nonRes) { joint = n; break; }
      if (joint < 0) break;
      const touching = edges.filter(e => e.a === joint || e.b === joint);
      const rest = edges.filter(e => !(e.a === joint || e.b === joint));
      const [e1, e2] = touching;
      const o1 = e1.a === joint ? e1.b : e1.a, o2 = e2.a === joint ? e2.b : e2.a;
      if (o1 !== o2) rest.push({ a: o1, b: o2, r: e1.r + e2.r });
      edges = rest;
    }
    const between = (x, y) => {
      let g = 0, found = false, zero = false;
      for (const e of edges) if ((e.a === x && e.b === y) || (e.a === y && e.b === x)) { found = true; if (e.r <= 0) zero = true; else g += 1 / e.r; }
      if (!found) return null;
      return zero ? 0 : 1 / g;
    };
    const r1 = between(vcc, dis), r2 = between(dis, thr);
    if (r1 === null || r1 <= 0) return fail('no resistor R1 between VCC (pin 8) and DIS (pin 7)');
    if (r2 === null || r2 <= 0) return fail('no resistor R2 between DIS (pin 7) and THR (pin 6)');
    let c = 0;
    for (const cp of net.caps) if ((cp.a === thr && cp.b === gnd) || (cp.b === thr && cp.a === gnd)) c += cp.farads();
    if (!(c > 0)) return fail('no capacitor between THR (pin 6) and GND (pin 1)');
    const tHigh = 0.693 * (r1 + r2) * c, tLow = 0.693 * r2 * c;
    return { ok: true, reason: '', r1, r2, c, tHighNs: tHigh * 1e9, tLowNs: tLow * 1e9, freq: 1 / (tHigh + tLow) };
  }

  BB.Netlist = { build, analyze555, UF };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
