import type { ToolModule, ToolOptions, TransformResult } from './types';

interface UnitDef {
  key: string;
  label: string;
  category: string;
  factor?: number; // multiplicative to base unit
}

const UNITS: UnitDef[] = [
  // length → m
  { key: 'mm', label: 'mm', category: 'length', factor: 0.001 },
  { key: 'cm', label: 'cm', category: 'length', factor: 0.01 },
  { key: 'm', label: 'm', category: 'length', factor: 1 },
  { key: 'km', label: 'km', category: 'length', factor: 1000 },
  { key: 'in', label: 'in', category: 'length', factor: 0.0254 },
  { key: 'ft', label: 'ft', category: 'length', factor: 0.3048 },
  { key: 'yd', label: 'yd', category: 'length', factor: 0.9144 },
  { key: 'mi', label: 'mi', category: 'length', factor: 1609.344 },
  // mass → g
  { key: 'mg', label: 'mg', category: 'mass', factor: 0.001 },
  { key: 'g', label: 'g', category: 'mass', factor: 1 },
  { key: 'kg', label: 'kg', category: 'mass', factor: 1000 },
  { key: 't', label: 't', category: 'mass', factor: 1e6 },
  { key: 'oz', label: 'oz', category: 'mass', factor: 28.349523125 },
  { key: 'lb', label: 'lb', category: 'mass', factor: 453.59237 },
  // temperature (affine, handled separately) → °C
  { key: 'c', label: '°C', category: 'temperature' },
  { key: 'f', label: '°F', category: 'temperature' },
  { key: 'k', label: 'K', category: 'temperature' },
  // speed → m/s
  { key: 'm/s', label: 'm/s', category: 'speed', factor: 1 },
  { key: 'km/h', label: 'km/h', category: 'speed', factor: 1 / 3.6 },
  { key: 'mph', label: 'mph', category: 'speed', factor: 0.44704 },
  { key: 'knot', label: 'kn', category: 'speed', factor: 0.514444 },
  // area → m²
  { key: 'mm2', label: 'mm²', category: 'area', factor: 1e-6 },
  { key: 'cm2', label: 'cm²', category: 'area', factor: 1e-4 },
  { key: 'm2', label: 'm²', category: 'area', factor: 1 },
  { key: 'ha', label: 'ha', category: 'area', factor: 10000 },
  { key: 'acre', label: 'acre', category: 'area', factor: 4046.8564224 },
  { key: 'ft2', label: 'ft²', category: 'area', factor: 0.09290304 },
  { key: 'mi2', label: 'mi²', category: 'area', factor: 2589988.110336 },
  // volume → l
  { key: 'ml', label: 'ml', category: 'volume', factor: 0.001 },
  { key: 'cl', label: 'cl', category: 'volume', factor: 0.01 },
  { key: 'l', label: 'l', category: 'volume', factor: 1 },
  { key: 'm3', label: 'm³', category: 'volume', factor: 1000 },
  { key: 'floz', label: 'fl oz', category: 'volume', factor: 0.0295735295625 },
  { key: 'pt', label: 'pt', category: 'volume', factor: 0.473176473 },
  { key: 'qt', label: 'qt', category: 'volume', factor: 0.946352946 },
  { key: 'gal', label: 'gal', category: 'volume', factor: 3.785411784 },
  // data → bytes
  { key: 'b', label: 'B', category: 'data', factor: 1 },
  { key: 'kb', label: 'KB', category: 'data', factor: 1000 },
  { key: 'mb', label: 'MB', category: 'data', factor: 1e6 },
  { key: 'gb', label: 'GB', category: 'data', factor: 1e9 },
  { key: 'tb', label: 'TB', category: 'data', factor: 1e12 },
  { key: 'kib', label: 'KiB', category: 'data', factor: 1024 },
  { key: 'mib', label: 'MiB', category: 'data', factor: 1024 ** 2 },
  { key: 'gib', label: 'GiB', category: 'data', factor: 1024 ** 3 },
  { key: 'tib', label: 'TiB', category: 'data', factor: 1024 ** 4 },
  // time → s (note: 'm' here is minute; length 'm' wins in its category via token context of target)
  { key: 'ns', label: 'ns', category: 'time', factor: 1e-9 },
  { key: 'us', label: 'µs', category: 'time', factor: 1e-6 },
  { key: 'ms', label: 'ms', category: 'time', factor: 0.001 },
  { key: 's', label: 's', category: 'time', factor: 1 },
  { key: 'min', label: 'min', category: 'time', factor: 60 },
  { key: 'h', label: 'h', category: 'time', factor: 3600 },
  { key: 'd', label: 'd', category: 'time', factor: 86400 },
  { key: 'wk', label: 'wk', category: 'time', factor: 604800 },
  { key: 'yr', label: 'yr', category: 'time', factor: 31536000 },
];

