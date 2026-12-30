/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */
"use strict";

/**
 * The size-limit checks (npm run size). They are in this file, and not in the "size-limit" field of package.json, as
 * the checks of the ES2015 build set the conditions of esbuild, which bundles each check, with modifyEsbuildConfig.
 *
 * The ES2015 build (lib/dist/es6/mod) is the build that the es2015, es2020, es2022 and esnext conditions select (the
 * conditions of @nevware21/ts-utils), as the code of this package is the same for ES2015 and later versions. Each of
 * these conditions selects a different build of ts-utils, which leaves out the polyfills of the functions of its
 * version, so the ES2015 build is checked with each of them, with the ts-utils build that a bundle gets with it. The
 * ES5 build is checked without a condition, with the ES5 build of ts-utils. Setting the conditions replaces esbuild's
 * default "module" condition, so it is kept, as a bundler that bundles an ES module would select it.
 *
 * The create-promise checks give the size of a bundle that creates one promise with createPromise. With the es2015
 * condition it doesn't include this package's own promise implementation, which the ES5 build falls back to on a runtime
 * without a Promise class, and which is most of the size of the ES5 check. The await, all and scheduler checks give the
 * size of a bundle that only uses doAwait, createAllPromise or createTaskScheduler with this condition, which don't
 * include it either.
 *
 * No check has a time limit, so "running: false" stops @size-limit/time from running each bundle in headless Chrome,
 * which takes most of the time of the checks.
 */

/**
 * Returns the files of a build that a check doesn't bundle (the polyfills entry, which isn't part of the package's
 * main entry)
 * @param build - The build's folder in lib/dist (es5 or es6)
 */
function _ignorePolyfills(build) {
    return [
        "lib/dist/" + build + "/mod/polyfills.js",
        "lib/dist/" + build + "/mod/polyfills.*.js"
    ];
}

/**
 * Returns the modifyEsbuildConfig function of a check that bundles with a condition
 * @param condition - The condition (es2015, es2020, es2022 or esnext)
 */
function _withCondition(condition) {
    return (config) => Object.assign({}, config, { conditions: [ condition, "module" ] });
}

/**
 * Returns the full and gzipped checks of the ES2015 build with a condition
 * @param name - The prefix of the checks' names (es6 for the es2015 condition, as for ts-utils)
 * @param condition - The condition
 * @param fullLimit - The limit of the minified bundle
 * @param zipLimit - The limit of the minified and gzipped bundle
 */
function _es2015Checks(name, condition, fullLimit, zipLimit) {
    return [
        {
            name: name + "-full",
            path: "lib/dist/es6/mod/ts-async.js",
            limit: fullLimit,
            brotli: false,
            ignore: _ignorePolyfills("es6"),
            modifyEsbuildConfig: _withCondition(condition),
            running: false
        },
        {
            name: name + "-zip",
            path: "lib/dist/es6/mod/ts-async.js",
            limit: zipLimit,
            gzip: true,
            ignore: _ignorePolyfills("es6"),
            modifyEsbuildConfig: _withCondition(condition),
            running: false
        }
    ];
}

/**
 * Returns the full and gzipped checks of a bundle that uses one function
 * @param name - The name of the full check, and the prefix of the name of the gzipped one
 * @param func - The function that the bundle imports
 * @param build - The build's folder in lib/dist (es5 or es6)
 * @param condition - The condition, if any
 * @param fullLimit - The limit of the minified bundle
 * @param zipLimit - The limit of the minified and gzipped bundle
 */
function _functionChecks(name, func, build, condition, fullLimit, zipLimit) {
    const check = {
        path: "lib/dist/" + build + "/mod/ts-async.js",
        import: "{ " + func + " }",
        ignore: _ignorePolyfills(build),
        running: false
    };

    if (condition) {
        check.modifyEsbuildConfig = _withCondition(condition);
    }

    return [
        Object.assign({ name: name, limit: fullLimit, brotli: false }, check),
        Object.assign({ name: name + "-zip", limit: zipLimit, gzip: true }, check)
    ];
}

module.exports = [
    {
        name: "es5-full",
        path: "lib/dist/es5/mod/ts-async.js",
        limit: "23.5 kb",
        brotli: false,
        ignore: _ignorePolyfills("es5"),
        running: false
    },
    {
        name: "es5-zip",
        path: "lib/dist/es5/mod/ts-async.js",
        limit: "10 Kb",
        gzip: true,
        ignore: _ignorePolyfills("es5"),
        running: false
    },
    ..._es2015Checks("es6", "es2015", "21.5 kb", "9.75 Kb"),
    ..._es2015Checks("es2020", "es2020", "21.5 kb", "9.75 Kb"),
    ..._es2015Checks("es2022", "es2022", "21.5 kb", "9.75 Kb"),
    ..._es2015Checks("esnext", "esnext", "21.5 kb", "9.75 Kb"),
    ..._functionChecks("es5-create-promise", "createPromise", "es5", null, "12.75 kb", "6 Kb"),
    ..._functionChecks("es6-create-promise", "createPromise", "es6", "es2015", "2.5 kb", "1.25 Kb"),
    ..._functionChecks("es6-await", "doAwait", "es6", "es2015", "4.25 kb", "2.25 Kb"),
    ..._functionChecks("es6-all", "createAllPromise", "es6", "es2015", "6 kb", "3 Kb"),
    ..._functionChecks("es6-scheduler", "createTaskScheduler", "es6", "es2015", "8.75 kb", "4.25 Kb"),
    {
        name: "es5-promise",
        path: "lib/dist/es5/mod/ts-async.js",
        limit: "12.25 kb",
        import: "{ createAsyncPromise }",
        brotli: false,
        ignore: _ignorePolyfills("es5"),
        running: false
    },
    {
        name: "es5-any",
        path: "lib/dist/es5/mod/ts-async.js",
        limit: "16 kb",
        import: "{ createAnyPromise }",
        brotli: false,
        ignore: _ignorePolyfills("es5"),
        running: false
    },
    {
        name: "es5-race",
        path: "lib/dist/es5/mod/ts-async.js",
        limit: "14.75 kb",
        import: "{ createRacePromise }",
        brotli: false,
        ignore: _ignorePolyfills("es5"),
        running: false
    },
    {
        name: "es5-polypromise",
        path: "lib/dist/es5/mod/ts-async.js",
        limit: "16.75 kb",
        import: "{ PolyPromise }",
        brotli: false,
        running: false
    },
    {
        name: "es5-polyfill",
        path: "lib/build/es5/mod/polyfills.js",
        limit: "17 kb",
        brotli: false,
        running: false
    }
];
