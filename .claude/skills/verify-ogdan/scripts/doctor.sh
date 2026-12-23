#!/usr/bin/env bash
# Read-only: is the running instance ours and worth driving? Exit 0 only if all checks pass.
cd "$(git rev-parse --show-toplevel)"
RUN=qa-output/verify/run
ok=0
check() { if eval "$2" >/dev/null 2>&1; then echo "ok    $1"; else echo "FAIL  $1"; ok=1; fi; }
for name in api web; do
  check "$name process started by this skill is alive" "[ -f $RUN/$name.pid ] && kill -0 \$(cat $RUN/$name.pid)"
done
check "API /health answers" "curl -sf http://localhost:4000/health"
check "website serves /sign-in" "curl -sf http://localhost:5173/sign-in"
check "GraphQL answers through the website proxy" \
  "curl -sf -X POST -H 'content-type: application/json' --data '{\"query\":\"{ __typename }\"}' http://localhost:5173/graphql"
check "demo account can sign in" \
  "curl -sf -X POST -H 'content-type: application/json' --data '{\"query\":\"mutation { signIn(input: { email: \\\"demo@nislope.app\\\", password: \\\"nislope-demo\\\" }) { user { id } } }\"}' http://localhost:5173/graphql | grep -q '\"id\"'"
echo "checkout: $(git rev-parse --short HEAD) on $(git branch --show-current)"
exit $ok
