/**
 * Stdin-drain grace window for the menu-cancel path. A user who double-taps
 * Ctrl-C means "get me out of the menu" — not "and also kill the claude
 * session that hasn't finished booting yet". After a cancel resolves to
 * start-claude, we hold the terminal briefly and discard whatever arrives:
 * raw mode turns a rapid second Ctrl-C into a plain 0x03 byte we swallow,
 * instead of a SIGINT the tty would deliver to the just-spawned child.
 *
 * Explicit menu selections never come through here — the one-keystroke
 * escape hatch stays instant.
 */

export const CANCEL_DRAIN_MS = 400;

/** The slice of a TTY read stream the drain needs; widened so tests can fake it. */
export interface DrainableStdin {
  isTTY?: boolean | undefined;
  isRaw?: boolean | undefined;
  setRawMode?: (mode: boolean) => unknown;
  on(event: "data", listener: (chunk: Buffer) => void): unknown;
  off(event: "data", listener: (chunk: Buffer) => void): unknown;
  resume(): unknown;
  pause(): unknown;
}

/**
 * Discard pending stdin input for `ms`, then restore the stream (paused,
 * original raw-mode state) so the handoff child inherits a quiet tty.
 * No-op without a TTY — there is no keyboard to race there.
 */
export function drainStdin(
  ms: number = CANCEL_DRAIN_MS,
  stdin: DrainableStdin = process.stdin,
): Promise<void> {
  if (stdin.isTTY !== true || typeof stdin.setRawMode !== "function") {
    return Promise.resolve();
  }
  const setRawMode = stdin.setRawMode.bind(stdin);
  const wasRaw = stdin.isRaw === true;
  const discard = (): void => {};
  setRawMode(true);
  stdin.on("data", discard);
  stdin.resume();
  return new Promise((resolve) => {
    setTimeout(() => {
      stdin.off("data", discard);
      stdin.pause();
      setRawMode(wasRaw);
      resolve();
    }, ms);
  });
}
