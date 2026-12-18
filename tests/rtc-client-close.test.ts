import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServerConnection } from '#lib/rtc-client.ts';

/** Just enough of a peer connection for negotiate() to succeed at once. */
class FakePeer extends EventTarget {
	iceGatheringState = 'complete';
	connectionState = 'connected';
	localDescription = { type: 'offer', sdp: '' };
	createDataChannel() {
		const channel = { label: 'client-data', close: () => {}, onopen: () => {} };
		queueMicrotask(() => channel.onopen());
		return channel;
	}
	createOffer = async () => this.localDescription;
	setLocalDescription = async () => {};
	setRemoteDescription = async () => {};
	addIceCandidate = async () => {};
	close() {}
}

describe('closing a server connection', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	it('sends the DELETE as JSON, so SvelteKit does not reject it as a cross-site form', async () => {
		const fetchMock = vi.fn(async () =>
			Response.json({ answer: { type: 'answer', sdp: '' }, connectionId: 'abc', candidates: [] })
		);
		vi.stubGlobal('RTCPeerConnection', FakePeer);
		vi.stubGlobal('fetch', fetchMock);

		const connection = await createServerConnection();
		await connection.close();

		expect(fetchMock).toHaveBeenLastCalledWith(
			'/api/webrtc?id=abc',
			expect.objectContaining({
				method: 'DELETE',
				headers: { 'Content-Type': 'application/json' }
			})
		);
	});
});
