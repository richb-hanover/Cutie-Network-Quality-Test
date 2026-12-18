export type StatsSummary = {
	timestamp: number;
	bytesSent: number;
	bytesReceived: number;
	packetsSent: number;
	packetsReceived: number;
	messagesSent: number;
	messagesReceived: number;
	currentRoundTripTime: number | null;
};

/**
 * summarize() - reduce a WebRTC stats report to the numbers the GUI shows.
 * There can be several candidate pairs (network paths), in no particular order, so total
 * the traffic over all of them. The round-trip time comes from the pair in use: the one the
 * transport names or, where the browser doesn't say, the one that has sent the most.
 */
export function summarize(report: RTCStatsReport): StatsSummary {
	const summary: StatsSummary = {
		timestamp: Date.now(),
		bytesSent: 0,
		bytesReceived: 0,
		packetsSent: 0,
		packetsReceived: 0,
		messagesSent: 0,
		messagesReceived: 0,
		currentRoundTripTime: null
	};
	let selectedPairId: string | undefined;
	let busiestPairId: string | undefined;
	let mostBytesSent = -1;

	report.forEach((stat) => {
		if (stat.type === 'candidate-pair') {
			const bytesSent = stat.bytesSent ?? 0;
			summary.bytesSent += bytesSent;
			summary.bytesReceived += stat.bytesReceived ?? 0;
			summary.packetsSent += stat.packetsSent ?? 0;
			summary.packetsReceived += stat.packetsReceived ?? 0;
			if (bytesSent > mostBytesSent) {
				mostBytesSent = bytesSent;
				busiestPairId = stat.id;
			}
		}

		if (stat.type === 'transport') {
			selectedPairId = stat.selectedCandidatePairId ?? selectedPairId;
		}

		if (stat.type === 'data-channel') {
			summary.messagesSent = stat.messagesSent ?? summary.messagesSent;
			summary.messagesReceived = stat.messagesReceived ?? summary.messagesReceived;
		}
	});

	const pairInUse = report.get(selectedPairId ?? busiestPairId ?? '');
	summary.currentRoundTripTime = pairInUse?.currentRoundTripTime ?? null;

	return summary;
}

export function startStatsReporter(
	peer: RTCPeerConnection,
	callback: (summary: StatsSummary, report: RTCStatsReport) => void,
	intervalMs = 1_000
): () => void {
	let stopped = false;

	async function poll() {
		if (stopped || peer.connectionState === 'closed') {
			return;
		}

		try {
			const report = await peer.getStats();
			callback(summarize(report), report);
		} catch (error) {
			console.error('Failed to collect WebRTC stats', error);
		}

		if (!stopped) {
			setTimeout(poll, intervalMs);
		}
	}

	setTimeout(poll, intervalMs);

	return () => {
		stopped = true;
	};
}
