#!/bin/sh
# The one check command, for local runs and for CI alike.
set -eu
pnpm install --frozen-lockfile
pnpm audit --audit-level high
pnpm run check
