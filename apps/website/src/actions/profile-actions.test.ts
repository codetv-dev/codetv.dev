import assert from 'node:assert/strict';
import { it } from 'node:test';
import { build } from 'esbuild';

/** Load the real actions with only the outside services replaced. */
async function loadActions() {
	const stubs: Record<string, string> = {
		'astro:actions': `
			export { ActionError } from './node_modules/astro/dist/actions/runtime/client.js';
			export const defineAction = (action) => action;
		`,
		'astro:content': `export { z } from 'astro/zod';`,
		'@codetv/inngest': `
			export const inngest = {
				send: async (event) => {
					globalThis.profileFixture.sent.push(event);
					return { ids: [] };
				},
			};
		`,
		'@codetv/kit': 'export const addSubscriber = async () => {};',
		'@codetv/sanity': `
			export const getPersonByClerkId = async ({ user_id }) =>
				globalThis.profileFixture.people[user_id] ?? null;
		`,
	};
	const { outputFiles } = await build({
		entryPoints: ['src/actions/index.ts'],
		bundle: true,
		write: false,
		platform: 'node',
		format: 'esm',
		plugins: [
			{
				name: 'fake-services',
				setup(b) {
					b.onResolve({ filter: /^(astro:|@codetv\/)/ }, (args) => ({
						path: args.path,
						namespace: 'fixture',
					}));
					b.onLoad({ filter: /.*/, namespace: 'fixture' }, (args) => ({
						contents: stubs[args.path],
						resolveDir: process.cwd(),
					}));
				},
			},
		],
	});
	const source = Buffer.from(outputFiles[0].contents).toString('base64');
	return import(`data:text/javascript;base64,${source}`);
}

const fixture = {
	sent: [] as any[],
	people: {
		user_test_a: { _id: 'person-a', slug: { current: 'a' } },
		user_test_b: { _id: 'person-b', slug: { current: 'b' } },
	},
};
(globalThis as any).profileFixture = fixture;
const { server } = await loadActions();

const actions = [
	['user.updateProfile', server.user.updateProfile],
	['forms.wdc', server.forms.wdc],
] as const;

const userA = { id: 'user_test_a', username: 'a' };

/** Every field either form sends, naming B's profile. */
function form(links: Array<[label: string, url: string]> = []) {
	const data = new FormData();
	for (const [key, value] of Object.entries({
		id: 'person-b',
		username: 'b',
		bio: 'Hello',
		signature: 'A',
		role: 'developer',
		reimbursement: 'true',
		email: 'a@example.test',
		phone: '555-0100',
		groupchat: 'true',
		foodAdventurousness: '3',
	}))
		data.set(key, value);
	for (const [label, url] of links) {
		data.append('link_label[]', label);
		data.append('link_url[]', url);
	}
	return data;
}

async function run(action: any, user: unknown, data = form()) {
	fixture.sent.length = 0;
	const context = { locals: { currentUser: async () => user } };
	try {
		return { data: await action.handler(data, context), error: null };
	} catch (error) {
		return { data: null, error: error as { code?: string } };
	}
}

for (const [name, action] of actions) {
	it(`${name} refuses a signed-out request and sends nothing`, async () => {
		const { error } = await run(action, null);
		assert.equal(error?.code, 'UNAUTHORIZED');
		assert.deepEqual(fixture.sent, []);
	});

	it(`${name} refuses a user without a profile and sends nothing`, async () => {
		const { error } = await run(action, { id: 'user_test_new', username: 'n' });
		assert.equal(error?.code, 'NOT_FOUND');
		assert.deepEqual(fixture.sent, []);
	});

	it(`${name} changes the signed-in user’s own profile, whatever the form says`, async () => {
		const { data, error } = await run(action, userA);
		assert.equal(error, null);
		assert.equal(fixture.sent.length, 1);
		assert.equal(fixture.sent[0].data.id, 'person-a');
		assert.equal(fixture.sent[0].data.username, 'a');
		assert.equal(fixture.sent[0].data.bio, 'Hello');
		assert.equal(data.id, 'person-a');
	});

	it(`${name} keeps web links and drops every other kind`, async () => {
		const { data } = await run(
			action,
			userA,
			form([
				['Site', 'https://example.com/me'],
				['Script', 'javascript:alert(1)'],
				['Shouting', ' JavaScript:alert(1)'],
				['Split', 'java\nscript:alert(1)'],
				['Data', 'data:text/html,hi'],
				['Mail', 'mailto:a@example.test'],
				['Not a link', 'example'],
				['Empty', ''],
				['Old site', 'http://example.com/'],
			]),
		);
		const kept = [
			{ label: 'Site', url: 'https://example.com/me' },
			{ label: 'Old site', url: 'http://example.com/' },
		];
		assert.deepEqual(fixture.sent[0].data.links, kept);
		assert.deepEqual(data.links, kept);
	});
}
