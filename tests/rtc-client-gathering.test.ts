import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	ICE_GATHER_TIMEOUT_MS,
	ICE_SETTLE_MS,
	waitForIceGatheringComplete
} from '#lib/rtc-client.ts';

const HOST = 'candidate:1 1 udp 2122260223 192.168.1.5 50000 typ host generation 0';
const PUBLIC =
	'candidate:2 1 udp 1686052607 203.0.113.7 50000 typ srflx raddr 192.168.1.5 rport 50000';

class FakePeer extends EventTarget {
	iceGatheringState = 'gathering';
	localDescription = { type: 'offer', sdp: '' };
	found(candidate: string) {
		this.dispatchEvent(Object.assign(new Event('icecandidate'), { candidate: { candidate } }));
	}
	complete() {
		this.iceGatheringState = 'complete';
		this.dispatchEvent(new Event('icegatheringstatechange'));
	}
}

describe('waitForIceGatheringComplete', () => {
	let peer: FakePeer;
	let finished: boolean;

	function startWaiting() {
		finished = false;
		void waitForIceGatheringComplete(peer as unknown as RTCPeerConnection).then(() => {
			finished = true;
		});
	}

	beforeEach(() => {
		vi.useFakeTimers();
		peer = new FakePeer();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('finishes as soon as gathering is complete', async () => {
		startWaiting();
		peer.found(HOST);
		peer.complete();
		await vi.advanceTimersByTimeAsync(0);
		expect(finished).toBe(true);
	});

	it('finishes once the public address is known and no more addresses arrive', async () => {
		startWaiting();
		peer.found(HOST);
		peer.found(PUBLIC);
		await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS - 1);
		expect(finished).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		expect(finished).toBe(true);
	});

	it('keeps waiting while more addresses arrive', async () => {
		startWaiting();
		peer.found(PUBLIC);
		await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS - 1);
		peer.found(HOST);
		await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS - 1);
		expect(finished).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		expect(finished).toBe(true);
	});

	it('notices a public address found before the wait began', async () => {
		peer.localDescription.sdp = `v=0\r\na=${PUBLIC}\r\n`;
		startWaiting();
		await vi.advanceTimersByTimeAsync(ICE_SETTLE_MS);
		expect(finished).toBe(true);
	});

	it('waits the full time limit when there is no public address', async () => {
		startWaiting();
		peer.found(HOST);
		await vi.advanceTimersByTimeAsync(ICE_GATHER_TIMEOUT_MS - 1);
		expect(finished).toBe(false);
		await vi.advanceTimersByTimeAsync(1);
		expect(finished).toBe(true);
	});
});
