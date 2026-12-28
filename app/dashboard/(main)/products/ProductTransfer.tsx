'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Download, Loader2, Upload, X } from 'lucide-react';
import { CLEAR_MARKER, MAX_IMPORT_BYTES, PRODUCT_FIELDS, getField, type FieldChange, type FieldError } from '@/lib/productSheet';
import { revalidateProducts } from '@/lib/revalidateFrontend';

interface Filters { search?: string; status?: string; category?: string; stock?: string }
interface PreviewRow { row: number; id: number | null; name: string; isNew: boolean; changes: FieldChange[]; errors: FieldError[] }
interface Preview { fields: string[]; ignoredColumns: string[]; unchanged: number; rows: PreviewRow[] }
interface RowOutcome { row: number; ok: boolean; message?: string }

const primaryBtn = 'inline-flex items-center justify-center gap-2 h-10 px-5 bg-sky-700 text-white rounded-xl text-sm font-medium hover:bg-sky-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const secondaryBtn = 'h-10 px-5 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50';
const headerBtn = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 transition-colors';
const VISIBLE_ROWS = 100;

const errorText = async (res: Response) => String((await res.json().catch(() => null))?.error ?? 'Something went wrong. Please try again.');
const label = (key: string) => getField(key)?.label ?? key;

function Dialog({ title, onClose, locked, footer, children }: { title: string; onClose: () => void; locked: boolean; footer: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(event) => { event.preventDefault(); if (!locked) onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-3xl max-h-[90vh] rounded-2xl bg-white p-0 shadow-xl backdrop:bg-black/50"
    >
      <div className="flex max-h-[90vh] flex-col">
        <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
          <h2 className="text-lg font-bold text-gray-900">{title}</h2>
          <button type="button" onClick={onClose} disabled={locked} aria-label="Close" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-40"><X size={18} /></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5 text-sm text-gray-700">{children}</div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 px-6 py-4">{footer}</div>
      </div>
    </dialog>
  );
}

function ErrorNote({ children }: { children: ReactNode }) {
  return <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 p-3 text-red-700"><AlertCircle size={16} className="mt-0.5 shrink-0" /><div>{children}</div></div>;
}

function ExportDialog({ filters, onClose }: { filters: Filters; onClose: () => void }) {
  const choices = PRODUCT_FIELDS.filter((field) => field.key !== 'id');
  const groups = [...new Set(choices.map((field) => field.group))];
  const hasFilters = Boolean(filters.search || filters.category || filters.stock || (filters.status && filters.status !== 'any'));
  const [selected, setSelected] = useState(() => new Set(choices.map((field) => field.key)));
  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [filteredOnly, setFilteredOnly] = useState(hasFilters);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function setKeys(keys: string[], on: boolean) {
    setSelected((previous) => {
      const next = new Set(previous);
      for (const key of keys) { if (on) next.add(key); else next.delete(key); }
      return next;
    });
  }

  async function download() {
    setBusy(true);
    setError('');
    try {
      const qs = new URLSearchParams({ format, fields: [...selected].join(',') });
      if (filteredOnly) for (const [key, value] of Object.entries(filters)) if (value) qs.set(key, value);
      const res = await fetch(`/api/products/export?${qs}`, { cache: 'no-store' });
      if (!res.ok) { setError(await errorText(res)); return; }
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `products-${new Date().toISOString().slice(0, 10)}.${format}`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      onClose();
    } catch {
      setError('The download was interrupted. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <Dialog title="Export products" onClose={onClose} locked={busy} footer={<>
      <button type="button" onClick={onClose} disabled={busy} className={secondaryBtn}>Cancel</button>
      <button type="button" onClick={download} disabled={busy || selected.size === 0} className={primaryBtn}>
        {busy ? <><Loader2 size={15} className="animate-spin" /> Preparing file...</> : <><Download size={15} /> Export {selected.size} fields</>}
      </button>
    </>}>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>Choose the fields to include. Product ID is always added so the file can be imported again.</p>
        <div className="flex gap-3 font-medium text-sky-700">
          <button type="button" onClick={() => setKeys(choices.map((field) => field.key), true)} className="hover:underline">Select all</button>
          <button type="button" onClick={() => setSelected(new Set())} className="hover:underline">Clear all</button>
        </div>
      </div>
      {groups.map((group) => {
        const fields = choices.filter((field) => field.group === group);
        const all = fields.every((field) => selected.has(field.key));
        return (
          <fieldset key={group} className="rounded-xl border border-gray-100 p-4">
            <legend className="px-1">
              <label className="flex items-center gap-2 font-semibold text-gray-900">
                <input type="checkbox" checked={all} onChange={() => setKeys(fields.map((field) => field.key), !all)} /> {group}
              </label>
            </legend>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
              {fields.map((field) => (
                <label key={field.key} className="flex items-center gap-2">
                  <input type="checkbox" checked={selected.has(field.key)} onChange={(event) => setKeys([field.key], event.target.checked)} />
                  <span>{field.label}{field.readOnly && <span className="text-gray-400"> (export only)</span>}</span>
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        <label className="flex items-center gap-2"><input type="radio" name="format" checked={format === 'xlsx'} onChange={() => setFormat('xlsx')} /> Excel (.xlsx)</label>
        <label className="flex items-center gap-2"><input type="radio" name="format" checked={format === 'csv'} onChange={() => setFormat('csv')} /> CSV (.csv)</label>
        {hasFilters && <label className="flex items-center gap-2"><input type="checkbox" checked={filteredOnly} onChange={(event) => setFilteredOnly(event.target.checked)} /> Only products matching the current filters</label>}
      </div>
    </Dialog>
  );
}

function ImportDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [phase, setPhase] = useState<'choose' | 'checking' | 'review' | 'saving' | 'done'>('choose');
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [included, setIncluded] = useState<Set<string>>(new Set());
  const [outcomes, setOutcomes] = useState<RowOutcome[]>([]);
  const [total, setTotal] = useState(0);
  const locked = phase === 'saving';

  async function check(file: File) {
    setError('');
    if (file.size > MAX_IMPORT_BYTES) { setError('The file is larger than 4 MB. Export fewer fields or save it as .xlsx.'); return; }
    setFileName(file.name);
    setPhase('checking');
    try {
      const body = new FormData();
      body.append('file', file);
      const res = await fetch('/api/products/import', { method: 'POST', body });
      if (!res.ok) { setError(await errorText(res)); setPhase('choose'); return; }
      const data = await res.json() as Preview;
      setPreview(data);
      setIncluded(new Set(data.fields));
      setPhase('review');
    } catch {
      setError('The file could not be checked. Please try again.');
      setPhase('choose');
    }
  }

  // An ID problem always blocks a row; other problems matter only if their field is included.
  const rows = (preview?.rows ?? []).map((row) => ({
    ...row,
    changes: row.changes.filter((change) => included.has(change.key)),
    errors: row.errors.filter((item) => item.key === 'id' || row.isNew || included.has(item.key)),
  })).filter((row) => row.changes.length > 0 || row.errors.length > 0);
  const ready = rows.filter((row) => row.errors.length === 0);
  const blocked = rows.filter((row) => row.errors.length > 0);
  const newCount = ready.filter((row) => row.isNew).length;
  const failed = outcomes.filter((outcome) => !outcome.ok);
  const rowName = (number: number) => preview?.rows.find((row) => row.row === number)?.name || 'Unnamed product';

  async function apply() {
    setPhase('saving');
    setTotal(ready.length);
    const done: RowOutcome[] = [];
    // New images are downloaded by WordPress, which is slow, so those groups are smaller.
    const size = ready.some((row) => row.changes.some((change) => change.key === 'images')) ? 4 : 10;
    for (let i = 0; i < ready.length; i += size) {
      const group = ready.slice(i, i + size);
      let stopped = '';
      try {
        const res = await fetch('/api/products/import/apply', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rows: group.map((row) => ({ row: row.row, id: row.id, cells: Object.fromEntries(row.changes.map((change) => [change.key, change.to])) })) }),
        });
        if (res.ok) done.push(...(await res.json() as { results: RowOutcome[] }).results);
        else {
          stopped = await errorText(res);
          done.push(...group.map((row) => ({ row: row.row, ok: false, message: stopped })));
        }
      } catch {
        stopped = 'The connection was lost, so it is not known whether this row was saved.';
        done.push(...group.map((row) => ({ row: row.row, ok: false, message: stopped })));
      }
      setOutcomes([...done]);
      if (stopped) {
        done.push(...ready.slice(i + size).map((row) => ({ row: row.row, ok: false, message: 'Not attempted because the import stopped.' })));
        break;
      }
    }
    setOutcomes([...done]);
    try { await revalidateProducts(); } catch { /* the sites also refresh by themselves within minutes */ }
    setPhase('done');
    router.refresh();
  }

  return (
    <Dialog title="Import products" onClose={onClose} locked={locked} footer={
      phase === 'review' ? <>
        <button type="button" onClick={() => { setPreview(null); setPhase('choose'); }} className={secondaryBtn}>Choose another file</button>
        <button type="button" onClick={apply} disabled={ready.length === 0} className={primaryBtn}><Upload size={15} /> Import {ready.length} {ready.length === 1 ? 'product' : 'products'}</button>
      </> : <button type="button" onClick={onClose} disabled={locked} className={secondaryBtn}>{phase === 'done' ? 'Close' : 'Cancel'}</button>
    }>
      {error && <ErrorNote>{error}</ErrorNote>}

      {phase === 'choose' && <>
        <p>Upload an Excel or CSV file. You will see every change before anything is saved.</p>
        <input type="file" accept=".xlsx,.csv" aria-label="Product file" onChange={(event) => { const file = event.target.files?.[0]; if (file) void check(file); }}
          className="block w-full rounded-xl border border-dashed border-gray-300 p-6 file:mr-4 file:rounded-lg file:border-0 file:bg-sky-700 file:px-4 file:py-2 file:text-sm file:font-medium file:text-white" />
        <ul className="list-disc space-y-1 pl-5 text-gray-500">
          <li>Start from an exported file so the column names match.</li>
          <li>Products are matched by Product ID, then by SKU. A row with no ID and a new SKU creates a product, as a draft unless Status is filled in.</li>
          <li>Empty cells change nothing. To empty a field, type {CLEAR_MARKER} in the cell.</li>
          <li>Products missing from the file are left alone. Nothing is deleted.</li>
          <li>Put several categories or tags in one cell with | between them, and image links on separate lines.</li>
        </ul>
      </>}

      {phase === 'checking' && <p className="flex items-center gap-2 py-8" role="status"><Loader2 size={16} className="animate-spin" /> Comparing {fileName} with your products...</p>}

      {phase === 'review' && preview && <>
        <p><strong>{ready.length - newCount}</strong> to update, <strong>{newCount}</strong> to create, <strong>{blocked.length}</strong> with problems, <strong>{preview.unchanged}</strong> unchanged.</p>
        {preview.ignoredColumns.length > 0 && <p className="text-amber-700">Columns not recognised and ignored: {preview.ignoredColumns.join(', ')}</p>}
        <fieldset className="rounded-xl border border-gray-100 p-4">
          <legend className="px-1 font-semibold text-gray-900">Fields to import</legend>
          <div className="mb-3 flex gap-3 font-medium text-sky-700">
            <button type="button" onClick={() => setIncluded(new Set(preview.fields))} className="hover:underline">Select all</button>
            <button type="button" onClick={() => setIncluded(new Set())} className="hover:underline">Clear all</button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {preview.fields.map((key) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={included.has(key)} onChange={(event) => setIncluded((previous) => {
                  const next = new Set(previous);
                  if (event.target.checked) next.add(key); else next.delete(key);
                  return next;
                })} /> {label(key)}
              </label>
            ))}
          </div>
        </fieldset>
        {blocked.length > 0 && <ErrorNote>
          <p className="font-semibold">These rows will not be imported</p>
          <ul className="mt-1 space-y-1">{blocked.slice(0, VISIBLE_ROWS).map((row) => <li key={row.row}>Row {row.row}, {row.name || 'unnamed product'}: {row.errors.map((item) => `${label(item.key)}: ${item.message}`).join('. ')}</li>)}</ul>
          {blocked.length > VISIBLE_ROWS && <p className="mt-1">and {blocked.length - VISIBLE_ROWS} more</p>}
        </ErrorNote>}
        {ready.length === 0 ? <p>There is nothing to import with these fields.</p> : <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
          {ready.slice(0, VISIBLE_ROWS).map((row) => (
            <li key={row.row} className="space-y-1.5 p-4">
              <p className="font-semibold text-gray-900">{row.name} <span className="font-normal text-gray-400">{row.isNew ? 'New product' : `#${row.id}`}</span></p>
              {row.changes.map((change) => (
                <p key={change.key} className="line-clamp-2 break-words text-xs">
                  <span className="font-medium">{label(change.key)}:</span>{' '}
                  {!row.isNew && <><span className="text-gray-400 line-through">{change.from.slice(0, 120) || 'empty'}</span>{' → '}</>}
                  <span className="text-green-700">{change.to === CLEAR_MARKER ? 'emptied' : change.to.slice(0, 120)}</span>
                </p>
              ))}
            </li>
          ))}
          {ready.length > VISIBLE_ROWS && <li className="p-4 text-gray-500">and {ready.length - VISIBLE_ROWS} more products</li>}
        </ul>}
      </>}

      {phase === 'saving' && <div className="space-y-3 py-8" role="status">
        <p className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Saving {outcomes.length} of {total}. Keep this window open.</p>
        <progress className="w-full" value={outcomes.length} max={total} />
      </div>}

      {phase === 'done' && <>
        <p className="flex items-center gap-2 rounded-xl border border-green-100 bg-green-50 p-3 text-green-700" role="status"><CheckCircle2 size={16} /> {outcomes.length - failed.length} of {total} products saved.</p>
        {failed.length > 0 && <ErrorNote>
          <p className="font-semibold">{failed.length} not fully saved</p>
          <ul className="mt-1 space-y-1">{failed.map((outcome) => <li key={outcome.row}>Row {outcome.row}, {rowName(outcome.row)}: {outcome.message}</li>)}</ul>
          <p className="mt-2">Import the same file again to retry. Rows already saved will be skipped.</p>
        </ErrorNote>}
      </>}
    </Dialog>
  );
}

export default function ProductTransfer({ filters }: { filters: Filters }) {
  const [open, setOpen] = useState<'export' | 'import' | null>(null);
  return (
    <>
      <button type="button" onClick={() => setOpen('export')} className={headerBtn}><Download size={13} /> Export</button>
      <button type="button" onClick={() => setOpen('import')} className={headerBtn}><Upload size={13} /> Import</button>
      {open === 'export' && <ExportDialog filters={filters} onClose={() => setOpen(null)} />}
      {open === 'import' && <ImportDialog onClose={() => setOpen(null)} />}
    </>
  );
}
