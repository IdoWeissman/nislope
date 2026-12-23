#!/usr/bin/env bash
# Stops only the API and website that up.sh started (by PID, never by name) and frees 4000/5173.
# Keeps the evidence in qa-output/verify/<run-name>/ and the logs in qa-output/verify/run/.
cd "$(git rev-parse --show-toplevel)"
RUN=qa-output/verify/run
for name in web api; do
  f="$RUN/$name.pid"
  [ -f "$f" ] || continue
  pid=$(cat "$f")
  # up.sh started each server as a process group leader (setsid): stop the whole group.
  kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null
  rm -f "$f"
done
for _ in 1 2 3 4 5; do
  (exec 3<>/dev/tcp/127.0.0.1/4000) 2>/dev/null || (exec 3<>/dev/tcp/127.0.0.1/5173) 2>/dev/null || break
  sleep 1
done
for port in 4000 5173; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then echo "port $port still in use" >&2; else echo "port $port free"; fi
done
