'use strict';
const path = require('node:path');
function portableDirectory(platform = process.platform, env = process.env) {
  const folder = env.PORTABLE_EXECUTABLE_DIR;
  return platform === 'win32' && typeof folder === 'string' && path.isAbsolute(folder) ? path.resolve(folder) : null;
}
module.exports = { portableDirectory };
