import { iceServers } from './ice-servers';
import { getLogger } from './logger';
const logger = getLogger('rtc-client');

const DEFAULT_SIGNAL_URL = '/api/webrtc';
export const ICE_GATHER_TIMEOUT_MS = 5_000;
// Once the public address is known, how long with no new addresses before we stop gathering
export const ICE_SETTLE_MS = 500;
// The goodbye to the server is a courtesy; don't hold up the GUI when the network is gone
export const CLOSE_REQUEST_TIMEOUT_MS = 3_000;

const MAX_PLAIN_ERROR_LENGTH = 200;

/**
 * describeSignalingError() - turn a failed signaling response into a message fit for the UI.
 * A proxy in front of the server (Apache, nginx) answers 502/503 with an HTML page, which
 * must never be shown raw. SvelteKit's own errors are JSON with a `message` field.
 * @param status - the HTTP status
 * @param body - the response body text
 * @param contentType - the Content-Type header, if any
 * @returns a one-line, human-readable message
 */
export function describeSignalingError(
	status: number,
	body: string,
	contentType: string | null
): string {
	const text = body.trim();
	const isHtml = /html/i.test(contentType ?? '') || /^<(!doctype|html)/i.test(text);
	if (isHtml) {
		return `The Cutie server is unavailable right now (${status}). Try again later.`;
	}

	let detail = text;
	try {
		const parsed: unknown = JSON.parse(text);
		const message = (parsed as { message?: unknown } | null)?.message;
		if (typeof message === 'string') {
			detail = message.trim();
		}
	} catch {
		// not JSON: use the plain text as is
	}

	if (detail && detail.length <= MAX_PLAIN_ERROR_LENGTH && !detail.includes('\n')) {
		return `Cutie server error (${status}): ${detail}`;
	}
	return `Cutie server error (${status})`;
}

function shouldNormaliseAddress(address: string | null | undefined): boolean {
	if (!address) {
		return false;
	}

	const value = address.toLowerCase();
	return value.endsWith('.local') || value === 'localhost' || value === '::1' || value === '[::1]';
}

function normaliseCandidateString(candidateString: string | undefined | null): {
	candidate: string | undefined | null;
	replaced: boolean;
} {
	if (!candidateString) {
		return { candidate: candidateString, replaced: false };
	}

	const prefix = 'candidate:';
	const hasPrefix = candidateString.startsWith(prefix);
	const body = hasPrefix ? candidateString.slice(prefix.length) : candidateString;
	const parts = body.trim().split(/\s+/);

	if (parts.length < 6) {
		return { candidate: candidateString, replaced: false };
	}

	const addressIndex = 4;
	const typeIndex = parts.indexOf('typ');
	const candidateType = typeIndex !== -1 ? parts[typeIndex + 1] : undefined;
	const address = parts[addressIndex];

	if (candidateType !== 'host' || !shouldNormaliseAddress(address)) {
		return { candidate: candidateString, replaced: false };
	}

	parts[addressIndex] = '127.0.0.1';
	const rebuiltBody = parts.join(' ');
	const rebuilt = hasPrefix ? `${prefix}${rebuiltBody}` : rebuiltBody;

	return {
		candidate: rebuilt,
		replaced: true
	};
}

function normaliseSdpCandidates(sdp: string | null | undefined): {
	sdp: string | null | undefined;
	replacements: number;
} {
	if (!sdp) {
		return { sdp, replacements: 0 };
	}

	let replacements = 0;

	const normalised = sdp.replace(/^a=candidate:.*$/gm, (line) => {
		const candidatePart = line.slice(2).trim();
		const { candidate, replaced } = normaliseCandidateString(candidatePart);
		if (replaced) {
			replacements += 1;
		}
		return `a=${candidate}`;
	});

	return { sdp: normalised, replacements };
}

function extractCandidatesFromSdp(sdp: string | null | undefined): RTCIceCandidateInit[] {
	if (!sdp) {
		return [];
	}

	const candidates: RTCIceCandidateInit[] = [];
	let currentMid: string | null = null;
	let currentMLineIndex = -1;

	for (const line of sdp.split(/\r?\n/)) {
		if (line.startsWith('m=')) {
			currentMLineIndex += 1;
		} else if (line.startsWith('a=mid:')) {
			currentMid = line.slice('a=mid:'.length).trim();
		} else if (line.startsWith('a=candidate:')) {
			candidates.push(
				normaliseLocalCandidate({
					candidate: line.slice(2).trim(),
					sdpMid: currentMid ?? undefined,
					sdpMLineIndex: currentMLineIndex >= 0 ? currentMLineIndex : undefined
				})
			);
		}
	}

	return candidates;
}

