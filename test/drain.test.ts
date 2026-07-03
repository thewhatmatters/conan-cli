import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";

import { CANCEL_DRAIN_MS, drainStdin } from "../src/drain.js";

/**
 * Unit tests for the menu-cancel stdin drain: input arriving in the grace
 * window is discarded (raw mode makes a second Ctrl-C a plain byte), and
 * the stream is handed back quiet — paused, listener removed, raw mode
 * restored — so the spawned claude inherits an untouched tty.
 */

class FakeStdin extends EventEmitter {
  isTTY = true;
  isRaw = false;
  rawModeCalls: boolean[] = [];
  resumeCalls = 0;
  pauseCalls = 0;

  setRawMode(mode: boolean): this {
    this.isRaw = mode;
    this.rawModeCalls.push(mode);
    return this;
  }
  resume(): this {
    this.resumeCalls += 1;
    return this;
  }
  pause(): this {
    this.pauseCalls += 1;
    return this;
  }
}

test("drain discards input during the window and restores the terminal after", async () => {
  const stdin = new FakeStdin();
  const pending = drainStdin(50, stdin);

  // Mid-window: raw mode is on (Ctrl-C is a byte, not a SIGINT) and the
  // discard listener is attached; a second Ctrl-C lands here harmlessly.
  assert.equal(stdin.isRaw, true);
  assert.equal(stdin.listenerCount("data"), 1);
  assert.equal(stdin.resumeCalls, 1);
  stdin.emit("data", Buffer.from([0x03]));

  await pending;
  assert.deepEqual(stdin.rawModeCalls, [true, false]);
  assert.equal(stdin.listenerCount("data"), 0, "discard listener must be removed");
  assert.equal(stdin.pauseCalls, 1, "stream must be paused before the handoff");
});

test("drain waits the full window before resolving", async () => {
  const stdin = new FakeStdin();
  const start = Date.now();
  await drainStdin(80, stdin);
  assert.ok(Date.now() - start >= 70, "resolved before the grace window elapsed");
});

test("drain restores a stream that was already in raw mode", async () => {
  const stdin = new FakeStdin();
  stdin.isRaw = true;
  await drainStdin(10, stdin);
  assert.deepEqual(stdin.rawModeCalls, [true, true]);
});

test("non-TTY stdin is a no-op — nothing to drain, no mode changes", async () => {
  const stdin = new FakeStdin();
  stdin.isTTY = false;
  await drainStdin(50, stdin);
  assert.deepEqual(stdin.rawModeCalls, []);
  assert.equal(stdin.resumeCalls, 0);
  assert.equal(stdin.listenerCount("data"), 0);
});

test("default grace window is ~400ms (imperceptible-but-sufficient contract)", () => {
  assert.equal(CANCEL_DRAIN_MS, 400);
});
