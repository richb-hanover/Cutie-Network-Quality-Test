/**
 * iceServers() - the STUN servers for a peer connection, in the browser or on the server.
 * None by default: a browser can reach a Cutie server that has a public (or local) address
 * without STUN, and waiting for an unanswered STUN request can delay the connection by 5 s.
 * A server behind NAT needs one: set the server's STUN_URL environment variable.
 * @param stunUrl - for example "stun:stun.l.google.com:19302"
 */
export function iceServers(stunUrl?: string | null): RTCIceServer[] {
	const urls = stunUrl?.trim();
	return urls ? [{ urls }] : [];
}
