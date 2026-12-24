import assert from 'node:assert/strict';
import { it } from 'node:test';
import { build } from 'esbuild';

type StripeCall = { method: 'portal' | 'checkout'; params: any };

/** Load the real route with only the Stripe client replaced. */
async function loadRoute(name: 'portal' | 'checkout') {
	const { outputFiles } = await build({
		entryPoints: [`src/pages/api/stripe/${name}.ts`],
		bundle: true,
		write: false,
		platform: 'node',
		format: 'esm',
		plugins: [
			{
				name: 'fake-stripe',
				setup(b) {
					b.onResolve({ filter: /^(@codetv\/stripe|astro)$/ }, (args) => ({
						path: args.path,
						namespace: 'fixture',
					}));
					// The routes only take types from Astro.
					b.onLoad({ filter: /^astro$/, namespace: 'fixture' }, () => ({
						contents: '',
					}));
					b.onLoad({ filter: /stripe$/, namespace: 'fixture' }, () => ({
						contents: `
							const create = (method) => async (params) => {
								globalThis.stripeCalls.push({ method, params });
								return { url: 'https://stripe.example/' + method };
							};
							export const stripe = {
								billingPortal: { sessions: { create: create('portal') } },
								checkout: { sessions: { create: create('checkout') } },
							};
						`,
					}));
				},
			},
		],
	});
	const source = Buffer.from(outputFiles[0].contents).toString('base64');
	return import(`data:text/javascript;base64,${source}`);
}

const calls: StripeCall[] = [];
(globalThis as any).stripeCalls = calls;
const routes = {
	portal: await loadRoute('portal'),
	checkout: await loadRoute('checkout'),
};

async function post(
	name: 'portal' | 'checkout',
	user: unknown,
	fields: Record<string, string> = {},
) {
	calls.length = 0;
	const body = new FormData();
	for (const [key, value] of Object.entries(fields)) body.set(key, value);
	const response: Response = await routes[name].POST({
		request: new Request(`https://codetv.example/api/stripe/${name}`, {
			method: 'POST',
			body,
		}),
		locals: {
			auth: () => ({ userId: (user as { id: string } | null)?.id ?? null }),
			currentUser: async () => user,
		},
	});
	return { response, calls: [...calls] };
}

const userWith = (customer?: unknown) => ({
	id: 'user_test_a',
	publicMetadata: customer
		? { stripe: { status: 'active', level: 'Gold', customer } }
		: {},
});

it('portal opens the signed-in user’s own billing page, whatever the form says', async () => {
	const { response, calls } = await post('portal', userWith('cus_test_a'), {
		customerId: 'cus_test_b',
	});
	assert.equal(response.status, 301);
	assert.equal(
		response.headers.get('location'),
		'https://stripe.example/portal',
	);
	assert.deepEqual(calls, [
		{
			method: 'portal',
			params: {
				customer: 'cus_test_a',
				return_url: 'https://codetv.example/dashboard',
			},
		},
	]);
});

it('portal accepts a customer stored as an id or as an object', async () => {
	for (const customer of [
		'cus_test_a',
		{ id: 'cus_test_a', object: 'customer' },
	]) {
		const { response, calls } = await post('portal', userWith(customer));
		assert.equal(response.status, 301);
		assert.equal(calls[0].params.customer, 'cus_test_a');
	}
});

it('portal refuses a user without a usable customer and does not call Stripe', async () => {
	for (const customer of [
		undefined,
		'',
		'acct_test_a',
		42,
		{ id: 'sub_test_a' },
		{ object: 'customer' },
		{ id: 'cus_test_a', object: 'customer', deleted: true },
	]) {
		const { response, calls } = await post('portal', userWith(customer), {
			customerId: 'cus_test_b',
		});
		assert.equal(response.status, 404);
		assert.match(await response.text(), /no billing account/i);
		assert.deepEqual(calls, []);
	}
});

it('portal and checkout refuse signed-out requests and do not call Stripe', async () => {
	for (const name of ['portal', 'checkout'] as const) {
		const { response, calls } = await post(name, null, {
			customerId: 'cus_test_b',
			priceId: 'price_test',
		});
		assert.equal(response.status, 401);
		assert.deepEqual(calls, []);
	}
});

it('checkout uses the signed-in user’s own customer, whatever the form says', async () => {
	const { response, calls } = await post('checkout', userWith('cus_test_a'), {
		customerId: 'cus_test_b',
		priceId: 'price_test',
	});
	assert.equal(response.status, 301);
	assert.equal(calls.length, 1);
	assert.equal(calls[0].params.customer, 'cus_test_a');
	assert.deepEqual(calls[0].params.metadata, { userId: 'user_test_a' });
	assert.deepEqual(calls[0].params.line_items, [
		{ price: 'price_test', quantity: 1 },
	]);
});

it('checkout lets Stripe create the customer when the user has none', async () => {
	for (const customer of [
		undefined,
		{ id: 'cus_test_a', object: 'customer', deleted: true },
	]) {
		const { response, calls } = await post('checkout', userWith(customer), {
			customerId: 'cus_test_b',
			priceId: 'price_test',
		});
		assert.equal(response.status, 301);
		assert.equal(calls.length, 1);
		assert.equal('customer' in calls[0].params, false);
	}
});
