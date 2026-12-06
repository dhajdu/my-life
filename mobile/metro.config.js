// The app imports pure modules (types and maths, no server code) straight from
// the website: ../src/lib/life/shared, plus the pure parsers focus-parse.ts and
// vision.ts (no imports of their own). Metro watches ../src/lib/life.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const life = path.resolve(projectRoot, "../src/lib/life");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [life];
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, "node_modules")];

module.exports = config;
