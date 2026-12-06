'use strict';

// Removes dist/ before a build, so deleted sources leave no stale output.
require('node:fs').rmSync(require('node:path').join(__dirname, '..', 'dist'), { recursive: true, force: true });
