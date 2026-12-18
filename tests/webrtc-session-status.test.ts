import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { get } from 'svelte/store';

vi.mock('#lib/rtc-client.ts', () => ({ createServerConnection: vi.fn() }));
vi.mock('#lib/rtc-stats.ts', () => ({ startStatsReporter: () => () => {} }));

import { createServerConnection } from '#lib/rtc-client.ts';
import { connectToServer, disconnect, sessionStatus, webrtcState } from '#lib/webrtc.ts';

class FakePeer extends EventTarget {
	connectionState: RTCPeerConnectionState = 'connected';
	iceConnectionState: RTCIceConnectionState = 'connected';
	change(state: RTCPeerConnectionState) {
		this.connectionState = state;
		this.dispatchEvent(new Event('connectionstatechange'));
	}
}

let peer: FakePeer;
let reportError: (err: unknown) => void;
let finishConnecting: () => void;
let finishClosing: () => void;

/** Click Start; the connection stays pending until finishConnecting() is called. */
function clickStart(): Promise<void> {
	const connected = new Promise<void>((resolve) => (finishConnecting = resolve));
	const closed = new Promise<void>((resolve) => (finishClosing = resolve));
	vi.mocked(createServerConnection).mockImplementation((async (opts: {
		onError: (err: unknown) => void;
	}) => {
		reportError = opts.onError;
		await connected;
		peer = new FakePeer();
		return {
			peerConnection: peer,
			dataChannel: Object.assign(new EventTarget(), { readyState: 'open', send: () => {} }),
			connectionId: 'test-connection',
			close: () => closed
		};
	}) as unknown as typeof createServerConnection);
	return connectToServer();
}

async function startRunning() {
	const started = clickStart();
	finishConnecting();
	await started;
}

describe('sessionStatus', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(async () => {
		finishClosing();
		await disconnect('manual', { suppressMessage: true });
		await vi.advanceTimersByTimeAsync(0);
		vi.useRealTimers();
	});

	it('goes idle, connecting, running, stopping, idle over a normal test', async () => {
		expect(get(sessionStatus)).toBe('idle');
		const started = clickStart();
		expect(get(sessionStatus)).toBe('connecting');
		finishConnecting();
		await started;
		expect(get(sessionStatus)).toBe('running');
		const stopped = disconnect('manual');
		expect(get(sessionStatus)).toBe('stopping');
		finishClosing();
		await stopped;
		expect(get(sessionStatus)).toBe('idle');
	});

	it('stays running while the peer connection is disconnected but may recover', async () => {
		await startRunning();
		const seen: string[] = [];
		const unsubscribe = sessionStatus.subscribe((status) => seen.push(status));

		peer.change('disconnected');
		expect(get(webrtcState).connectionState).toBe('disconnected');
		peer.change('connected');
		unsubscribe();

		expect(seen).toEqual(['running']);
	});

	it('ends with the lost-connection message when the peer connection fails', async () => {
		await startRunning();
		peer.change('disconnected');
		expect(get(sessionStatus)).toBe('running');

		peer.change('failed');
		reportError(new Error('Lost connection to the server...'));
		finishClosing();
		await vi.advanceTimersByTimeAsync(0);

		expect(get(sessionStatus)).toBe('idle');
		expect(get(webrtcState).errorMessage).toBe('Lost connection to the server...');
	});

	it('passes the STUN setting on to the connection', async () => {
		vi.mocked(createServerConnection).mockRejectedValue(new Error('no server'));
		await connectToServer({ stunUrl: 'stun:stun.example.com:3478' });
		expect(createServerConnection).toHaveBeenLastCalledWith(
			expect.objectContaining({ stunUrl: 'stun:stun.example.com:3478' })
		);
	});

	it('returns to idle when the connection cannot be set up', async () => {
		vi.mocked(createServerConnection).mockRejectedValue(new Error('no server'));
		await connectToServer();
		expect(get(sessionStatus)).toBe('idle');
		expect(get(webrtcState).errorMessage).toBe('no server');
	});
});
