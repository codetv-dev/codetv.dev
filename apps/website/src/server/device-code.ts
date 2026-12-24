/** `adjective-animal-number`, as `human-readable-ids` makes in oauth/device/code. */
const DEVICE_CODE = /^[a-z]+-[a-z]+-\d{1,3}$/;

/** The device code from a link, or an empty string if it isn't one of ours. */
export function readDeviceCode(value: string | null): string {
	return value && DEVICE_CODE.test(value) ? value : '';
}
