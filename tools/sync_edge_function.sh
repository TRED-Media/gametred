#!/bin/sh
# Copy the pure rule modules next to the edge function so the server runs exactly what the game runs.
set -e
cd "$(dirname "$0")/.."
cp src/economy.js src/catalog.js src/progress.js supabase/functions/tred-api/
echo "synced; deploy supabase/functions/tred-api/ (index.ts economy.js catalog.js progress.js)"
