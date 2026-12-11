'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, Save } from 'lucide-react';

type Delivery = 'direct' | 'gtm' | 'off';
type Provider = { enabled: boolean; delivery: Delivery; id: string };
type SiteConfig = { migrated: boolean; providers: Record<string, Provider> };
type Scripts = { head: string; body: string; footer: string };

const providers = [
  { key: 'gtm', name: 'Google Tag Manager', description: 'Loads PRAG’s approved web container.', label: 'Container ID', placeholder: 'GTM-XXXXXXX', direct: true },
  { key: 'ga4', name: 'Google Analytics 4', description: 'Measures visits and website events.', label: 'Measurement ID', placeholder: 'G-XXXXXXXXXX', direct: true },
  { key: 'meta', name: 'Meta Pixel', description: 'Supports Facebook and Instagram measurement.', label: 'Pixel ID', placeholder: '123456789012345', direct: true },
  { key: 'tiktok', name: 'TikTok Pixel', description: 'Measures TikTok campaign activity.', label: 'Pixel ID', placeholder: 'CXXXXXXXXXXXXX', direct: true },
  { key: 'snapchat', name: 'Snap Pixel', description: 'Measures Snapchat campaign activity.', label: 'Pixel ID', placeholder: 'xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx', direct: true },
  { key: 'googleAds', name: 'Google Ads', description: 'Configure conversion tracking and remarketing in PRAG’s GTM container.', direct: false },
  { key: 'linkedin', name: 'LinkedIn Insight Tag', description: 'Configure the tag in PRAG’s GTM container.', direct: false },
  { key: 'pinterest', name: 'Pinterest Tag', description: 'Configure the tag in PRAG’s GTM container.', direct: false },
  { key: 'x', name: 'X Pixel', description: 'Configure the tag in PRAG’s GTM container.', direct: false },
  { key: 'reddit', name: 'Reddit Pixel', description: 'Configure the tag in PRAG’s GTM container.', direct: false },
  { key: 'microsoftAds', name: 'Microsoft Advertising UET', description: 'Configure the tag in PRAG’s GTM container.', direct: false },
  { key: 'other', name: 'Other agency approved platforms', description: 'Configure approved tags in PRAG’s GTM container.', direct: false },
] as const;

const initial = (): SiteConfig => ({ migrated: false, providers: Object.fromEntries(providers.map(({ key }) => [key, { enabled: false, delivery: 'off', id: '' }])) });

