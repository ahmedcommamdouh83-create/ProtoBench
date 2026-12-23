/* Tiny no-dependency test harness:  node tests/run.js [filter]
 * Loads the core files in order (they attach to globalThis.BB), then every tests/*.test.js.
 * Test files use the globals test(name, fn), assert(cond, msg), eq(a, b, msg), near(a, b, relTol, msg).
 */
'use strict';
const path = require('path');
const fs = require('fs');
const root = path.join(__dirname, '..');
for (const f of ['namespace', 'geometry', 'parts', 'project', 'netlist', 'models', 'sim', 'project_ops']) require(path.join(root, 'js/core', f + '.js'));

const tests = [];
let currentFile = '';
globalThis.test = (name, fn) => tests.push({ file: currentFile, name, fn });
globalThis.assert = (c, msg) => { if (!c) throw new Error('assertion failed' + (msg ? ': ' + msg : '')); };
globalThis.eq = (a, b, msg) => {
  const sa = JSON.stringify(a), sb = JSON.stringify(b);
  if (sa !== sb) throw new Error((msg ? msg + ': ' : '') + 'expected ' + sb + ' but got ' + sa);
};
globalThis.near = (a, b, tol, msg) => {
  if (!(Math.abs(a - b) <= Math.abs(b) * tol)) throw new Error((msg ? msg + ': ' : '') + 'expected ' + b + ' +/- ' + (tol * 100) + '% but got ' + a);
};

const filter = process.argv[2];
for (const f of fs.readdirSync(__dirname).filter(f => f.endsWith('.test.js')).sort()) {
  if (filter && !f.includes(filter)) continue;
  currentFile = f;
  require(path.join(__dirname, f));
}
let pass = 0, fail = 0;
const t0 = Date.now();
for (const t of tests) {
  const s = Date.now();
  try { t.fn(); pass++; console.log('  ok   ' + t.file + ' :: ' + t.name + ' (' + (Date.now() - s) + ' ms)'); }
  catch (e) { fail++; console.log('  FAIL ' + t.file + ' :: ' + t.name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n       ') : e)); }
}
console.log(`\n${pass} passed, ${fail} failed, ${tests.length} total (${Date.now() - t0} ms)`);
process.exit(fail ? 1 : 0);
