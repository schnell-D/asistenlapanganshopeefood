import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Badge } from './Badge';
import { Button } from './Button';

test('Button renders primary, secondary, ghost, danger variants with pill radius and states', () => {
  const primaryHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: 'primary', fullWidth: true }, 'Nilai Order')
  );
  assert.ok(primaryHtml.includes('bg-accent'));
  assert.ok(primaryHtml.includes('text-accent-ink'));
  assert.ok(primaryHtml.includes('rounded-full'));
  assert.ok(primaryHtml.includes('w-full'));
  assert.ok(primaryHtml.includes('Nilai Order'));

  const secondaryHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: 'secondary', size: 'sm' }, 'Koreksi')
  );
  assert.ok(secondaryHtml.includes('bg-card2'));
  assert.ok(secondaryHtml.includes('border-line'));
  assert.ok(secondaryHtml.includes('text-ink'));

  const ghostHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: 'ghost' }, 'Batal')
  );
  assert.ok(ghostHtml.includes('bg-transparent'));
  assert.ok(ghostHtml.includes('text-muted'));

  const dangerHtml = renderToStaticMarkup(
    React.createElement(Button, { variant: 'danger', disabled: true }, 'SKIP')
  );
  assert.ok(dangerHtml.includes('bg-danger/15'));
  assert.ok(dangerHtml.includes('text-danger'));
  assert.ok(dangerHtml.includes('disabled'));
});

test('Badge renders all semantic variants consistently', () => {
  const limeHtml = renderToStaticMarkup(
    React.createElement(Badge, { variant: 'lime' }, 'CUAN!')
  );
  assert.ok(limeHtml.includes('bg-accent'));
  assert.ok(limeHtml.includes('text-accent-ink'));
  assert.ok(limeHtml.includes('CUAN!'));

  const limeSoftHtml = renderToStaticMarkup(
    React.createElement(Badge, { variant: 'lime-soft' }, 'Tinggi')
  );
  assert.ok(limeSoftHtml.includes('bg-accent/15'));
  assert.ok(limeSoftHtml.includes('text-accent'));

  const amberHtml = renderToStaticMarkup(
    React.createElement(Badge, { variant: 'amber' }, 'STANDAR SNI')
  );
  assert.ok(amberHtml.includes('bg-warn/15'));
  assert.ok(amberHtml.includes('text-warn'));

  const dangerHtml = renderToStaticMarkup(
    React.createElement(Badge, { variant: 'danger' }, 'SAMPAH!')
  );
  assert.ok(dangerHtml.includes('bg-danger/15'));
  assert.ok(dangerHtml.includes('text-danger'));

  const neutralHtml = renderToStaticMarkup(
    React.createElement(Badge, { variant: 'neutral' }, 'GABUNGAN')
  );
  assert.ok(neutralHtml.includes('bg-card2'));
  assert.ok(neutralHtml.includes('text-muted'));
});
