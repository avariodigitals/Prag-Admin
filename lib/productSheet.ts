// Shared by the product form, the export/import API and its dialogs. Keep it free of
// server-only imports: the browser uses the field list.

export const MODEL_NO_META_KEY = 'prag_model_no';
const TABS_META_KEY = 'yikes_woo_products_tabs';

/** Blank cells leave a product unchanged, so emptying a field has to be explicit. */
export const CLEAR_MARKER = '[clear]';
/** Excel cannot hold more than this in one cell. */
export const XLSX_CELL_LIMIT = 32767;
export const TOO_LONG_MARKER = '[too long for Excel - export as CSV to get this value]';
export const MAX_IMPORT_BYTES = 4 * 1024 * 1024;

const LIST_SEPARATOR = ' | ';

interface Meta { key: string; value: unknown }
export interface Term { id: number; name: string; slug: string }
export interface ProductTab { title: string; id: string; content: string }
interface SheetAttribute { id: number; name: string; options: string[]; visible?: boolean; variation?: boolean }

export interface SheetProduct {
  id: number;
  meta_data?: Meta[];
  categories?: Term[];
  tags?: Term[];
  images?: { id: number; src: string; alt?: string }[];
  attributes?: SheetAttribute[];
  dimensions?: { length?: string; width?: string; height?: string };
  documents?: { title: string; url: string }[];
  [key: string]: unknown;
}

export interface Lookups { categories: Term[]; tags: Term[] }

type Kind =
  | 'text' | 'html' | 'price' | 'number' | 'integer' | 'boolean' | 'enum' | 'date' | 'ids'
  | 'model' | 'dimension' | 'terms' | 'images' | 'imageAlts' | 'attributes' | 'tabs' | 'documents';

export interface SheetField {
  key: string;
  label: string;
  group: string;
  kind: Kind;
  /** Exported for reference; ignored on import. */
  readOnly?: boolean;
  required?: boolean;
  options?: string[];
  aliases?: string[];
}

