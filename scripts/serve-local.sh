#!/bin/bash
# Builds the site and starts it on http://localhost:3000 against the local test database.
[ -f /tmp/rb.pid ] && kill "$(cat /tmp/rb.pid)" 2>/dev/null
npx next build > /tmp/build.log 2>&1 || { tail -30 /tmp/build.log; exit 1; }
nohup node node_modules/next/dist/bin/next start > /tmp/next.log 2>&1 & echo $! > /tmp/rb.pid
for _ in $(seq 40); do curl -s -o /dev/null localhost:3000/about && exit 0; sleep .25; done; exit 1
