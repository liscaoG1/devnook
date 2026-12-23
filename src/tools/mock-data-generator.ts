import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';
import { buildInsertStatements } from './json-to-sql';

const FIRST_NAMES = [
  'Ada', 'Lin', 'Maya', 'Noah', 'Priya', 'Jonas', 'Sara', 'Tom', 'Uma',
  'Victor', 'Wendy', 'Yusuf', 'Zoe', 'Omar', 'Nina', 'Felix', 'Rosa',
  'Kenji', 'Lena', 'Marco',
];
const LAST_NAMES = [
  'Lovelace', 'Torvalds', 'Sharma', 'Kim', 'Novak', 'Garcia', 'Müller',
  'Chen', 'Okafor', 'Smith', 'Tanaka', 'Rossi', 'Dubois', 'Khan',
  'Larsen', 'Costa', 'Weber', 'Nakamura', 'Petrov', 'Silva',
];
const CITIES = [
  'Berlin', 'Tokyo', 'Toronto', 'Nairobi', 'Lisbon', 'Osaka', 'Austin',
  'Warsaw', 'Madrid', 'Seoul', 'Denver', 'Lyon', 'Perth', 'Quito',
];
const PRODUCT_WORDS = [
  'Widget', 'Gadget', 'Adaptor', 'Sensor', 'Charger', 'Cable', 'Bracket',
  'Module', 'Valve', 'Motor', 'Battery', 'Antenna', 'Pump', 'Filter',
];
const COMPANIES = [
  'Acme Corp', 'Globex', 'Initech', 'Umbrella LLC', 'Stark Ltd',
  'Wayne Co', 'Hooli', 'Pied Piper',
];
const STATUSES = ['pending', 'paid', 'shipped', 'cancelled'];

function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}

function intBetween(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min + 1));
}

function money(min: number, max: number): number {
  return Math.round((min + Math.random() * (max - min)) * 100) / 100;
}

function isoDate(daysAgoMax = 365): string {
  const ms = Date.now() - Math.floor(Math.random() * daysAgoMax * 86_400_000);
  return new Date(ms).toISOString().slice(0, 10);
}

function makeRow(type: string, index: number): Record<string, unknown> {
  switch (type) {
    case 'order':
      return {
        id: index + 1,
        customer: `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`,
        product: pick(PRODUCT_WORDS),
        quantity: intBetween(1, 20),
        total: money(9.99, 999.99),
        status: pick(STATUSES),
        createdAt: isoDate(),
      };
    case 'product':
      return {
        id: index + 1,
        name: pick(PRODUCT_WORDS),
        price: money(4.99, 499.99),
        stock: intBetween(0, 500),
        category: pick(['tools', 'electronics', 'home', 'sports']),
      };
    case 'payment':
      return {
        id: index + 1,
        amount: money(1, 10000),
        currency: pick(['USD', 'EUR', 'JPY', 'GBP']),
        method: pick(['card', 'transfer', 'wallet']),
        status: pick(['succeeded', 'pending', 'failed']),
        createdAt: isoDate(),
      };
    default: {
      const firstName = pick(FIRST_NAMES);
      const lastName = pick(LAST_NAMES);
      return {
        id: index + 1,
        firstName,
        lastName,
        email: `${firstName.toLowerCase()}.${lastName
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z]/g, '')}@example.com`,
        company: pick(COMPANIES),
        city: pick(CITIES),
        createdAt: isoDate(),
      };
    }
  }
}

const TABLE_NAMES: Record<string, string> = {
  user: 'users',
  order: 'orders',
  product: 'products',
  payment: 'payments',
};

export function generateMockData(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const type = String(options.type ?? 'user');
  const format = String(options.format ?? 'json');
  const requested = Math.floor(Number(options.count ?? 10));
  const warnings: string[] = [];
  let count = Number.isNaN(requested) ? 10 : requested;
  if (count < 1 || count > 1000) {
    count = Math.max(1, Math.min(1000, count));
    warnings.push(`Count clamped to ${count} (allowed range 1-1000).`);
  }
  const rows = Array.from({ length: count }, (_, i) => makeRow(type, i));

  let output: string;
  if (format === 'csv') {
    output = Papa.unparse(rows, { quotes: true });
  } else if (format === 'sql') {
    output = buildInsertStatements(rows, {
      table: TABLE_NAMES[type] ?? 'rows',
      createTable: false,
    });
  } else {
    output = JSON.stringify(rows, null, 2);
  }
  return {
    status: 'ok',
    output,
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

const tool: ToolModule = {
  id: 'mock-data-generator',
  name: 'Mock Data Generator',
  category: 'Generate',
  description: 'Generate synthetic users, orders, products, and payments as JSON, CSV, or SQL.',
  keywords: ['mock', 'data', 'fake', 'generate', 'users', 'orders', 'seed'],
  sample: 'Generate mock data',
  outputExtension: '.json',
  options: [
    {
      key: 'type',
      label: 'Record type',
      kind: 'select',
      choices: [
        { value: 'user', label: 'User' },
        { value: 'order', label: 'Order' },
        { value: 'product', label: 'Product' },
        { value: 'payment', label: 'Payment' },
      ],
      default: 'user',
    },
    { key: 'count', label: 'Count', kind: 'number', default: 10 },
    {
      key: 'format',
      label: 'Format',
      kind: 'select',
      choices: [
        { value: 'json', label: 'JSON' },
        { value: 'csv', label: 'CSV' },
        { value: 'sql', label: 'SQL INSERT' },
      ],
      default: 'json',
    },
  ],
  transform: generateMockData,
};

export default tool;