export const PRODUCT_FIELDS: SheetField[] = [
  { key: 'id', label: 'Product ID', group: 'Basics', kind: 'integer', readOnly: true, aliases: ['id'] },
  { key: 'name', label: 'Product Name', group: 'Basics', kind: 'text', required: true, aliases: ['name'] },
  { key: 'model_no', label: 'Model No', group: 'Basics', kind: 'model', aliases: ['model number', 'model'] },
  { key: 'sku', label: 'SKU', group: 'Basics', kind: 'text' },
  { key: 'global_unique_id', label: 'GTIN / Barcode', group: 'Basics', kind: 'text', aliases: ['gtin', 'barcode'] },
  { key: 'slug', label: 'Slug', group: 'Basics', kind: 'text', required: true },
  { key: 'status', label: 'Status', group: 'Basics', kind: 'enum', options: ['publish', 'draft', 'pending', 'private'] },
  { key: 'featured', label: 'Featured', group: 'Basics', kind: 'boolean' },
  { key: 'catalog_visibility', label: 'Catalogue Visibility', group: 'Basics', kind: 'enum', options: ['visible', 'catalog', 'search', 'hidden'] },
  { key: 'categories', label: 'Categories', group: 'Basics', kind: 'terms' },
  { key: 'tags', label: 'Tags', group: 'Basics', kind: 'terms' },

  { key: 'short_description', label: 'Short Description', group: 'Content', kind: 'html' },
  { key: 'description', label: 'Full Description', group: 'Content', kind: 'html', aliases: ['description'] },
  { key: 'specifications', label: 'Specifications', group: 'Content', kind: 'tabs' },
  { key: 'attributes', label: 'Attributes', group: 'Content', kind: 'attributes' },
  { key: 'images', label: 'Images', group: 'Content', kind: 'images', aliases: ['image urls'] },
  { key: 'image_alts', label: 'Image Alt Text', group: 'Content', kind: 'imageAlts', readOnly: true },
  { key: 'documents', label: 'Documents', group: 'Content', kind: 'documents', readOnly: true },
  { key: 'purchase_note', label: 'Purchase Note', group: 'Content', kind: 'html' },

  { key: 'regular_price', label: 'Regular Price', group: 'Price and stock', kind: 'price' },
  { key: 'sale_price', label: 'Sale Price', group: 'Price and stock', kind: 'price' },
  { key: 'price', label: 'Current Price', group: 'Price and stock', kind: 'price', readOnly: true },
  { key: 'date_on_sale_from', label: 'Sale Start Date', group: 'Price and stock', kind: 'date' },
  { key: 'date_on_sale_to', label: 'Sale End Date', group: 'Price and stock', kind: 'date' },
  { key: 'stock_status', label: 'Stock Status', group: 'Price and stock', kind: 'enum', options: ['instock', 'outofstock', 'onbackorder'] },
  { key: 'manage_stock', label: 'Manage Stock', group: 'Price and stock', kind: 'boolean' },
  { key: 'stock_quantity', label: 'Stock Quantity', group: 'Price and stock', kind: 'integer' },
  { key: 'low_stock_amount', label: 'Low Stock Alert', group: 'Price and stock', kind: 'integer' },
  { key: 'backorders', label: 'Backorders', group: 'Price and stock', kind: 'enum', options: ['no', 'notify', 'yes'] },
  { key: 'sold_individually', label: 'Sold Individually', group: 'Price and stock', kind: 'boolean' },

  { key: 'weight', label: 'Weight', group: 'Shipping and other', kind: 'number' },
  { key: 'length', label: 'Length', group: 'Shipping and other', kind: 'dimension' },
  { key: 'width', label: 'Width', group: 'Shipping and other', kind: 'dimension' },
  { key: 'height', label: 'Height', group: 'Shipping and other', kind: 'dimension' },
  { key: 'tax_status', label: 'Tax Status', group: 'Shipping and other', kind: 'enum', options: ['taxable', 'shipping', 'none'] },
  { key: 'tax_class', label: 'Tax Class', group: 'Shipping and other', kind: 'text' },
  { key: 'upsell_ids', label: 'Upsell Product IDs', group: 'Shipping and other', kind: 'ids' },
  { key: 'cross_sell_ids', label: 'Cross-sell Product IDs', group: 'Shipping and other', kind: 'ids' },
  { key: 'reviews_allowed', label: 'Reviews Allowed', group: 'Shipping and other', kind: 'boolean' },
  { key: 'menu_order', label: 'Menu Order', group: 'Shipping and other', kind: 'integer' },
  { key: 'permalink', label: 'WordPress Link', group: 'Shipping and other', kind: 'text', readOnly: true },
  { key: 'total_sales', label: 'Total Sales', group: 'Shipping and other', kind: 'integer', readOnly: true },
  { key: 'date_created', label: 'Date Created', group: 'Shipping and other', kind: 'text', readOnly: true },
  { key: 'date_modified', label: 'Date Modified', group: 'Shipping and other', kind: 'text', readOnly: true },
];

const FIELD_BY_KEY = new Map(PRODUCT_FIELDS.map((field) => [field.key, field]));
export const getField = (key: string) => FIELD_BY_KEY.get(key);

const normalizeHeader = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const FIELD_BY_HEADER = new Map(
  PRODUCT_FIELDS.flatMap((field) => [field.label, field.key, ...(field.aliases ?? [])].map((name) => [normalizeHeader(name), field] as const)),
);
export const fieldForHeader = (header: string) => FIELD_BY_HEADER.get(normalizeHeader(header));

// ── Reading product values ─────────────────────────────────

