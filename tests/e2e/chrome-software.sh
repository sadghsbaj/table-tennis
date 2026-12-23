#!/bin/sh
# Optional launcher for local Mimir tests on Linux without GPU access.
exec "${CHROME_BIN:-google-chrome-stable}" --use-gl=angle --use-angle=swiftshader "$@"