type CandidateInfo = {
	type: string;
	address: string;
	port: string;
	protocol: string;
	raw: string;
};

function extractCandidateInfo(
	candidateInit: RTCIceCandidateInit | null | undefined
): CandidateInfo | null {
	if (!candidateInit?.candidate) {
		return null;
	}

	const parts = candidateInit.candidate.trim().split(/\s+/);
	if (parts.length < 8) {
		return null;
	}

	const typeIndex = parts.indexOf('typ');
	const addressIndex = 4;
	const portIndex = 5;

	return {
		type: typeIndex !== -1 ? parts[typeIndex + 1] : 'unknown',
		address: parts[addressIndex],
		port: parts[portIndex],
		protocol: parts[2],
		raw: candidateInit.candidate
	};
}

function logCandidate(stage: 'Local' | 'Remote', candidateInit: RTCIceCandidateInit): void {
	const info = extractCandidateInfo(candidateInit);
	if (!info) {
		logger.debug(`[RTC] ${stage} ICE candidate`, candidateInit);
		// console.log(`[RTC] ${stage} ICE candidate`, candidateInit);
		return;
	}

	if (info.type === 'host') {
		return;
	}

	logger.info(`[RTC] ${stage} ICE candidate: ${JSON.stringify(info.raw)}`);
}

function logGatheringSummary(stage: 'Local' | 'Remote', candidates: RTCIceCandidateInit[]): void {
	const counts = candidates.reduce<Record<string, number>>((acc, candidateInit) => {
		const info = extractCandidateInfo(candidateInit);
		if (!info) {
			acc.unknown = (acc.unknown ?? 0) + 1;
			return acc;
		}
		acc[info.type] = (acc[info.type] ?? 0) + 1;
		return acc;
	}, {});

	logger.debug(
		`[RTC] ${stage} ICE gathering complete ${candidates.length} ${JSON.stringify(counts)}`
	);
}

function normaliseLocalCandidate(candidateInit: RTCIceCandidateInit): RTCIceCandidateInit {
	if (!candidateInit?.candidate) {
		return candidateInit;
	}

	const { candidate, replaced } = normaliseCandidateString(candidateInit.candidate);
	if (!replaced) {
		return candidateInit;
	}

	return {
		...candidateInit,
		candidate: candidate ?? undefined
	};
}

/** A server-reflexive candidate is our public address, as a STUN server sees it. */
const PUBLIC_CANDIDATE = / typ srflx\b/;

/**
 * waitForIceGatheringComplete() - wait until we know enough addresses to contact the server:
 * - gathering is complete, or
 * - the public address is known and no new address has arrived for ICE_SETTLE_MS. The browser
 *   asks STUN from every network interface, and one that gets no reply (a VPN or virtual
 *   machine network, say) would otherwise hold up the rest, or
 * - ICE_GATHER_TIMEOUT_MS has passed.
 */
export function waitForIceGatheringComplete(peer: RTCPeerConnection): Promise<void> {
	if (peer.iceGatheringState === 'complete') {
		return Promise.resolve();
	}

	return new Promise((resolve) => {
		let settleTimer: ReturnType<typeof setTimeout> | undefined;
		// The public address may have been found before this wait began
		let hasPublicAddress = PUBLIC_CANDIDATE.test(peer.localDescription?.sdp ?? '');

		const restartSettleTimer = () => {
			clearTimeout(settleTimer);
			settleTimer = setTimeout(() => {
				logger.info('ICE gathering settled: public address known, no new candidates');
				finish();
			}, ICE_SETTLE_MS);
		};

		const handleCandidate = (event: RTCPeerConnectionIceEvent) => {
			const candidate = event.candidate?.candidate;
			if (!candidate) {
				return;
			}
			hasPublicAddress ||= PUBLIC_CANDIDATE.test(candidate);
			if (hasPublicAddress) {
				restartSettleTimer();
			}
		};

		const finish = () => {
			logger.info('ICE gathering finished. Final state:', peer.iceGatheringState);
			clearTimeout(timeout);
			clearTimeout(settleTimer);
			peer.removeEventListener?.('icegatheringstatechange', handleStateChange);
			peer.removeEventListener?.('icecandidate', handleCandidate);
			resolve();
		};

		const handleStateChange = () => {
			logger.info('ICE gathering state changed to:', peer.iceGatheringState);
			// console.log('ICE gathering state changed to:', peer.iceGatheringState);
			if (peer.iceGatheringState === 'complete') {
				finish();
			}
		};

		const timeout = setTimeout(() => {
			logger.info('ICE gathering TIMEOUT. State:', peer.iceGatheringState);
			finish();
		}, ICE_GATHER_TIMEOUT_MS);

		peer.addEventListener?.('icecandidate', handleCandidate);
		if (hasPublicAddress) {
			restartSettleTimer();
		}

		if (peer.addEventListener) {
			peer.addEventListener('icegatheringstatechange', handleStateChange);
		} else {
			const original = peer.onicegatheringstatechange;
			peer.onicegatheringstatechange = (...args) => {
				handleStateChange();
				original?.apply(peer, args);
			};
		}
	});
}

