'use strict';
// Tiny command-line parser shared by the Node tools. No dependencies.
//   --name value | --name=value | -Name value (the old PowerShell spelling) | positional arguments
// Names are compared without case and without dashes, so --font-file, --FontFile and -fontfile are the same option.
function norm(s) { return s.replace(/^-+/, '').replace(/[-_]/g, '').toLowerCase(); }

function parse(argv, defaults = {}) {
  const opts = {};
  for (const k of Object.keys(defaults)) opts[norm(k)] = defaults[k];
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (/^--?[A-Za-z]/.test(a) && !/^-\d/.test(a)) {
      const eq = a.indexOf('=');
      if (eq > 0) { opts[norm(a.slice(0, eq))] = a.slice(eq + 1); continue; }
      const next = argv[i + 1];
      if (next === undefined || (/^--?[A-Za-z]/.test(next) && !/^-\d/.test(next))) opts[norm(a)] = true;
      else { opts[norm(a)] = next; i++; }
    } else pos.push(a);
  }
  const get = (name, def) => (opts[norm(name)] !== undefined ? opts[norm(name)] : def);
  const num = (name, def) => { const v = get(name, undefined); return v === undefined ? def : Number(v); };
  return { get, num, pos };
}

function fail(msg) { console.error('error: ' + msg); process.exit(2); }

module.exports = { parse, fail };
