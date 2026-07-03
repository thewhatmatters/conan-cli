#!/usr/bin/env python3
"""Pty host for the e2e smoke test.

Runs a command on a real pty (80x24), relays host stdin -> pty master and
pty output -> host stdout, and exits with the child's exit status. Exists
because macOS script(1) rejects the socketpair stdio Node's child_process
provides ("tcgetattr/ioctl: Operation not supported on socket"), and Node
has no native pty API.
"""

import fcntl
import os
import pty
import select
import struct
import sys
import termios

pid, master = pty.fork()
if pid == 0:
    # In the child: fd 0 is the pty slave. Size it before exec so the CLI
    # never observes a 0x0 terminal (which makes clack wrap every character).
    fcntl.ioctl(0, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))
    os.execvp(sys.argv[1], sys.argv[1:])

stdin_fd = sys.stdin.fileno()
stdin_open = True
while True:
    watch = [master] + ([stdin_fd] if stdin_open else [])
    ready, _, _ = select.select(watch, [], [])
    if master in ready:
        try:
            data = os.read(master, 4096)
        except OSError:  # EIO: child side closed
            break
        if not data:
            break
        os.write(1, data)
    if stdin_fd in ready:
        data = os.read(stdin_fd, 4096)
        if not data:
            stdin_open = False
        else:
            os.write(master, data)

_, status = os.waitpid(pid, 0)
code = os.waitstatus_to_exitcode(status)
sys.exit(code if code >= 0 else 128 - code)