const ALIASES: Record<string, string> = {
  celsius: 'c',
  fahrenheit: 'f',
  kelvin: 'k',
  meter: 'm', meters: 'm', metre: 'm', metres: 'm',
  kilometer: 'km', kilometers: 'km', kilometre: 'km', kilometres: 'km',
  centimeter: 'cm', centimeters: 'cm', millimeter: 'mm', millimeters: 'mm',
  inch: 'in', inches: 'in', foot: 'ft', feet: 'ft', yard: 'yd', yards: 'yd',
  mile: 'mi', miles: 'mi',
  gram: 'g', grams: 'g', kilogram: 'kg', kilograms: 'kg',
  ounce: 'oz', ounces: 'oz', pound: 'lb', pounds: 'lb', tonne: 't', tonnes: 't',
  second: 's', seconds: 's', sec: 's', minute: 'min', minutes: 'min', min: 'min',
  hour: 'h', hours: 'h', hr: 'h', hrs: 'h', day: 'd', days: 'd',
  week: 'wk', weeks: 'wk', year: 'yr', years: 'yr',
  liter: 'l', liters: 'l', litre: 'l', litres: 'l', gallon: 'gal', gallons: 'gal',
  knots: 'knot', byte: 'b', bytes: 'b',
  'm/s': 'm/s', 'km/h': 'km/h', mph: 'mph',
  'm²': 'm2', 'cm²': 'cm2', 'mm²': 'mm2', 'ft²': 'ft2', 'mi²': 'mi2', 'm³': 'm3',
  µs: 'us', μs: 'us',
};

function normalizeUnit(token: string): string {
  const cleaned = token.trim().toLowerCase().replace(/°/g, '');
  return ALIASES[cleaned] ?? cleaned;
}

function findUnit(token: string, categoryHint?: string): UnitDef | undefined {
  const key = normalizeUnit(token);
  const matches = UNITS.filter((u) => u.key === key);
  if (matches.length === 0) return undefined;
  if (categoryHint) return matches.find((u) => u.category === categoryHint) ?? matches[0];
  return matches[0];
}

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  const rounded = Math.round(value * 10000) / 10000;
  return String(rounded);
}

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function isBareM(token: string): boolean {
  return token.trim().toLowerCase() === 'm';
}

export function convertUnit(input: string, options: ToolOptions): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');
  const match = /^(-?\d+(?:\.\d+)?)\s*(.+)$/.exec(text);
  if (!match) return fail('Expected "<number> <unit>", like 5 km');
  const value = Number(match[1]);
  const rawFrom = match[2];
  const rawTo = String(options.to ?? 'm');
  const pairedTo = options.to !== undefined ? findUnit(rawTo) : undefined;
  const fromUnit =
    isBareM(rawFrom) && pairedTo?.category === 'time'
      ? findUnit('min')
      : findUnit(rawFrom);
  if (!fromUnit) return fail(`Unknown unit "${rawFrom.trim()}"`);
  const toUnit =
    isBareM(rawTo) && fromUnit.category === 'time'
      ? findUnit('min')
      : findUnit(rawTo, fromUnit.category);
  if (!toUnit) return fail(`Unknown target unit "${String(options.to ?? '')}"`);
  if (toUnit.category !== fromUnit.category) {
    return fail(
      `Cannot convert ${fromUnit.category} to ${toUnit.category}; pick a ${fromUnit.category} target unit`,
    );
  }

  let result: number;
  if (fromUnit.category === 'temperature') {
    const celsius =
      fromUnit.key === 'c'
        ? value
        : fromUnit.key === 'f'
          ? ((value - 32) * 5) / 9
          : value - 273.15;
    result =
      toUnit.key === 'c'
        ? celsius
        : toUnit.key === 'f'
          ? (celsius * 9) / 5 + 32
          : celsius + 273.15;
  } else {
    result = (value * (fromUnit.factor ?? 1)) / (toUnit.factor ?? 1);
  }
  return { status: 'ok', output: `${formatNumber(result)} ${toUnit.label}` };
}

export const UNIT_CHOICES = UNITS.map((u) => ({
  value: u.key,
  label: `${u.label} (${u.category})`,
}));

const tool: ToolModule = {
  id: 'unit-converter',
  name: 'Unit Converter',
  category: 'Calculators',
  description: 'Convert length, mass, temperature, speed, area, volume, data, and time.',
  keywords: ['unit', 'converter', 'length', 'weight', 'temperature', 'speed'],
  sample: '5 km',
  outputExtension: '.txt',
  options: [
    {
      key: 'to',
      label: 'Convert to',
      kind: 'select',
      choices: UNIT_CHOICES,
      default: 'm',
    },
  ],
  transform: convertUnit,
};

export default tool;
