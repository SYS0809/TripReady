import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TripImage } from '../src/components/TripImage';

test('missing and blank trip images render a neutral placeholder without an img', () => {
  for (const src of ['', '  ', undefined]) {
    const html = renderToStaticMarkup(<TripImage src={src} alt="Trip cover" />);
    assert.doesNotMatch(html, /<img\b/);
    assert.match(html, /aria-hidden="true"/);
  }
});

test('a supplied destination image is retained', () => {
  const html = renderToStaticMarkup(<TripImage src="/nanyuki.jpg" alt="Nanyuki" />);
  assert.match(html, /<img\b[^>]*src="\/nanyuki\.jpg"[^>]*alt="Nanyuki"/);
});