export function readModelNo(meta?: Meta[]): string {
  const value = meta?.find((item) => item.key === MODEL_NO_META_KEY)?.value;
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

/** Specification tabs are stored as PHP-serialized text, whose string lengths count bytes. */
export function phpUnserialize(input: string): unknown {
  const bytes = new TextEncoder().encode(input);
  const decoder = new TextDecoder();
  let pos = 0;
  const until = (char: string) => {
    const end = bytes.indexOf(char.charCodeAt(0), pos);
    if (end < 0) throw new Error('Invalid serialized data');
    const text = decoder.decode(bytes.subarray(pos, end));
    pos = end + 1;
    return text;
  };
  const read = (): unknown => {
    const type = String.fromCharCode(bytes[pos]);
    pos += 2;
    if (type === 'N') return null;
    if (type === 'i' || type === 'd') return Number(until(';'));
    if (type === 'b') return until(';') === '1';
    if (type === 's') {
      const length = Number(until(':'));
      const text = decoder.decode(bytes.subarray(pos + 1, pos + 1 + length));
      pos += length + 3;
      return text;
    }
    if (type === 'a') {
      const count = Number(until(':'));
      pos += 1;
      const result: Record<string, unknown> = {};
      for (let i = 0; i < count; i += 1) {
        const key = String(read());
        result[key] = read();
      }
      pos += 1;
      return result;
    }
    throw new Error('Invalid serialized data');
  };
  return read();
}

export function readTabs(meta?: Meta[]): ProductTab[] {
  let value = meta?.find((item) => item.key === TABS_META_KEY)?.value;
  if (typeof value === 'string' && value) value = phpUnserialize(value);
  if (!value || typeof value !== 'object') return [];
  return Object.values(value as Record<string, Partial<ProductTab>>).map((tab) => ({
    title: String(tab?.title ?? ''), id: String(tab?.id ?? ''), content: String(tab?.content ?? ''),
  }));
}

const tidy = (value: string) => value.replace(/\r\n?/g, '\n').trim();
const tabsToText = (tabs: { title: string; content: string }[]) =>
  tabs.map((tab) => `=== ${tab.title.trim()} ===\n${tidy(tab.content)}`.trim()).join('\n\n');

function textToTabs(text: string, current: ProductTab[]): ProductTab[] {
  const tabs: { title: string; content: string }[] = [];
  let lines: string[] = [];
  let title: string | null = null;
  const flush = () => {
    const content = tidy(lines.join('\n'));
    if (title !== null || content) tabs.push({ title: title ?? 'Specifications', content });
    lines = [];
  };
  for (const line of tidy(text).split('\n')) {
    const heading = line.match(/^===(.*)===\s*$/);
    if (heading) {
      flush();
      title = heading[1].trim();
    } else lines.push(line);
  }
  flush();
  const unused = [...current];
  return tabs.map((tab) => {
    const index = unused.findIndex((item) => item.title.trim().toLowerCase() === tab.title.toLowerCase());
    const match = index >= 0 ? unused.splice(index, 1)[0] : null;
    return {
      title: tab.title,
      id: match?.id ?? tab.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      // WordPress strips backslashes when saving this field, which would corrupt it.
      content: tab.content.replaceAll('\\', '&#92;'),
    };
  });
}

/** WooCommerce returns category and tag names HTML-encoded. */
function decodeEntities(value: string) {
  const named: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (match, decimal, hex, name) =>
    decimal ? String.fromCodePoint(Number(decimal)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : named[name] ?? match);
}

/** The text that represents one product field in an exported cell. */
export function toCell(key: string, product: SheetProduct): string {
  const field = FIELD_BY_KEY.get(key);
  if (!field) return '';
  const value = product[key];
  switch (field.kind) {
    case 'model': return readModelNo(product.meta_data);
    case 'tabs': return tabsToText(readTabs(product.meta_data));
    case 'dimension': return String(product.dimensions?.[key as 'length' | 'width' | 'height'] ?? '');
    case 'terms': return ((value as Term[]) ?? []).map((term) => decodeEntities(term.name)).join(LIST_SEPARATOR);
    case 'images': return (product.images ?? []).map((image) => image.src).join('\n');
    case 'imageAlts': return (product.images ?? []).map((image) => image.alt ?? '').join('\n');
    case 'documents': return (product.documents ?? []).map((doc) => `${decodeEntities(doc.title)}: ${doc.url}`).join('\n');
    case 'attributes': return (product.attributes ?? []).map((item) => `${item.name}: ${item.options.join(LIST_SEPARATOR)}`).join('\n');
    case 'ids': return ((value as number[]) ?? []).join(LIST_SEPARATOR);
    case 'boolean': return value ? 'yes' : 'no';
    case 'date': return typeof value === 'string' ? value.slice(0, 10) : '';
    default: return value === null || value === undefined ? '' : String(value);
  }
}

export const isNumericField = (field: SheetField) => ['price', 'number', 'integer', 'dimension'].includes(field.kind);

// ── Reading imported values ────────────────────────────────

const ENUM_ALIASES: Record<string, string> = {
  published: 'publish', 'pending review': 'pending', 'in stock': 'instock', 'out of stock': 'outofstock', 'on backorder': 'onbackorder',
};

function parseNumber(text: string, integer = false): string {
  let value = text.replace(/[₦\s]/g, '');
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(value)) value = value.replaceAll(',', '');
  if (!(integer ? /^-?\d+$/ : /^\d+(\.\d+)?$/).test(value)) throw new Error(`"${text}" is not a valid ${integer ? 'whole number' : 'number'}`);
  return value;
}

