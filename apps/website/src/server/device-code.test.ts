import assert from 'node:assert/strict';
import { it } from 'node:test';
import { hri } from 'human-readable-ids';
import { readDeviceCode } from './device-code.ts';

it('accepts every kind of code the device endpoint makes', () => {
	assert.equal(readDeviceCode('afraid-lion-87'), 'afraid-lion-87');
	// The generator deals its words and numbers from shuffled decks of at most
	// 131, so this many draws covers all of them.
	for (let i = 0; i < 1000; i++) {
		const code = hri.random();
		assert.equal(readDeviceCode(code), code);
	}
});

it('treats anything else as no code', () => {
	for (const value of [
		null,
		'',
		'</head><b>',
		'afraid-lion-87</head><b>',
		'</head><b>afraid-lion-87',
		'afraid-lion-87\n',
		'afraid-lion-87"',
		'afraid-lion',
		'afraid-lion-',
		'afraid-lion-1000',
		'afraid lion 87',
		'Afraid-Lion-87',
		'afraid-lion-87-1',
	])
		assert.equal(readDeviceCode(value), '', String(value));
});
