/* eslint-disable @typescript-eslint/no-require-imports */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../lib/accessPolicy.ts'), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const policy = { exports: {} };
vm.runInNewContext(code, { exports: policy.exports });
const { resolvePermissions, canOpenDashboard, canUseModule, firstB2CRoute } = policy.exports;
function store(users = {}) {
  return { users, roleModuleVisibility: {
    author: { media: true, blog: true, dashboard: false, products: false },
    editor: { blog: true }, shop_manager: { products: true, orders: true, dashboard: true },
  } };
}

test('Author can use media/blog, and cannot open other pages or modules', () => {
  const access = resolvePermissions(261, ['author', 'editor'], store());
  assert.equal(access.b2c, true);
  assert.equal(access.b2b, false);
  assert.equal(firstB2CRoute(access), '/dashboard/media');
  for (const url of ['/dashboard/media', '/dashboard/blog', '/dashboard/blog/new', '/dashboard/blog/123']) assert.equal(canOpenDashboard(access, url), true, url);
  for (const url of ['/dashboard', '/dashboard/orders', '/dashboard/customers', '/dashboard/products', '/dashboard/settings', '/dashboard/pages', '/dashboard/admin-settings', '/dashboard/b2b']) assert.equal(canOpenDashboard(access, url), false, url);
  assert.equal(canUseModule(access, 'orders'), false);
});

test('Unknown and customer roles never acquire permissions from an empty list', () => {
  for (const role of ['customer', 'subscriber', 'unknown']) {
    const access = resolvePermissions(2, [role], store());
    assert.equal(access.active, false);
    assert.equal(access.b2c, false);
    assert.equal(canOpenDashboard(access, '/dashboard/media'), false);
  }
});

test('Per-user modules narrow the role; they cannot grant extra access', () => {
  const access = resolvePermissions(2, ['author'], store({ 2: { active: true, portals: ['b2c'], b2cModules: ['blog', 'orders'] } }));
  assert.equal(canOpenDashboard(access, '/dashboard/blog'), true);
  assert.equal(canOpenDashboard(access, '/dashboard/media'), false);
  assert.equal(canOpenDashboard(access, '/dashboard/orders'), false);
});

test('Role defaults with zero enabled modules remain denied', () => {
  const config = store(); config.roleModuleVisibility.author = { blog: false, media: false };
  const access = resolvePermissions(2, ['author'], config);
  assert.equal(access.active, false);
  assert.equal(firstB2CRoute(access), '/portal');
});

test('Deactivation and portal removal apply immediately', () => {
  for (const state of [{ active: false, portals: ['b2c', 'b2b'] }, { active: true, portals: [] }]) {
    const access = resolvePermissions(2, ['author'], store({ 2: state }));
    assert.equal(canOpenDashboard(access, '/dashboard/media'), false);
    assert.equal(canOpenDashboard(access, '/dashboard/b2b'), false);
  }
});

test('Multiple WordPress roles are additive and explicit restrictions still win', () => {
  const config = store({ 2: { active: true, portals: ['b2c'], b2cModules: ['media', 'blog'] } });
  const access = resolvePermissions(2, ['author', 'shop_manager'], config);
  assert.equal(canOpenDashboard(access, '/dashboard/orders'), false);
  assert.equal(canOpenDashboard(access, '/dashboard/media'), true);
});

test('B2B grants respect the selected portal and sections', () => {
  const access = resolvePermissions(2, ['shop_manager'], store({ 2: { active: true, portals: ['b2b'], b2bSections: ['enquiries'] } }));
  assert.equal(canOpenDashboard(access, '/dashboard/products'), false);
  assert.equal(canOpenDashboard(access, '/dashboard/b2b/enquiries'), true);
  assert.equal(canOpenDashboard(access, '/dashboard/b2b/distributors'), false);
  assert.equal(canOpenDashboard(access, '/dashboard/b2b/access'), false);
});

test('Administrator status still requires an active account and portal assignment', () => {
  const admin = resolvePermissions(2, ['administrator'], store());
  assert.equal(canOpenDashboard(admin, '/dashboard/admin-settings'), true);
  const disabled = resolvePermissions(2, ['administrator'], store({ 2: { active: false, portals: ['b2c'] } }));
  assert.equal(canOpenDashboard(disabled, '/dashboard/admin-settings'), false);
});
