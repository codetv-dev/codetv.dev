import { ActionError, defineAction } from 'astro:actions';
import { z } from 'astro:content';
import { inngest } from '@codetv/inngest';
import { addSubscriber } from '@codetv/kit';
import { getPersonByClerkId } from '@codetv/sanity';
import { isWebUrl } from '../util/web-links';

/**
 * The profile that belongs to the signed-in user. Actions that change a profile
 * take its id from here, never from the submitted form.
 */
async function requireOwnProfile(locals: App.Locals) {
	const user = await locals.currentUser();

	if (!user) {
		throw new ActionError({
			code: 'UNAUTHORIZED',
			message: 'Sign in to update your profile.',
		});
	}

	// Skip the CDN so a profile created moments ago is found.
	const person = await getPersonByClerkId(
		{ user_id: user.id },
		{ useCdn: false },
	);

	if (!person) {
		throw new ActionError({
			code: 'NOT_FOUND',
			message: 'We couldn’t find a profile for your account.',
		});
	}

	return {
		id: person._id,
		username: user.username ?? person.slug?.current ?? '',
	};
}

export const server = {
	user: {
		updateProfile: defineAction({
			accept: 'form',
			handler: async (formData, context) => {
				const { id, username } = await requireOwnProfile(context.locals);

				const linkLabels = formData.getAll('link_label[]');
				const linkUrls = formData.getAll('link_url[]');
				const links = linkUrls
					.map((url, i) => {
						if (!url) {
							return false;
						}

						return {
							label: linkLabels.at(i) ?? '',
							url,
						};
					})
					.filter((val) => val !== false);

				const rawInput = {
					id,
					username,
					bio: formData.get('bio') ?? '',
					links,
				};

				const schema = z.object({
					id: z.string(),
					username: z.string(),
					bio: z.string(),
					// Only web links are saved. Any other kind is left out.
					links: z
						.array(
							z.object({
								label: z.string(),
								url: z.string(),
							}),
						)
						.transform((links) => links.filter(({ url }) => isWebUrl(url))),
				});

				const data = schema.parse(rawInput);

				try {
					await inngest.send({
						name: 'codetv/user.profile.update',
						data,
					});

					return data;
				} catch (err) {
					console.log({ err });
				}
			},
		}),
		addToDiscord: defineAction({
			async handler(_, context) {
				const user = await context.locals.currentUser();

				if (!user) {
					return false;
				}

				await inngest.send({
					name: 'discord/user.role.add',
					data: {
						type: 'alumni',
						userId: user.id,
						role: 'wdc_alumni',
					},
				});

				return true;
			},
		}),
	},
	forms: {
		wdc: defineAction({
			accept: 'form',
			handler: async (formData, context) => {
				const { id, username } = await requireOwnProfile(context.locals);

				const linkLabels = formData.getAll('link_label[]');
				const linkUrls = formData.getAll('link_url[]');
				const links = linkUrls
					.map((url, i) => {
						if (!url) {
							return false;
						}

						return {
							label: linkLabels.at(i) ?? '',
							url,
						};
					})
					.filter((val) => val !== false);

				const rawInput = {
					signature: formData.get('signature'),
					role: formData.get('role'),
					reimbursement: formData.get('reimbursement'),
					email: formData.get('email'),
					phone: formData.get('phone'),
					groupchat: formData.get('groupchat'),
					bio: formData.get('bio') ?? '',
					links,
					dietaryRequirements: formData.get('dietaryRequirements') ?? '',
					foodAdventurousness: formData.get('foodAdventurousness'),
					coffee: formData.get('coffee') ?? '',
					id,
					username,
				};

				const InputSchema = z.object({
					signature: z.string(),
					role: z.union([z.literal('developer'), z.literal('advisor')]),
					reimbursement: z.coerce.boolean(),
					email: z.string(),
					phone: z.string(),
					groupchat: z.coerce.boolean(),
					bio: z.string().optional(),
					// Only web links are saved. Any other kind is left out.
					links: z
						.array(
							z.object({
								label: z.string(),
								url: z.string(),
							}),
						)
						.transform((links) => links.filter(({ url }) => isWebUrl(url))),
					dietaryRequirements: z.string().optional(),
					foodAdventurousness: z.coerce.number(),
					coffee: z.string().optional(),
					id: z.string(),
					username: z.string(),
				});

				const data = InputSchema.parse(rawInput);

				try {
					await inngest.send({
						name: 'codetv/forms.wdc.submit',
						data,
					});

					return data;
				} catch (err) {
					console.log({ err });
					return {
						error: err,
					};
				}
			},
		}),
		wdc_aws: defineAction({
			accept: 'form',
			handler: async (formData) => {
				const rawInput = {
					inregion: formData.get('inregion'),
					inperson: formData.get('inperson'),
					dates: formData.get('dates'),
					name: formData.get('name'),
					email: formData.get('email'),
					location: formData.get('location'),
					strengths: formData.get('strengths') ?? '',
					teammates: formData.get('teammates') ?? '',
					id: formData.get('id'),
					username: formData.get('username'),
				};

				console.log(JSON.stringify(rawInput));

				const InputSchema = z.object({
					inregion: z.coerce.boolean(),
					inperson: z.coerce.boolean(),
					dates: z.coerce.boolean(),
					name: z.string(),
					email: z.string(),
					location: z.string(),
					strengths: z.string().optional(),
					teammates: z.string().optional(),
					id: z.string(),
					username: z.string(),
				});

				const data = InputSchema.parse(rawInput);

				console.log(JSON.stringify(data));

				try {
					// TODO update Inngest actions
					await inngest.send({
						name: 'codetv/forms.wdc-aws.submit',
						data,
					});

					return data;
				} catch (err) {
					console.log({ err });
					return {
						error: err,
					};
				}
			},
		}),
		lwj: defineAction({
			async handler(_, context) {
				const user = await context.locals.currentUser();

				if (!user) {
					return false;
				}

				const { ids } = await inngest.send({
					name: 'codetv/forms.lwj.book',
				});

				return ids;
			},
		}),
	},
	newsletter: {
		subscribe: defineAction({
			accept: 'json',
			handler: async (input) => {
				const schema = z.object({
					firstName: z.string(),
					email: z.string().email(),
				});

				const { firstName, email } = schema.parse(input);

				const subscriber = await addSubscriber(firstName, email);

				return subscriber;
			},
		}),
	},
};
