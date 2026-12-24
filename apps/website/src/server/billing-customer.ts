type BillingUser = {
	publicMetadata?: { stripe?: { customer?: unknown } };
};

/**
 * The Stripe customer saved on a Clerk user, or undefined if there isn't one.
 *
 * Only the server writes `publicMetadata`, so this is the only place billing
 * routes should get a customer from. It can hold an id, a customer object or a
 * deleted customer. Stripe refuses new sessions for a deleted customer, so that
 * counts as having none.
 */
export function getStripeCustomerId(user: BillingUser): string | undefined {
	const customer = user.publicMetadata?.stripe?.customer;
	const id =
		typeof customer === 'object' && customer !== null
			? 'deleted' in customer && customer.deleted
				? undefined
				: 'id' in customer && customer.id
			: customer;

	return typeof id === 'string' && id.startsWith('cus_') ? id : undefined;
}
