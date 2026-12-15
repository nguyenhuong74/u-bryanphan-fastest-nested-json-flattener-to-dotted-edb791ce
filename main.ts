// Fastest Nested JSON Flattener to Dotted CSV
// Reads the only file in the input dir, flattens each row object into
// dotted column names, and writes one CSV table (LF endings).
const { readdirSync, readFileSync, writeFileSync } = require('node:fs');

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const files = readdirSync(inDir);
let name = files[0];
for (let i = 0; i < files.length; i++) {
  if (files[i].endsWith('.in')) { name = files[i]; break; }
}
const rows = JSON.parse(readFileSync(inDir + '/' + name, 'utf8'));

// Quote a field exactly when it holds a comma, quote, LF or CR.
// Four indexOf scans beat a regex test here (measured on the practice set).
function field(s) {
  if (s.indexOf(',') === -1 && s.indexOf('"') === -1 &&
      s.indexOf('\n') === -1 && s.indexOf('\r') === -1) return s;
  return '"' + (s.indexOf('"') === -1 ? s : s.replaceAll('"', '""')) + '"';
}

// Column name -> first-seen index. Null prototype so __proto__,
// constructor, toString etc. are ordinary keys.
const colIndex = Object.create(null);
const colNames = [];
const rowIdx = []; // per row: column indices
const rowVal = []; // per row: formatted cells, parallel to rowIdx
let curIdx = null;
let curVal = null;

function walk(obj, prefix) {
  for (const key in obj) {
    const v = obj[key];
    const col = prefix === '' ? key : prefix + key;
    if (v !== null && typeof v === 'object') {
      if (Array.isArray(v)) {
        add(col, field(JSON.stringify(v)));
      } else {
        walk(v, col + '.');
      }
    } else if (typeof v === 'string') {
      add(col, field(v));
    } else if (typeof v === 'number') {
      // String(n) === JSON.stringify(n) for every finite n (incl. -0, 1e+21).
      add(col, String(v));
    } else if (v === null) {
      add(col, '');
    } else {
      add(col, v ? 'true' : 'false');
    }
  }
}

function add(col, cell) {
  let idx = colIndex[col];
  if (idx === undefined) {
    idx = colNames.length;
    colIndex[col] = idx;
    colNames.push(col);
  }
  curIdx.push(idx);
  curVal.push(cell);
}

for (let r = 0; r < rows.length; r++) {
  curIdx = [];
  curVal = [];
  walk(rows[r], '');
  rowIdx.push(curIdx);
  rowVal.push(curVal);
}

// Default sort: UTF-16 code unit order, whole names.
const sorted = colNames.slice().sort();
const ncols = sorted.length;
const remap = new Array(ncols); // first-seen index -> sorted position
for (let i = 0; i < ncols; i++) remap[colIndex[sorted[i]]] = i;

const lines = new Array(rows.length + 1);
const header = new Array(ncols);
for (let i = 0; i < ncols; i++) header[i] = field(sorted[i]);
lines[0] = header.join(',');

for (let r = 0; r < rows.length; r++) {
  const cells = new Array(ncols).fill('');
  const idx = rowIdx[r];
  const val = rowVal[r];
  for (let i = 0; i < idx.length; i++) cells[remap[idx[i]]] = val[i];
  lines[r + 1] = cells.join(',');
}

const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, lines.join('\n') + '\n');
