import { spawnSync } from 'child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/** Run scan-log.js on these lines; return its "Disconnection reasons" as { reason: count }. */
function disconnectionReasons(lines: string[]): Record<string, number> {
	const dir = mkdtempSync(join(tmpdir(), 'scan-log-'));
	try {
		const logPath = join(dir, 'cutie.txt');
		writeFileSync(logPath, lines.join('\n'));
		const { stdout, status } = spawnSync('node', ['scan-log.js', logPath], { encoding: 'utf8' });
		expect(status).toBe(0);
		const section = stdout.split('── Disconnection reasons')[1].split('\n── ')[0];
		return Object.fromEntries(
			[...section.matchAll(/^ +(\d+) {2}(.+)$/gm)].map((m) => [m[2], Number(m[1])])
		);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

describe('scan-log.js disconnection reasons', () => {
	it('counts the reason on each "finalizing connection" line', () => {
		expect(
			disconnectionReasons([
				'[root:webrtcRegistry:INFO] finalizing connection: aaa reason: Client DELETE',
				'[root:webrtcRegistry:INFO] finalizing connection: bbb reason: Client DELETE',
				'[root:server:INFO] (01) UNEXPECTED connection close: id=ccc state=closed iceState=closed',
				'[root:webrtcRegistry:INFO] finalizing connection: ccc reason: closed / complete',
				'[root:webrtcRegistry:INFO] finalizing connection: ddd reason: Server timeout after 2h10m',
				'[root:server:INFO] Connection ddd closed by server timeout after 130 minutes'
			])
		).toEqual({
			'Client DELETE': 2,
			'closed / complete': 1,
			'Server timeout after 2h10m': 1
		});
	});

	it('works out the reason in logs from before it was on that line', () => {
		expect(
			disconnectionReasons([
				'[root:server:DEBUG] (01) Deleting connection: aaa',
				'[root:webrtcRegistry:INFO] finalizing connection: aaa',
				'[root:server:INFO] (01) UNEXPECTED connection close: id=bbb state=closed iceState=closed',
				'[root:webrtcRegistry:INFO] finalizing connection: bbb',
				'[root:webrtcRegistry:INFO] finalizing connection: ccc',
				'[root:server:INFO] Connection ccc closed by server timeout after 130 minutes',
				'[root:webrtcRegistry:INFO] finalizing connection: ddd'
			])
		).toEqual({
			'Client DELETE': 1,
			'unexpected close': 1,
			'server timeout': 1,
			'not recorded': 1
		});
	});

	it('ignores the "manual" stop older versions logged on every page load', () => {
		expect(
			disconnectionReasons([
				'[root:webrtc:INFO] Stopping collection - reason: manual',
				'[root:webrtc:INFO] Clicked Stop button - reason: manual',
				'[root:webrtc:INFO] Stopping collection - reason: error'
			])
		).toEqual({ 'stop:error': 1 });
	});
});