type NegotiationHandlers = {
	label?: string;
	onDataChannelMessage?: (event: MessageEvent, dataChannel: RTCDataChannel) => void;
	onDataChannelOpen?: ((dataChannel: RTCDataChannel) => void) | null;
	onDataChannelClose?: (dataChannel: RTCDataChannel) => void;
};

async function negotiate(
	peer: RTCPeerConnection,
	signalUrl: string,
	connectionInit: NegotiationHandlers = {}
): Promise<{ connectionId: string; dataChannel: RTCDataChannel }> {
	const gatheredCandidates: RTCIceCandidateInit[] = [];
	const candidateListener = (event: RTCPeerConnectionIceEvent) => {
		if (event.candidate) {
			const candidateInit =
				typeof event.candidate.toJSON === 'function'
					? event.candidate.toJSON()
					: {
							candidate: event.candidate.candidate,
							sdpMid: event.candidate.sdpMid ?? undefined,
							sdpMLineIndex: event.candidate.sdpMLineIndex ?? undefined,
							usernameFragment: event.candidate.usernameFragment ?? undefined
						};

			if (candidateInit.candidate) {
				logCandidate('Local', candidateInit);
				gatheredCandidates.push(normaliseLocalCandidate(candidateInit));
			}
		}
	};

	let originalCandidateHandler:
		((this: RTCPeerConnection, ev: RTCPeerConnectionIceEvent) => void) | null = null;

	if (peer.addEventListener) {
		peer.addEventListener('icecandidate', candidateListener);
	} else {
		originalCandidateHandler = peer.onicecandidate;
		peer.onicecandidate = (...args: Parameters<NonNullable<typeof peer.onicecandidate>>) => {
			const [event] = args;
			if (event?.candidate) {
				const candidate = event.candidate;
				const candidateInit =
					typeof candidate.toJSON === 'function'
						? candidate.toJSON()
						: {
								candidate: candidate.candidate,
								sdpMid: candidate.sdpMid ?? undefined,
								sdpMLineIndex: candidate.sdpMLineIndex ?? undefined,
								usernameFragment: candidate.usernameFragment ?? undefined
							};

				if (candidateInit.candidate) {
					logCandidate('Local', candidateInit);
					gatheredCandidates.push(normaliseLocalCandidate(candidateInit));
				}
			}
			originalCandidateHandler?.apply(peer, args);
		};
	}

	const dataChannel = peer.createDataChannel(connectionInit?.label ?? 'client-data', {
		ordered: false,
		maxRetransmits: 0
	});
	dataChannel.binaryType = 'arraybuffer';
	const channelPromise = new Promise<RTCDataChannel>((resolve) => {
		dataChannel.onopen = () => resolve(dataChannel);
	});

	if (connectionInit?.onDataChannelMessage) {
		dataChannel.onmessage = (event) => {
			Promise.resolve(connectionInit.onDataChannelMessage?.(event, dataChannel)).catch((error) => {
				logger.error('Data channel message handler failed', error);
			});
		};
	}

	if (connectionInit?.onDataChannelOpen) {
		dataChannel.addEventListener?.('open', () => connectionInit.onDataChannelOpen?.(dataChannel));
	} else if (connectionInit?.onDataChannelOpen === null) {
		// explicit no-op
	}

	if (connectionInit?.onDataChannelClose) {
		dataChannel.onclose = () => connectionInit.onDataChannelClose?.(dataChannel);
	}

	logger.info('[RTC] Starting ICE gathering');
	const offer = await peer.createOffer();
	await peer.setLocalDescription(offer);
	await waitForIceGatheringComplete(peer);
	logger.info(
		`[RTC] ICE gather ended: ${gatheredCandidates.length} candidates (${peer.iceGatheringState})`
	);

	const localDescription = peer.localDescription;
	if (!localDescription) {
		throw new Error('Local description is missing after ICE gathering');
	}

	const { sdp: normalisedSdp, replacements } = normaliseSdpCandidates(localDescription.sdp ?? '');
	if (replacements > 0) {
		logger.info(`[RTC] Normalised ${replacements} candidate(s) in local SDP`);

		// logger.debug(`[RTC] Normalised ${replacements} candidate(s) in local SDP`);
	}

	let candidatePayload = gatheredCandidates;
	if (candidatePayload.length === 0) {
		candidatePayload = extractCandidatesFromSdp(normalisedSdp);
		if (candidatePayload.length > 0) {
			logger.debug(`[RTC] Derived ${candidatePayload.length} candidate(s) from SDP`);
		}
	}

	logGatheringSummary('Local', candidatePayload);

	logger.info(`[RTC] Sending offer to server (${candidatePayload.length} local candidates)`);
	const response = await fetch(signalUrl, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			offer: {
				type: localDescription.type,
				sdp: normalisedSdp
			},
			candidates: candidatePayload
		})
	});

	if (!response.ok) {
		const body = await response.text();
		logger.info(`[RTC] Signaling request failed (${response.status}): ${body}`);
		throw new Error(
			describeSignalingError(response.status, body, response.headers.get('content-type'))
		);
	}

	const { answer, connectionId, candidates: remoteCandidates = [] } = await response.json();
	logger.info(`[RTC] Answer received: ${remoteCandidates.length} remote candidates`);
	await peer.setRemoteDescription(answer);

	for (const candidate of remoteCandidates as RTCIceCandidateInit[]) {
		if (!candidate?.candidate) {
			continue;
		}
		try {
			const normalised = normaliseLocalCandidate(candidate);
			logCandidate('Remote', normalised);
			await peer.addIceCandidate(new RTCIceCandidate(normalised));
		} catch (err) {
			logger.warn('Failed to add server ICE candidate', err);
		}
	}
	try {
		await peer.addIceCandidate(null);
	} catch (err) {
		logger.warn('Failed to finalize server ICE candidates', err);
	}

	await channelPromise;

	if (peer.removeEventListener) {
		peer.removeEventListener('icecandidate', candidateListener);
	} else {
		peer.onicecandidate = originalCandidateHandler;
	}

	logger.info(`Peer connection established: connectionId ${connectionId}`);
	return {
		connectionId,
		dataChannel
	};
}