export default function MarketingIntegrationsClient() {
  const [site, setSite] = useState<'corporate' | 'shop'>('corporate');
  const [sites, setSites] = useState<Record<'corporate' | 'shop', SiteConfig>>({ corporate: initial(), shop: initial() });
  const [scriptInventory, setScriptInventory] = useState<Record<'corporate' | 'shop', Record<string, string[]>>>({ corporate: {}, shop: {} });
  const [access, setAccess] = useState<'none' | 'view' | 'manage'>('view');
  const [scriptsAccess, setScriptsAccess] = useState<'none' | 'view' | 'manage'>('none');
  const [activeTab, setActiveTab] = useState<'integrations' | 'scripts'>('integrations');
  const [scripts, setScripts] = useState<Record<'corporate' | 'shop', Scripts>>({ corporate: { head: '', body: '', footer: '' }, shop: { head: '', body: '', footer: '' } });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const config = sites[site];

  useEffect(() => {
    fetch('/api/admin/marketing-integrations', { cache: 'no-store' })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not load settings.');
        setSites(data.sites);
        setScriptInventory(data.scriptInventory ?? { corporate: {}, shop: {} });
        setAccess(data.access);
        setScriptsAccess(data.scriptsAccess ?? 'none');
        if (data.access === 'none' && data.scriptsAccess && data.scriptsAccess !== 'none') setActiveTab('scripts');
        if (data.scriptsAccess && data.scriptsAccess !== 'none') {
          const response = await fetch('/api/admin/marketing-integrations/scripts', { cache: 'no-store' });
          const scriptData = await response.json();
          if (!response.ok) throw new Error(scriptData.error || 'Could not load existing script fields.');
          setScripts(scriptData.sites);
        }
      })
      .catch((error) => setMessage(error instanceof Error ? error.message : 'Could not load settings.'))
      .finally(() => setLoading(false));
  }, []);

  const configuredCount = useMemo(() => providers.filter(({ key }) => {
    const item = config.providers[key];
    return item.enabled && (item.delivery === 'gtm' || (item.delivery === 'direct' && Boolean(item.id.trim())));
  }).length, [config]);

  function updateProvider(key: string, updates: Partial<Provider>) {
    setSites((current) => ({
      ...current,
      [site]: { ...current[site], providers: { ...current[site].providers, [key]: { ...current[site].providers[key], ...updates } } },
    }));
  }

  async function save() {
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/admin/marketing-integrations', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site, config }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save settings.');
      setSites((current) => ({ ...current, [site]: data.config }));
      setMessage('Settings saved. Frontends will read this configuration on their next load.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  }

  async function saveScripts() {
    setSaving(true); setMessage('');
    try {
      const response = await fetch('/api/admin/marketing-integrations/scripts', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ site, scripts: scripts[site] }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not save custom scripts.');
      setScripts((current) => ({ ...current, [site]: data.scripts }));
      setMessage('Custom scripts saved.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save custom scripts.'); }
    finally { setSaving(false); }
  }

  if (loading) return <div className="p-8 text-sm text-gray-500">Loading marketing settings…</div>;
  return (
    <div className="max-w-5xl space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Marketing Integrations</h1>
        <p className="mt-1 text-sm text-gray-500">Configure browser tracking for each PRAG website. IDs are validated when saved.</p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-4">
        <div className="flex gap-2" role="tablist" aria-label="Website">
          {(['corporate', 'shop'] as const).map((key) => <button key={key} type="button" role="tab" aria-selected={site === key} onClick={() => setSite(key)} className={`rounded-xl px-4 py-2 text-sm font-medium ${site === key ? 'bg-sky-700 text-white' : 'bg-gray-100 text-gray-700'}`}>{key === 'corporate' ? 'Corporate Website' : 'Online Shop'}</button>)}
        </div>
        <p className="text-sm text-gray-500">{configuredCount} configured · {config.migrated ? 'Settings migrated' : 'Legacy settings shown'}</p>
      </div>
      <div className="flex gap-2" role="tablist" aria-label="Marketing settings">
        {access !== 'none' && <button type="button" role="tab" aria-selected={activeTab === 'integrations'} onClick={() => setActiveTab('integrations')} className={`rounded-xl px-4 py-2 text-sm font-medium ${activeTab === 'integrations' ? 'bg-sky-700 text-white' : 'bg-gray-100 text-gray-700'}`}>Integrations</button>}
        {scriptsAccess !== 'none' && <button type="button" role="tab" aria-selected={activeTab === 'scripts'} onClick={() => setActiveTab('scripts')} className={`rounded-xl px-4 py-2 text-sm font-medium ${activeTab === 'scripts' ? 'bg-sky-700 text-white' : 'bg-gray-100 text-gray-700'}`}>Custom Scripts</button>}
      </div>
      <div className={activeTab === 'integrations' && access !== 'none' ? 'space-y-6' : 'hidden'}>
      {config.providers.gtm?.enabled && config.providers.gtm.delivery === 'direct' && config.providers.ga4?.enabled && config.providers.ga4.delivery === 'direct' && <aside className="rounded-xl border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">GA4 Direct and GTM are both enabled. They can coexist when GTM handles other tags. Before activation, PRAG’s agency must confirm the published container does not also load this GA4 measurement ID or send the same events.</aside>}
      {Object.keys(scriptInventory[site]).length > 0 && <aside className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900"><strong>Legacy custom scripts may load marketing tags:</strong> {Object.entries(scriptInventory[site]).map(([source, matches]) => `${source} (${matches.join(', ')})`).join('; ')}. Review these fields during migration and avoid duplicate tags.</aside>}
      <div className="space-y-3">
        {providers.map((provider) => {
          const item = config.providers[provider.key] ?? { enabled: false, delivery: 'off' as Delivery, id: '' };
          const configured = item.enabled && (item.delivery === 'gtm' || (item.delivery === 'direct' && Boolean(item.id.trim())));
          return <section key={provider.key} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2"><h2 className="font-semibold text-gray-900">{provider.name}</h2><span className={`rounded-full px-2 py-0.5 text-xs ${configured ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{configured ? 'Configured' : 'Not configured'}</span></div>
                <p className="mt-1 text-sm text-gray-500">{provider.description}</p>
                <p className="mt-1 text-xs text-gray-400">Connection method: {item.delivery === 'direct' ? 'Direct website loader' : item.delivery === 'gtm' ? 'PRAG-owned GTM container' : 'Off'}</p>
              </div>
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <input type="checkbox" checked={item.enabled} disabled={access !== 'manage'} onChange={(e) => updateProvider(provider.key, { enabled: e.target.checked, delivery: e.target.checked ? (provider.direct ? 'direct' : 'gtm') : 'off' })} /> Enabled
              </label>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-gray-700">Delivery mode
                <select className="w-full rounded-lg border border-gray-200 p-2.5" disabled={access !== 'manage' || !item.enabled} value={item.delivery} onChange={(e) => updateProvider(provider.key, { delivery: e.target.value as Delivery, id: e.target.value === 'direct' ? item.id : '' })}>
                  <option value="off">Off</option>{provider.direct && <option value="direct">Direct</option>}{provider.key !== 'gtm' && <option value="gtm">Managed in GTM</option>}
                </select>
              </label>
              {provider.direct && <label className="space-y-1 text-sm font-medium text-gray-700">{provider.label}
                <input className="w-full rounded-lg border border-gray-200 p-2.5 font-mono" disabled={access !== 'manage' || !item.enabled || item.delivery !== 'direct'} value={item.id} placeholder={provider.placeholder} onChange={(e) => updateProvider(provider.key, { id: e.target.value })} />
              </label>}
            </div>
          </section>;
        })}
      </div>
      <aside className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Off stops website-managed delivery. PRAG’s agency must also disable any matching tag published inside PRAG’s GTM container. For providers that remain Direct, the agency must avoid publishing a duplicate tag in GTM.</aside>
      <aside className="rounded-xl border border-sky-100 bg-sky-50 p-4 text-sm text-sky-900">Direct tags and the GTM container will load only after consent. Proposed mapping: GA4 → Analytics; advertising pixels and advertising tags → Marketing. GTM loads when a configured provider category is accepted, and every tag in the container must enforce its own category. PRAG must approve this mapping before production activation.</aside>
      {message && <p role="status" className="flex items-center gap-2 text-sm text-gray-700">{message.includes('saved') ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}{message}</p>}
      {access === 'manage' && <button type="button" onClick={() => void save()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{saving ? 'Saving…' : 'Save settings'}</button>}
      </div>
      {scriptsAccess !== 'none' && <div className={activeTab === 'scripts' ? 'space-y-4' : 'hidden'}>
        <aside className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">These are existing legacy script fields for the selected site. They can execute arbitrary page code; edit only PRAG-approved snippets. Saves are audited without recording script contents.</aside>
        {(['head', 'body', 'footer'] as const).map((key) => <label key={key} className="block space-y-2 rounded-2xl border border-gray-100 bg-white p-5 text-sm font-medium text-gray-700">{key[0].toUpperCase() + key.slice(1)} scripts
          <textarea value={scripts[site][key]} disabled={scriptsAccess !== 'manage'} onChange={(event) => setScripts((current) => ({ ...current, [site]: { ...current[site], [key]: event.target.value } }))} rows={8} spellCheck={false} className="w-full rounded-lg border border-gray-200 p-3 font-mono text-xs" />
        </label>)}
        {message && <p role="status" className="flex items-center gap-2 text-sm text-gray-700">{message.includes('saved') ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}{message}</p>}
        {scriptsAccess === 'manage' && <button type="button" onClick={() => void saveScripts()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-sky-700 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60">{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{saving ? 'Saving…' : 'Save scripts'}</button>}
      </div>}
    </div>
  );
}
