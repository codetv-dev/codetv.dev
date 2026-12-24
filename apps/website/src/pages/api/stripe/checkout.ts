import { type APIRoute } from 'astro';
import { stripe, type Stripe } from '@codetv/stripe';
import { getStripeCustomerId } from '../../../server/billing-customer';

export const POST: APIRoute = async ({ request, locals }) => {
	const user = await locals.currentUser();

	if (!user) {
		return new Response(null, {
			status: 401,
			statusText: 'Not authorized',
		});
	}

	const data = await request.formData();
	const price = data.get('priceId') as string;

	if (!price) {
		// TODO what's the right HTTP code here?
		return new Response(null, {
			status: 404,
			statusText: 'Not found',
		});
	}

	const url = new URL(request.url);
	url.pathname = '/dashboard';

	const options: Stripe.Checkout.SessionCreateParams = {
		success_url: url.toString(),
		line_items: [{ price, quantity: 1 }],
		metadata: { userId: user.id },
		mode: 'subscription',
	};

	// Without a customer, Stripe creates one during checkout.
	const customer = getStripeCustomerId(user);

	if (customer) {
		options.customer = customer;
	}

	const session = await stripe.checkout.sessions.create(options);

	return new Response(null, {
		status: 301,
		headers: {
			location: session.url!,
		},
	});
};
