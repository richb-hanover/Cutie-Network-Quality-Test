import { afterEach, describe, expect, it, vi } from 'vitest';
import { iceServers } from '#lib/ice-servers.ts';
import { createServerConnection } from '#lib/rtc-client.ts';

const STUN = 'stun:stun.example.com:3478';

describe('iceServers', () => {
	it.each([undefined, null, '', '  '])('uses no STUN server when the setting is %j', (value) => {
		expect(iceServers(value)).toEqual([]);
	});

	it('uses the STUN server that is set', () => {
		expect(iceServers(` ${STUN} `)).toEqual([{ urls: STUN }]);
	});
});

describe('createServerConnection', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	/** The configuration given to RTCPeerConnection, which then refuses to go any further. */
	async function configFor(options: Parameters<typeof createServerConnection>[0]) {
		let config: RTCConfiguration | undefined;
		vi.stubGlobal(
			'RTCPeerConnection',
			class {
				constructor(given: RTCConfiguration) {
					config = given;
					throw new Error('far enough');
				}
			}
		);
		await expect(createServerConnection(options)).rejects.toThrow('far enough');
		return config;
	}

	it('asks no STUN server by default', async () => {
		expect(await configFor({})).toEqual({ iceServers: [] });
	});

	it('asks the STUN server it is given', async () => {
		expect(await configFor({ stunUrl: STUN })).toEqual({ iceServers: [{ urls: STUN }] });
	});
});
