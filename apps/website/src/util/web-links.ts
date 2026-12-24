/** True for absolute `http:` and `https:` addresses, as a browser reads them. */
export function isWebUrl(value: string): boolean {
	try {
		return ['http:', 'https:'].includes(new URL(value).protocol);
	} catch {
		return false;
	}
}
