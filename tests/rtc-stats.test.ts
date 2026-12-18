import { describe, expect, it } from 'vitest';
import { summarize } from '#lib/rtc-stats.ts';

const idle = {
	id: 'idle',
	type: 'candidate-pair',
	state: 'succeeded',
	bytesSent: 1_500,
	bytesReceived: 1_400,
	packetsSent: 15,
	packetsReceived: 14,
	currentRoundTripTime: 0.9
};
const busy = {
	id: 'busy',
	type: 'candidate-pair',
	state: 'succeeded',
	bytesSent: 12_000,
	bytesReceived: 11_000,
	packetsSent: 120,
	packetsReceived: 110,
	currentRoundTripTime: 0.02
};
const transport = { id: 'T', type: 'transport', selectedCandidatePairId: 'busy' };

function report(...stats: Array<{ id: string }>): RTCStatsReport {
	return new Map(stats.map((stat) => [stat.id, stat])) as unknown as RTCStatsReport;
}

describe('summarize', () => {
	it.each([
		['busy pair first', [busy, idle, transport]],
		['idle pair first', [idle, busy, transport]],
		['no transport stats', [busy, idle]]
	])('totals every candidate pair, whatever the order: %s', (_name, stats) => {
		expect(summarize(report(...stats))).toMatchObject({
			bytesSent: 13_500,
			bytesReceived: 12_400,
			packetsSent: 135,
			packetsReceived: 124,
			currentRoundTripTime: 0.02
		});
	});

	it('reports zeros before any candidate pair exists', () => {
		expect(summarize(report())).toMatchObject({ bytesSent: 0, currentRoundTripTime: null });
	});
});