const splitList = (text: string) => text.split(/[|\n]/).map((item) => item.trim()).filter(Boolean);

function resolveTerms(text: string, terms: Term[], label: string): Term[] {
  const found = splitList(text).map((name) => {
    const wanted = decodeEntities(name).toLowerCase();
    const term = terms.find((item) => decodeEntities(item.name).toLowerCase() === wanted) ?? terms.find((item) => item.slug === wanted);
    if (!term) throw new Error(`${label} has no entry called "${name}". Create it first or correct the spelling`);
    return term;
  });
  return found.filter((term, index) => found.findIndex((item) => item.id === term.id) === index);
}

interface ParsedValue { payload?: Record<string, unknown>; tabs?: ProductTab[]; text: string }

const CLEARABLE: Kind[] = ['text', 'html', 'price', 'number', 'date', 'ids', 'model', 'dimension', 'terms', 'images', 'attributes', 'tabs'];

function parseValue(field: SheetField, input: string, current: SheetProduct | null, lookups: Lookups): ParsedValue {
  const { key, kind } = field;
  const clear = input.toLowerCase() === CLEAR_MARKER;
  if (clear && (field.required || !CLEARABLE.includes(kind))) throw new Error('This field cannot be cleared');
  const text = clear ? '' : input;

  switch (kind) {
    case 'model': return { payload: { meta_data: [{ key: MODEL_NO_META_KEY, value: text }] }, text };
    case 'price':
    case 'number': {
      const value = text && parseNumber(text);
      return { payload: { [key]: value }, text: value };
    }
    case 'dimension': {
      const value = text && parseNumber(text);
      return { payload: { dimensions: { [key]: value } }, text: value };
    }
    case 'integer': {
      const value = parseNumber(text, true);
      return { payload: { [key]: Number(value) }, text: value };
    }
    case 'boolean': {
      const value = text.toLowerCase();
      if (!['yes', 'no', 'true', 'false', '1', '0'].includes(value)) throw new Error(`"${text}" must be yes or no`);
      const on = ['yes', 'true', '1'].includes(value);
      return { payload: { [key]: on }, text: on ? 'yes' : 'no' };
    }
    case 'enum': {
      const value = ENUM_ALIASES[text.toLowerCase()] ?? text.toLowerCase();
      if (!field.options?.includes(value)) throw new Error(`"${text}" must be one of: ${field.options?.join(', ')}`);
      return { payload: { [key]: value }, text: value };
    }
    case 'date': {
      if (!text) return { payload: { [key]: '' }, text };
      const value = text.slice(0, 10);
      const date = new Date(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}(T|$)/.test(text) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw new Error(`"${text}" must be a date like 2026-12-31`);
      }
      return { payload: { [key]: `${value}T${key === 'date_on_sale_to' ? '23:59:59' : '00:00:00'}` }, text: value };
    }
    case 'ids': {
      const ids = text.split(/[|,\n]/).map((item) => item.trim()).filter(Boolean).map((item) => Number(parseNumber(item, true)));
      return { payload: { [key]: ids }, text: ids.join(LIST_SEPARATOR) };
    }
    case 'terms': {
      const terms = resolveTerms(text, lookups[key as 'categories' | 'tags'], field.label);
      return { payload: { [key]: terms.map(({ id }) => ({ id })) }, text: terms.map((term) => decodeEntities(term.name)).join(LIST_SEPARATOR) };
    }
    case 'images': {
      const urls = splitList(text);
      const invalid = urls.find((url) => !/^https?:\/\/\S+$/i.test(url));
      if (invalid) throw new Error(`"${invalid}" is not an image link starting with http`);
      // Keep existing images by id: sending their link again would upload a second copy.
      return {
        payload: { images: urls.map((src) => {
          const existing = current?.images?.find((image) => image.src === src);
          return existing ? { id: existing.id } : { src };
        }) },
        text: urls.join('\n'),
      };
    }
    case 'attributes': {
      const attributes = text.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
        const colon = line.indexOf(':');
        const name = line.slice(0, colon).trim();
        const options = line.slice(colon + 1).split('|').map((item) => item.trim()).filter(Boolean);
        if (colon < 1 || !name || options.length === 0) throw new Error(`"${line}" must look like "Colour: Black | White"`);
        const existing = current?.attributes?.find((item) => item.name.toLowerCase() === name.toLowerCase());
        return existing
          ? { id: existing.id, name: existing.name, visible: existing.visible, variation: existing.variation, options }
          : { name, visible: true, options };
      });
      return { payload: { attributes }, text: attributes.map((item) => `${item.name}: ${item.options.join(LIST_SEPARATOR)}`).join('\n') };
    }
    case 'tabs': {
      const tabs = textToTabs(text, readTabs(current?.meta_data));
      return { tabs, text: tabsToText(tabs) };
    }
    default: return { payload: { [key]: text }, text };
  }
}

