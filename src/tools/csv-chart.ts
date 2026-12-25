import Papa from 'papaparse';
import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

function stripBom(input: string): string {
  return input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
}

const NUMERIC_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmt(n: number): string {
  return String(Number(n.toFixed(2)));
}

/**
 * Resolve a column option (header name or 1-based index) to a 0-based
 * index. Header names match exactly first, then case-insensitively.
 */
function resolveColumn(
  header: string[],
  option: string,
  optionLabel: string,
): { index: number } | { error: string } {
  const wanted = option.trim();
  if (wanted === '') {
    return { error: `${optionLabel} is required` };
  }
  if (/^\d+$/.test(wanted)) {
    const index = Number(wanted) - 1;
    if (index < 0 || index >= header.length) {
      return {
        error: `${optionLabel} index ${wanted} is out of range (header has ${header.length} column(s))`,
      };
    }
    return { index };
  }
  const exact = header.indexOf(wanted);
  if (exact !== -1) return { index: exact };
  const lowered = wanted.toLowerCase();
  const insensitive = header.findIndex(
    (cell) => cell.trim().toLowerCase() === lowered,
  );
  if (insensitive !== -1) return { index: insensitive };
  return { error: `${optionLabel} column "${wanted}" not found in header` };
}

// Fixed geometry: 800x450 canvas, plot area x 60..780, y 50..400.
const WIDTH = 800;
const HEIGHT = 450;
const PLOT_LEFT = 60;
const PLOT_WIDTH = 720;
const PLOT_TOP = 50;
const PLOT_HEIGHT = 350;
const PLOT_BOTTOM = PLOT_TOP + PLOT_HEIGHT; // 400

export function csvToChart(
  input: string,
  options: ToolOptions,
): TransformResult {
  if (input.trim() === '') {
    return fail('Input is empty');
  }
  const parsed = Papa.parse<string[]>(stripBom(input), {
    delimiter: ',',
    skipEmptyLines: 'greedy',
  });
  if (parsed.errors.length > 0) {
    const [first] = parsed.errors;
    const row = typeof first.row === 'number' ? ` (row ${first.row + 1})` : '';
    return fail(`${first.message || first.code}${row}`);
  }
  const rows = parsed.data;
  if (rows.length === 0) return fail('Input is empty');

  const [header, ...dataRows] = rows;
  if (dataRows.length === 0) {
    return fail('CSV has a header but no data rows');
  }

  const labelResolved = resolveColumn(
    header,
    String(options.labelColumn ?? '1'),
    'Label column',
  );
  if ('error' in labelResolved) return fail(labelResolved.error);
  const valueResolved = resolveColumn(
    header,
    String(options.valueColumn ?? '2'),
    'Value column',
  );
  if ('error' in valueResolved) return fail(valueResolved.error);
  const labelCol = labelResolved.index;
  const valueCol = valueResolved.index;

  const points: { label: string; rawValue: string; value: number }[] = [];
  for (let i = 0; i < dataRows.length; i += 1) {
    const raw = (dataRows[i][valueCol] ?? '').trim();
    if (!NUMERIC_RE.test(raw) || !Number.isFinite(Number(raw))) {
      return fail(
        `Value at line ${i + 2} is not a number: "${raw}"`,
      );
    }
    points.push({
      label: dataRows[i][labelCol] ?? '',
      rawValue: raw,
      value: Number(raw),
    });
  }

  const title = String(options.title ?? '');
  let maxPos = 0;
  let minNeg = 0;
  for (const p of points) {
    if (p.value > maxPos) maxPos = p.value;
    if (p.value < minNeg) minNeg = p.value;
  }
  const range = maxPos - minNeg;
  const zeroY =
    range > 0 ? PLOT_TOP + (maxPos / range) * PLOT_HEIGHT : PLOT_BOTTOM;

  const slot = PLOT_WIDTH / points.length;
  const barWidth = slot * 0.7;

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}">`,
  ];
  if (title !== '') {
    lines.push(`<title>${escapeXml(title)}</title>`);
    lines.push(
      `<text x="${WIDTH / 2}" y="30" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#222222">${escapeXml(title)}</text>`,
    );
  }
  lines.push(
    `<line x1="${fmt(PLOT_LEFT)}" y1="${fmt(zeroY)}" x2="${fmt(PLOT_LEFT + PLOT_WIDTH)}" y2="${fmt(zeroY)}" stroke="#333333" stroke-width="1"/>`,
  );

  points.forEach((point, i) => {
    const height = range > 0 ? (Math.abs(point.value) / range) * PLOT_HEIGHT : 0;
    const x = PLOT_LEFT + i * slot + (slot - barWidth) / 2;
    const y = point.value >= 0 ? zeroY - height : zeroY;
    const centerX = x + barWidth / 2;
    lines.push(
      `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(barWidth)}" height="${fmt(height)}" fill="steelblue"/>`,
    );
    const valueY = point.value >= 0 ? y - 5 : y + height + 15;
    lines.push(
      `<text x="${fmt(centerX)}" y="${fmt(valueY)}" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#222222">${escapeXml(point.rawValue)}</text>`,
    );
    lines.push(
      `<text x="${fmt(centerX)}" y="${PLOT_BOTTOM + 20}" text-anchor="middle" font-family="sans-serif" font-size="12" fill="#222222">${escapeXml(point.label)}</text>`,
    );
  });

  lines.push('</svg>');
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'csv-chart',
  name: 'CSV Chart (SVG)',
  category: 'Format & convert',
  description:
    'Turn two CSV columns (label and numeric value) into a standalone SVG bar chart scaled to the maximum value.',
  keywords: ['csv', 'chart', 'bar', 'svg', 'graph', 'visualize'],
  sample: 'name,score\nAda,30\nBob,20\nLin,10',
  outputExtension: '.svg',
  options: [
    {
      key: 'labelColumn',
      label: 'Label column (header name or 1-based index)',
      kind: 'text',
      default: '1',
    },
    {
      key: 'valueColumn',
      label: 'Value column (header name or 1-based index)',
      kind: 'text',
      default: '2',
    },
    {
      key: 'title',
      label: 'Title',
      kind: 'text',
      default: '',
    },
  ],
  transform: csvToChart,
};

export default tool;
