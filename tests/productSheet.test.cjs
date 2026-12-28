/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function load(file) {
  const filename = path.join(__dirname, '../lib', file);
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = (id) => (id.startsWith('./') ? load(`${id.slice(2)}.ts`) : original(id));
  mod._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText, filename);
  return mod.exports;
}
const { PRODUCT_FIELDS, buildRow, toCell, readTabs, fieldForHeader, TOO_LONG_MARKER } = load('productSheet.ts');
const { writeProductFile, readProductFile } = load('productFile.ts');

const lookups = { categories: [{ id: 1, name: 'Cables &amp; Racks', slug: 'cables' }, { id: 2, name: 'Inverters', slug: 'inverters' }], tags: [{ id: 5, name: 'AGM', slug: 'agm' }] };
const content = '<p>95–270V ±10%\r\nsafe</p>';
const tabs = `a:1:{i:0;a:3:{s:5:"title";s:14:"Specifications";s:2:"id";s:4:"spec";s:7:"content";s:${Buffer.byteLength(content)}:"${content}";}}`;
const product = {
  id: 10, name: 'Inverter, "Pro"', sku: '00123', status: 'publish', regular_price: '1000.00', sale_price: '', featured: false, manage_stock: false,
  description: '=HYPERLINK("x")\n<p>₦ line</p>', short_description: '-dash', categories: [lookups.categories[1], lookups.categories[0]], tags: [],
  images: [{ id: 7, src: 'https://x.test/a.jpg', alt: '' }], dimensions: { length: '1', width: '2', height: '' },
  attributes: [{ id: 1, name: 'Battery Type', options: ['A, B', 'C + D*'], visible: false, variation: false }],
  meta_data: [{ key: 'prag_model_no', value: '007-X' }, { key: 'yikes_woo_products_tabs', value: tabs }],
};
const row = (cells, current = product) => buildRow(cells, current, lookups);

test('Model No comes directly before SKU', () => {
  const keys = PRODUCT_FIELDS.map((field) => field.key);
  assert.equal(keys.indexOf('model_no') + 1, keys.indexOf('sku'));
  assert.equal(fieldForHeader('Model No:').key, 'model_no');
});

for (const format of ['xlsx', 'csv']) {
  test(`An unedited ${format} export imports with no changes`, async () => {
    const file = await readProductFile(`p.${format}`, await writeProductFile([product], PRODUCT_FIELDS, format));
    assert.equal(file.rows.length, 1);
    assert.equal(file.rows[0].cells.model_no, '007-X');
    assert.equal(file.rows[0].cells.sku, '00123');
    assert.equal(file.rows[0].cells.description, product.description);
    const result = row(file.rows[0].cells);
    assert.deepEqual(result.changes, []);
    assert.deepEqual(result.errors, []);
  });
}

test('Blank cells change nothing and [clear] empties a field', () => {
  assert.deepEqual(row({ model_no: '', sku: '  ' }).changes, []);
  assert.deepEqual(row({ model_no: '[clear]' }).payload, { meta_data: [{ key: 'prag_model_no', value: '' }] });
  assert.equal(row({ name: '[clear]' }).errors.length, 1);
});

test('Text too long for Excel is never written back', () => {
  assert.deepEqual(row({ description: TOO_LONG_MARKER }).changes, []);
});

test('Prices are cleaned and checked', () => {
  assert.deepEqual(row({ regular_price: '₦1,250,000' }).payload, { regular_price: '1250000' });
  assert.equal(row({ sale_price: '1000' }).errors[0].key, 'sale_price');
  assert.equal(row({ regular_price: 'call us' }).errors.length, 1);
});

test('Existing images are kept by id; new links are added', () => {
  assert.deepEqual(row({ images: 'https://x.test/a.jpg\nhttps://x.test/b.jpg' }).payload.images, [{ id: 7 }, { src: 'https://x.test/b.jpg' }]);
});

test('Specifications keep their tab id and avoid backslashes', () => {
  assert.equal(readTabs(product.meta_data)[0].content, content);
  const result = row({ specifications: '=== Specifications ===\n<p>a\\b</p>' });
  assert.deepEqual(result.tabs, [{ title: 'Specifications', id: 'spec', content: '<p>a&#92;b</p>' }]);
});

test('Categories match by name, and unknown names are reported', () => {
  assert.deepEqual(row({ categories: 'cables & racks' }).payload.categories, [{ id: 1 }]);
  assert.equal(row({ categories: 'Nope' }).errors.length, 1);
});

test('New products need a name and SKU and start as drafts', () => {
  assert.deepEqual(row({ name: 'New' }, null).errors.map((item) => item.key), ['sku']);
  assert.equal(row({ name: 'New', sku: 'N1' }, null).payload.status, 'draft');
});

test('Read-only fields are never written', () => {
  assert.deepEqual(row({ id: '99', price: '5', total_sales: '8' }).payload, {});
  assert.equal(toCell('id', product), '10');
});
