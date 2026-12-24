import assert from 'node:assert/strict';
import { it } from 'node:test';
import { renderBio } from './profile-bio.ts';
import { isWebUrl } from './web-links.ts';

it('removes scripts, event handlers, unsafe links and embeds from a bio', () => {
	const html = renderBio(
		[
			'Hi <script>alert(1)</script>',
			'<img src="x" onerror="alert(1)">',
			'<b onclick="alert(1)">bold</b>',
			'[one](javascript:alert)',
			'<a href="JaVaScRiPt:alert(1)">two</a>',
			'<a href="data:text/html,hi">three</a>',
			'<iframe src="https://example.com"></iframe>',
			'<svg onload="alert(1)"></svg>',
		].join('\n\n'),
	);
	assert.doesNotMatch(
		html,
		/<script|alert|onerror|onclick|onload|javascript:|data:|<iframe|<svg/i,
	);
	assert.match(html, /<b>bold<\/b>/);
	assert.match(html, /two/);
});

it('keeps ordinary Markdown', () => {
	const html = renderBio(
		'I **build** *things* at [Example](https://example.com).\n\n- One\n- Two\n\n`code`',
	);
	assert.match(html, /<strong>build<\/strong>/);
	assert.match(html, /<em>things<\/em>/);
	assert.match(html, /<a href="https:\/\/example\.com">Example<\/a>/);
	assert.match(html, /<ul>\n<li>One<\/li>\n<li>Two<\/li>\n<\/ul>/);
	assert.match(html, /<code>code<\/code>/);
});

it('renders a missing bio as nothing', () => {
	for (const bio of [undefined, null, '']) assert.equal(renderBio(bio), '');
});

it('accepts only absolute http and https addresses as web links', () => {
	for (const url of ['https://example.com', 'http://example.com/a?b=c'])
		assert.equal(isWebUrl(url), true, url);
	for (const url of [
		'javascript:alert(1)',
		' javascript:alert(1)',
		'java\tscript:alert(1)',
		'data:text/html,hi',
		'vbscript:x',
		'mailto:a@example.test',
		'//example.com',
		'/profile/a',
		'example.com',
		'',
	])
		assert.equal(isWebUrl(url), false, url);
});