/** Ignores differences a spreadsheet introduces, and the order of categories and tags. */
function comparable(field: SheetField, text: string): string {
  if (isNumericField(field)) return text === '' ? '' : String(Number(text));
  if (field.kind === 'terms') return splitList(text).sort().join('|');
  if (field.kind === 'attributes') return text.split('\n').map((line) => line.split(/[|:]/).map((part) => part.trim()).join('|')).join('\n');
  // Excel files cannot hold control characters, which some pasted text contains.
  return tidy(text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
}

export interface FieldChange { key: string; from: string; to: string }
export interface FieldError { key: string; message: string }
export interface RowResult { payload: Record<string, unknown>; tabs?: ProductTab[]; changes: FieldChange[]; errors: FieldError[] }

/** Compares one row with the product as it is now. `current` is null for a new product. */
export function buildRow(cells: Record<string, string>, current: SheetProduct | null, lookups: Lookups): RowResult {
  const result: RowResult = { payload: {}, changes: [], errors: [] };
  for (const [key, raw] of Object.entries(cells)) {
    const field = FIELD_BY_KEY.get(key);
    const input = tidy(raw);
    if (!field || field.readOnly || !input || input === TOO_LONG_MARKER) continue;
    const from = current ? toCell(key, current) : '';
    if (current && comparable(field, input) === comparable(field, from)) continue;
    try {
      const parsed = parseValue(field, input, current, lookups);
      if (comparable(field, parsed.text) === comparable(field, from)) continue;
      const { dimensions, meta_data, ...payload } = parsed.payload ?? {};
      Object.assign(result.payload, payload, meta_data ? { meta_data } : {});
      if (dimensions) result.payload.dimensions = { ...(result.payload.dimensions as object), ...(dimensions as object) };
      if (parsed.tabs) result.tabs = parsed.tabs;
      result.changes.push({ key, from, to: input.toLowerCase() === CLEAR_MARKER ? CLEAR_MARKER : raw });
    } catch (error) {
      result.errors.push({ key, message: error instanceof Error ? error.message : 'Invalid value' });
    }
  }

  const { payload, errors } = result;
  if ('sale_price' in payload || 'regular_price' in payload) {
    const sale = String(payload.sale_price ?? current?.sale_price ?? '');
    const regular = String(payload.regular_price ?? current?.regular_price ?? '');
    // WooCommerce silently drops a sale price that is not below the regular price.
    if (sale && (!regular || Number(sale) >= Number(regular))) {
      errors.push({ key: 'sale_price' in payload ? 'sale_price' : 'regular_price', message: 'The sale price must be lower than the regular price' });
    }
  }
  if ('stock_quantity' in payload && !(payload.manage_stock ?? current?.manage_stock)) {
    errors.push({ key: 'stock_quantity', message: 'Set Manage Stock to yes to use a stock quantity' });
  }
  if (!current) {
    if (!payload.name) errors.push({ key: 'name', message: 'A new product needs a Product Name' });
    // Without a SKU, importing the same file twice would create the product twice.
    if (!payload.sku) errors.push({ key: 'sku', message: 'A new product needs a SKU' });
    payload.status ??= 'draft';
  }
  return result;
}
