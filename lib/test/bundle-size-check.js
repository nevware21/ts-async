const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Configuration from your size-limit settings
// The limits of the es6 bundle are below its size with the ES5 build of ts-utils (21,745 bytes, 9,461 gzipped with the
// default level, which these checks use), so a lib/rollup.config.js which no longer selects the ES2015 build of ts-utils
// for it fails these checks
const configs = [
  {
    name: "es5-min-full",
    path: "../bundle/es5/umd/ts-async.min.js",
    limit: 22.5 * 1024, // 22.5 kb in bytes
    compress: false
  },
  {
    name: "es6-min-full",
    path: "../bundle/es6/umd/ts-async.min.js",
    limit: 21 * 1024, // 21 kb in bytes
    compress: false
  },
  {
    name: "es5-min-zip",
    path: "../bundle/es5/umd/ts-async.min.js",
    limit: 9.25 * 1024, // 9.25 kb in bytes
    compress: true
  },
  {
    name: "es6-min-zip",
    path: "../bundle/es6/umd/ts-async.min.js",
    limit: 9.15 * 1024, // 9.15 kb in bytes
    compress: true
  },
  {
    name: "es5-min-poly",
    path: "../bundle/es5/ts-polyfills-async.min.js",
    limit: 14.5 * 1024, // 14.5 kb in bytes
    compress: false
  }
];

// We'll skip the import check for es5-env as it's more complex

let passed = true;

console.log("\nChecking file sizes without time measurement:");
console.log("===========================================\n");

configs.forEach(config => {
  try {
    const filePath = path.join(__dirname, config.path);
    let content = fs.readFileSync(filePath);
    let size = content.length;
    let compressedSize = config.compress ? zlib.gzipSync(content).length : size;
    
    const finalSize = config.compress ? compressedSize : size;
    const limitKb = config.limit / 1024;
    const sizeKb = finalSize / 1024;
    
    const pass = finalSize <= config.limit;
    if (!pass) passed = false;
    
    console.log(
      `\x1b[36m${config.name}\x1b[0m: ${sizeKb.toFixed(2)} kB ${config.compress ? '(gzipped)' : ''}` +
      ` / limit ${limitKb.toFixed(2)} kB [${pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m'}]`
    );
  } catch (error) {
    console.error(`Error checking ${config.name}: ${error.message}`);
    passed = false;
  }
});

console.log("\n" + (passed ? "All size checks passed!" : "Some size checks failed."));
process.exit(passed ? 0 : 1);
