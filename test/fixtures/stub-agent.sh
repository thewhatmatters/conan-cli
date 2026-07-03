#!/bin/sh
# Stub claude for the e2e smoke test: records what the handoff actually
# spawned (cwd, argv, tty-ness of the inherited fds) into the file named by
# $CONAN_SMOKE_RESULT, and speaks on stdout so the outer pty capture proves
# stdout inheritance in the other direction.
# Ttyness must be probed BEFORE the redirect: inside the block fd 1 is the
# report file, not the stdout the handoff handed us.
if [ -t 0 ]; then stdin_tty=yes; else stdin_tty=no; fi
if [ -t 1 ]; then stdout_tty=yes; else stdout_tty=no; fi
{
  echo "cwd=$PWD"
  echo "argc=$#"
  i=0
  for a in "$@"; do
    i=$((i + 1))
    echo "arg$i=$a"
  done
  echo "stdin_tty=$stdin_tty"
  echo "stdout_tty=$stdout_tty"
} > "$CONAN_SMOKE_RESULT"
echo "STUB_AGENT_SPAWNED"
exit 0
