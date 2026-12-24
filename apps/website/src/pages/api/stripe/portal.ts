import { type APIRoute } from 'astro';
import { stripe } from '@codetv/stripe';
import { getStripeCustomerId } from '../../../server/billing-customer';

export const POST: APIRoute = async ({ request, locals }) => {
	const user = await locals.currentUser();

	if (!user) {
		return new Response(null, {
			status: 401,
			statusText: 'Not authorized',
		});
	}

	const url = new URL(request.url);
	url.pathname = '/dashboard';

	const customer = getStripeCustomerId(user);

	if (!customer) {
		return new Response('There is no billing account for this user yet.', {
			status: 404,
		});
	}

	const session = await stripe.billingPortal.sessions.create({
		customer,
		return_url: url.toString(),
	});

	return new Response(null, {
		status: 301,
		headers: {
			location: session.url!,
		},
	});
};
