import type { AdminConfigStore, AdminModuleKey, B2BSectionKey, ManagedUserState } from './adminStore';

export interface PortalPermissions {
  active: boolean;
  superAdmin: boolean;
  modules: AdminModuleKey[];
  sections: B2BSectionKey[] | null;
  b2c: boolean;
  b2b: boolean;
  marketingIntegrationsAccess: 'none' | 'view' | 'manage';
  marketingScriptsAccess: 'none' | 'view' | 'manage';
}

export const MODULE_ROUTES: Record<AdminModuleKey, string> = {
  dashboard: '/dashboard', products: '/dashboard/products', media: '/dashboard/media',
  orders: '/dashboard/orders', reports: '/dashboard/reports', customers: '/dashboard/customers',
  blog: '/dashboard/blog', pages: '/dashboard/pages', stores: '/dashboard/stores',
  shipping: '/dashboard/shipping', siteSettings: '/dashboard/settings', adminSettings: '/dashboard/admin-settings',
  marketingIntegrations: '/dashboard/marketing-integrations',
};

export function resolvePermissions(id: number, roles: string[], store: AdminConfigStore): PortalPermissions {
  const normalized = roles.map(role => role.toLowerCase());
  const superAdmin = normalized.includes('administrator');
  const state: ManagedUserState = store.users[String(id)] ?? { active: true, portals: ['b2c'] };
  const roleModules = Object.keys(MODULE_ROUTES).filter(key => superAdmin || normalized.some(role => store.roleModuleVisibility[role]?.[key as AdminModuleKey] === true)) as AdminModuleKey[];
  const modules = superAdmin || !state.b2cModules?.length
    ? roleModules : roleModules.filter(key => state.b2cModules!.includes(key));
  const roleMarketingAccess = normalized.reduce<'none' | 'view' | 'manage'>((level, role) => {
    const next = store.roleMarketingIntegrationsAccess?.[role] ?? 'none';
    return next === 'manage' || (next === 'view' && level === 'none') ? next : level;
  }, 'none');
  const inviteExpiry = state.marketingAgencyInviteExpiresAt ? Date.parse(state.marketingAgencyInviteExpiresAt) : Number.POSITIVE_INFINITY;
  const inviteIsActive = state.marketingAgencyInviteActive === true && Number.isFinite(inviteExpiry) && inviteExpiry > Date.now();
  const marketingIntegrationsAccess = superAdmin ? 'manage'
    : state.marketingAgencyInvite
      ? inviteIsActive ? state.marketingIntegrationsAccess ?? 'none' : 'none'
      : state.marketingIntegrationsAccess ?? roleMarketingAccess;
  const marketingScriptsAccess = superAdmin ? 'manage'
    : state.marketingAgencyInvite
      ? inviteIsActive ? state.marketingScriptsAccess ?? 'none' : 'none'
      : state.marketingScriptsAccess ?? 'none';
  const staff = superAdmin || roleModules.length > 0 || (state.active && (marketingIntegrationsAccess !== 'none' || marketingScriptsAccess !== 'none'));
  const accessibleModules = (marketingIntegrationsAccess !== 'none' || marketingScriptsAccess !== 'none') && state.active && staff
    ? Array.from(new Set([...modules, 'marketingIntegrations' as AdminModuleKey]))
    : modules;
  return {
    active: state.active && staff, superAdmin, modules: accessibleModules,
    sections: state.b2bSections?.length ? state.b2bSections : null,
    b2c: state.active && staff && (
      (state.portals.includes('b2c') && modules.length > 0)
      || marketingIntegrationsAccess !== 'none'
      || marketingScriptsAccess !== 'none'
    ),
    b2b: state.active && staff && state.portals.includes('b2b'),
    marketingIntegrationsAccess: state.active && staff ? marketingIntegrationsAccess : 'none',
    marketingScriptsAccess: state.active && staff ? marketingScriptsAccess : 'none',
  };
}

export function canUseModule(access: PortalPermissions, module: AdminModuleKey) {
  if (module === 'marketingIntegrations') return access.active && (access.marketingIntegrationsAccess !== 'none' || access.marketingScriptsAccess !== 'none');
  return access.b2c && access.modules.includes(module) && (module !== 'adminSettings' || access.superAdmin);
}

export function canUseSection(access: PortalPermissions, section: string) {
  if (!access.b2b) return false;
  if (access.superAdmin || access.sections === null) return true;
  return access.sections.includes(section as B2BSectionKey);
}

export function firstB2CRoute(access: PortalPermissions) {
  return access.b2c ? MODULE_ROUTES[access.modules[0]] : '/portal';
}

export function canOpenDashboard(access: PortalPermissions, pathname: string) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts[1] === 'b2b') {
    const section = parts[2] || 'overview';
    // These screens expose credentials or account administration.
    if (['super-settings', 'settings', 'scripts', 'smtp', 'forms', 'access', 'launch', 'audit'].includes(section)) {
      return access.b2b && access.superAdmin;
    }
    return canUseSection(access, section);
  }
  const moduleKey = parts[1] ? Object.entries(MODULE_ROUTES).find(([, route]) => route === `/dashboard/${parts[1]}`)?.[0] : 'dashboard';
  if (parts[1] === 'docs') return canUseModule(access, 'products');
  if (parts[1] === 'marketing-integrations') return access.marketingIntegrationsAccess !== 'none' || access.marketingScriptsAccess !== 'none';
  if (parts[1] === 'marketing-agency-access') return access.modules.includes('blog');
  return moduleKey ? canUseModule(access, moduleKey as AdminModuleKey) : false;
}
