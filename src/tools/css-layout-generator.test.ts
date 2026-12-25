import { describe, expect, test } from 'vitest';
import { buildCssLayout } from './css-layout-generator';

describe('buildCssLayout', () => {
  test('generates responsive CSS Grid HTML/CSS from labels', () => {
    const res = buildCssLayout('Alpha\n<Beta>', {
      mode: 'grid',
      columns: 3,
      gap: 20,
      wrap: true,
    });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('display: grid;');
    expect(res.output).toContain('gap: 20px;');
    expect(res.output).toContain('repeat(auto-fit');
    expect(res.output).toContain('<div class="layout-item">Alpha</div>');
    expect(res.output).toContain('<div class="layout-item">&lt;Beta&gt;</div>');
  });

  test('generates Flexbox rules when mode is flexbox', () => {
    const res = buildCssLayout('', {
      mode: 'flexbox',
      columns: 2,
      gap: 12,
      wrap: false,
      justify: 'space-between',
      align: 'center',
      itemCount: 4,
    });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('display: flex;');
    expect(res.output).toContain('flex-wrap: nowrap;');
    expect(res.output).toContain('justify-content: space-between;');
    expect(res.output).toContain('Item 4');
  });
});
