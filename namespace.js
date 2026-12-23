/* BB namespace bootstrap.
 * Every file in this project is a classic script (no ES modules) so the app runs
 * from file:// with no server. Each file attaches to the global BB object.
 * In Node (tests), files are require()d in order and attach to global.BB.
 */
(function (root) {
  root.BB = root.BB || {};
  root.BB.VERSION = '2.0.0';
})(typeof window !== 'undefined' ? window : globalThis);