export type CreateServerConnectionOptions = {
	rtcConfig?: RTCConfiguration;
	stunUrl?: string | null;
	signalUrl?: string;
	label?: string;
	onMessage?: (event: MessageEvent, dataChannel?: RTCDataChannel) => void | Promise<void>;
	onOpen?: (dataChannel: RTCDataChannel) => void;
	onError?: (error: unknown) => void;
};

export type ServerConnection = {
	peerConnection: RTCPeerConnection;
	dataChannel: RTCDataChannel;
	connectionId: string;
	close: () => Promise<void>;
};

export async function createServerConnection(
	options: CreateServerConnectionOptions = {}
): Promise<ServerConnection> {
	const {
		rtcConfig,
		stunUrl,
		signalUrl = DEFAULT_SIGNAL_URL,
		onMessage,
		onOpen,
		onError,
		label
	} = options;
	let latestConnectionId: string | null = null;

	const peer = new RTCPeerConnection(rtcConfig ?? { iceServers: iceServers(stunUrl) });

	peer.onconnectionstatechange = () => {
		logger.info(
			`Peer connection state: ${peer.connectionState} (connectionId: ${
				latestConnectionId ?? 'pending'
			})`
		);
		if (peer.connectionState === 'failed') {
			onError?.(new Error('Lost connection to the server...'));
		}
	};

	const { connectionId, dataChannel } = await negotiate(peer, signalUrl, {
		label,
		onDataChannelMessage: onMessage,
		onDataChannelOpen: onOpen,
		onDataChannelClose: onError
			? (channel) => {
					logger.info(
						`Data channel "${channel.label}" closed (readyState=${channel.readyState}, ` +
							`peer=${peer.connectionState}, ice=${peer.iceConnectionState})`
					);
					onError(new Error('Lost connection to the server...'));
				}
			: undefined
	});
	latestConnectionId = connectionId;

	async function close() {
		try {
			dataChannel.close();
		} catch {
			// ignore channel close errors
		}
		peer.close();
		try {
			await fetch(`${signalUrl}?id=${encodeURIComponent(connectionId)}`, {
				method: 'DELETE',
				// Without a content type, SvelteKit's cross-site form check rejects this when a
				// proxy's https origin differs from the http one that the server sees
				headers: { 'Content-Type': 'application/json' },
				signal: AbortSignal.timeout(CLOSE_REQUEST_TIMEOUT_MS)
			});
		} catch {
			// ignore network errors on cleanup
		}
	}

	return {
		peerConnection: peer,
		dataChannel,
		connectionId,
		close
	};
}
