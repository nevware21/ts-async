/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */
"use strict";

/**
 * Checks the exports map and the browser and sideEffects fields in lib/package.json, the files which the build adds for
 * them, and how Node, Rollup and esbuild resolve the package through them. The layout is the one of @nevware21/ts-utils,
 * so with the same conditions both packages use the same kind of module.
 * 1. The exports map must be the one below (expectedExports), as a resolver uses the first condition that it matches,
 *    in the order they are listed: "types" first, then the ES2015 build for each of the conditions of ts-utils
 *    (esnext, es2022, es2020 and es2015, latest first as in ts-utils, which has a build for each), as the code of this
 *    package is the same for ES2015 and later versions, then the ES5 build. So a condition selects a build of both
 *    packages: without the later conditions, a bundle with only one of them would get the ES5 build of this package.
 *    In each build "module" and "import" give the ES module (mod), and "react-native", "node" and "default" the UMD
 *    module (main), so a tool which sets "module" uses the ES module for both an import and a require(), and one which
 *    sets "react-native" or "node" the UMD module for both (e.g. Node, which never sets "module", so an import and a
 *    require() give the same functions and settings, e.g. setCreatePromiseImpl). "browser", for a tool which sets it
 *    and none of these, gives an import mod/browser.js and a require() main/browser.js, which both only load
 *    main/browser-impl.js, the UMD module (e.g. for Jest with jsdom), so there is one copy, and the "browser" field
 *    replaces main/browser-impl.js with the ES module, so a bundler which reads the field (e.g. esbuild, Wrangler and
 *    Metro for the web) uses the ES module for both. It also replaces mod/browser.js, as Vite 6 and 7 otherwise use the
 *    UMD module for an import. "./*" keeps every other file importable by its path (with its extension). Each target
 *    must exist, the main, esnext:main, module, esnext, esnext:module, jsdelivr, types, typesVersions, browser and
 *    sideEffects fields must be as in expectedFields, and the @nevware21/ts-utils dependency must need at least
 *    v0.21.5. The jsdelivr field is the file which the jsDelivr CDN gives a script tag without a path: without it, it
 *    gives the one of the "browser" condition, which isn't a script that a browser can run.
 * 2. The files which the build adds for these: main/browser.js, main/browser-impl.js and mod/browser.js of each build
 *    must have the expected content, and mod/package.json must set "type": "module" (so a tool which uses Node's rules
 *    to tell whether a .js file is an ES module, e.g. Jest's ES module mode, loads it as one), "sideEffects" with only
 *    browser.js (without it esbuild leaves out its "export *", see 4) and the package's version and dependencies (which
 *    webpack reads for a Module Federation shared module). The main and mod files of the ES2015 build must differ from
 *    those of the ES5 build.
 * 3. Node: the package (its package.json and dist) is copied into node_modules in lib/build/exports-check (a package of
 *    its own, so the name doesn't resolve to lib itself, which can import itself by its name through its exports map),
 *    and is required and imported there by its name, without a condition and with each of them (the --conditions
 *    option): both must resolve to dist/es5/main/ts-async.js (or dist/es6/main/ts-async.js with a condition), as "node"
 *    matches before "import", and give the same functions (each export is compared). A file of the package and its
 *    package.json must still resolve by their path, the build's ES module must load as an ES module by its path (with
 *    Node's detection of ES module syntax turned off where it has it, so only its folder's package.json makes it one) with
 *    the same export names, and its mod/browser.js must give the same functions as a require().
 * 4. Rollup (with @rollup/plugin-node-resolve) bundles an import of the package from that folder, and esbuild an import
 *    and a require, without a condition and with each of them. With "module" (which Rollup adds, as does esbuild when it
 *    has no conditions of its own, and which the README says to add to esbuild's conditions), and with esbuild's browser
 *    platform and only the condition (through the "browser" condition and field), the bundle must include only
 *    dist/es5/mod/ts-async.js (or dist/es6/mod/ts-async.js) of the package, and the ES module of ts-utils for the
 *    condition (expectedUtilsBuilds). With esbuild's node platform and a condition (so without "module"), and with its
 *    browser platform and "react-native", it must include only the UMD module of both, and with its neutral platform,
 *    which sets none of these conditions, both the ES module (for the import) and the UMD module (for the require()) of
 *    both, as ts-utils documents, and only the ES module of both when "module" is added. With each of these options an
 *    app that uses an import of the package, and has a require() of it which is never called, must also run once esbuild
 *    has bundled it (see issue #627), and with the browser platform an unused import must add nothing to a bundle.
 * 5. The polyfill bundles are copied there too. Rollup and esbuild must keep an import of each, which only has a side
 *    effect (it adds the Promise class), so the resulting bundle must add the class when it runs without one.
 *    "sideEffects": false would let a bundler drop the import, so the field lists these files. It also lists mod/browser.js
 *    of each build, as Rolldown and Vite read it from there (esbuild reads mod/package.json, see 2) and otherwise leave out
 *    its "export *", with the same result as in 4 (they aren't run here, as they aren't dependencies). By not listing the ES
 *    modules it says that they have no side effect, so Rollup, when it is told that they may have one, must find none in
 *    the code of either build.
 * 6. The ES module of each build must not use anything of ts-utils while it loads, which is checked by running it with a
 *    stub in place of ts-utils. A bundle can run it before ts-utils, e.g. one of esbuild with splitting: true that also has
 *    a require() of ts-utils, which then failed with "objFreeze is not a function" (see issue #627). The check for side
 *    effects in 5 doesn't find such a use, as a call with a PURE annotation isn't a side effect.
 * Run after the build, as it checks the generated dist and bundle files. The folder is removed at the end.
 */

const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const libDir = path.resolve(__dirname, "..");
const pkgName = "@nevware21/ts-async";
const checkDir = path.join(libDir, "build", "exports-check");
const installDir = path.join(checkDir, "node_modules", "@nevware21", "ts-async");
const builds = [ "es5", "es6" ];

const expectedExports = {
    ".": Object.assign({
        "types": "./dist/types/ts-async.d.ts",
        "esnext": _buildConditions("es6"),
        "es2022": _buildConditions("es6"),
        "es2020": _buildConditions("es6"),
        "es2015": _buildConditions("es6")
    }, _buildConditions("es5")),
    "./*": "./*"
};

// The conditions that select the ES2015 build, with the build of ts-utils that each selects (null: without a condition)
const expectedUtilsBuilds = {
    "null": "es5",
    "es2015": "es6",
    "es2020": "es2020",
    "es2022": "es2022",
    "esnext": "esnext"
};
const conditions = [ null, "es2015", "es2020", "es2022", "esnext" ];

// The only files of the package that are meant to be imported for their side effect: they add the Promise class to a
// runtime without one
const polyfillBundles = [ "bundle/es5/ts-polyfills-async.js", "bundle/es5/ts-polyfills-async.min.js" ];

const expectedFields = {
    "sideEffects": polyfillBundles.concat(builds.map((build) => "dist/" + build + "/mod/browser.js")).map((file) => "./" + file),
    "main": "dist/es5/main/ts-async.js",
    "esnext:main": "dist/es6/main/ts-async.js",
    "module": "dist/es5/mod/ts-async.js",
    "esnext": "dist/es6/mod/ts-async.js",
    "esnext:module": "dist/es6/mod/ts-async.js",
    "jsdelivr": "dist/es5/main/ts-async.js",
    "types": "dist/types/ts-async.d.ts",
    "typesVersions": {
        "<4.1": {
            "dist/types/*": [ "dist/types-ts4.0/*" ]
        },
        "<4.5": {
            "dist/types/*": [ "dist/types-ts4.4/*" ]
        }
    },
    "browser": {
        "./dist/es5/main/browser-impl.js": "./dist/es5/mod/ts-async.js",
        "./dist/es6/main/browser-impl.js": "./dist/es6/mod/ts-async.js",
        "./dist/es5/mod/browser.js": "./dist/es5/mod/ts-async.js",
        "./dist/es6/mod/browser.js": "./dist/es6/mod/ts-async.js"
    }
};

// The files which the build adds to each build for the "browser" condition and field (see lib/rollup.config.js)
const expectedBuildFiles = {
    "main/browser.js": "module.exports = require(\"./browser-impl.js\");\n",
    "main/browser-impl.js": "module.exports = require(\"./ts-async.js\");\n",
    "mod/browser.js": "export * from \"../main/browser-impl.js\";\n"
};

// Imports the package without using it
const unusedEntry = "entry-unused.mjs";

// Uses an import of the package, and has a require() of it which is never called
const unusedRequireEntry = "entry-unused-require.js";

const errors = [];

/**
 * Returns the conditions of a build, in the order that the exports map lists them
 * @param build - The build's folder in dist (es5 or es6)
 */
function _buildConditions(build) {
    return {
        "module": "./dist/" + build + "/mod/ts-async.js",
        "react-native": "./dist/" + build + "/main/ts-async.js",
        "node": "./dist/" + build + "/main/ts-async.js",
        "browser": {
            "import": "./dist/" + build + "/mod/browser.js",
            "default": "./dist/" + build + "/main/browser.js"
        },
        "import": "./dist/" + build + "/mod/ts-async.js",
        "default": "./dist/" + build + "/main/ts-async.js"
    };
}

function _check(passed, message) {
    if (passed) {
        console.log("  ok   " + message);
    } else {
        console.log("  FAIL " + message);
        errors.push(message);
    }
}

/**
 * Returns the path of a file relative to a folder, with forward slashes
 */
function _relative(dir, file) {
    return path.relative(dir, file).split(path.sep).join("/");
}

/**
 * Returns the files of a package's builds that a bundle includes, as "<build>/<main|mod>/<name>.js", sorted
 * @param files - The absolute paths of the files the bundle includes
 * @param name - The name of the package's file (ts-async or ts-utils)
 */
function _buildFiles(files, name) {
    return files
        .map((file) => file.split(path.sep).join("/"))
        .filter((file) => file.endsWith("/" + name + ".js"))
        .map((file) => file.split("/").slice(-3).join("/"))
        .sort();
}

function _checkMap() {
    console.log("exports map and fields");
    const pkg = JSON.parse(fs.readFileSync(path.join(libDir, "package.json"), "utf8"));
    const found = JSON.stringify(pkg.exports, null, 4);
    const expected = JSON.stringify(expectedExports, null, 4);
    _check(found === expected, "the exports map is" + (found === expected ? " as expected" : "\n" + found + "\n       expected\n" + expected));

    Object.keys(expectedFields).forEach((field) => {
        const value = JSON.stringify(pkg[field]);
        const expectedValue = JSON.stringify(expectedFields[field]);
        _check(value === expectedValue, "\"" + field + "\" is " + value + (value === expectedValue ? "" : ", expected " + expectedValue));
    });

    // The layout is the one of ts-utils from v0.21.5, so with an older ts-utils the two packages would use different
    // kinds of module with the same conditions. The range must start with its lowest version (e.g. ">= 0.21.5 < 2.x",
    // "^0.21.5" or "0.21.5"), without a prerelease or another range ("||"), which could allow an older version
    const utilsRange = (pkg.dependencies || {})["@nevware21/ts-utils"];
    const utilsMin = /^\s*(?:>=|\^|~|=)?\s*v?(\d+)\.(\d+)\.(\d+)(?=\s|$)/.exec(utilsRange || "");
    const minVersion = [ 0, 21, 5 ];
    const atLeast = !!utilsMin && utilsRange.indexOf("||") === -1 && ((utilsMin[1] - minVersion[0]) || (utilsMin[2] - minVersion[1]) || (utilsMin[3] - minVersion[2])) >= 0;
    _check(atLeast, "the @nevware21/ts-utils dependency " + JSON.stringify(utilsRange) + (atLeast ? " needs at least v" + minVersion.join(".") :
        " must start with its lowest version in full, at least v" + minVersion.join(".") + " (e.g. \">= 0.21.5 < 2.x\"), without a prerelease or \"||\""));

    // Each target of a condition, also of the conditions in a condition (e.g. es2015.module), and each file which the
    // browser field and typesVersions name, exists once listed
    const targets = {};
    (function _addTargets(conditions, prefix) {
        Object.keys(conditions).forEach((condition) => {
            const target = conditions[condition];
            if (typeof target === "string") {
                targets[target] = targets[target] || (prefix + condition);
            } else {
                _addTargets(target, prefix + condition + ".");
            }
        });
    })(expectedExports["."], "");

    Object.keys(expectedFields.browser).forEach((file) => {
        targets[file] = targets[file] || "the browser field";
        targets[expectedFields.browser[file]] = targets[expectedFields.browser[file]] || "the browser field";
    });

    targets["./" + expectedFields.jsdelivr] = targets["./" + expectedFields.jsdelivr] || "the jsdelivr field";

    expectedFields.sideEffects.forEach((file) => {
        targets[file] = targets[file] || "the sideEffects field";
    });

    Object.keys(expectedFields.typesVersions).forEach((range) => {
        const target = expectedFields.typesVersions[range]["dist/types/*"][0].replace(/\*/g, "ts-async.d.ts");
        targets[target] = targets[target] || "typesVersions " + range;
    });

    Object.keys(targets).forEach((target) => {
        _check(fs.existsSync(path.join(libDir, target)), targets[target] + " target " + target + " exists");
    });

    return pkg;
}

function _checkBuildFiles(pkg) {
    console.log("files of the builds");
    builds.forEach((build) => {
        Object.keys(expectedBuildFiles).forEach((file) => {
            const name = "dist/" + build + "/" + file;
            const filePath = path.join(libDir, name);
            const found = fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : null;
            const expected = expectedBuildFiles[file];
            _check(found === expected, name + " is " + JSON.stringify(found) + (found === expected ? "" : ", expected " + JSON.stringify(expected)));
        });

        const name = "dist/" + build + "/mod/package.json";
        let found = null;
        try {
            found = JSON.parse(fs.readFileSync(path.join(libDir, name), "utf8"));
        } catch (e) {
            // Reported below
        }

        const expected = JSON.stringify({ type: "module", sideEffects: [ "./browser.js" ], version: pkg.version, dependencies: pkg.dependencies });
        _check(JSON.stringify(found) === expected, name + " is " + JSON.stringify(found) + (JSON.stringify(found) === expected ? "" : ", expected " + expected));
    });

    // The ES2015 build must not be a copy of the ES5 build, which the checks above and below couldn't tell apart
    [ "main", "mod" ].forEach((kind) => {
        const file = kind + "/ts-async.js";
        const es5Path = path.join(libDir, "dist", "es5", file);
        const es6Path = path.join(libDir, "dist", "es6", file);
        const differs = fs.existsSync(es5Path) && fs.existsSync(es6Path) && fs.readFileSync(es5Path, "utf8") !== fs.readFileSync(es6Path, "utf8");
        _check(differs, "dist/es6/" + file + " differs from dist/es5/" + file);
    });
}

/**
 * Removes the folder of the installed copy. On Windows another process (e.g. a virus scanner) can hold a file which was
 * just written, so it is tried again for a short time
 */
function _removeCheckDir() {
    fs.rmSync(checkDir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

function _polyfillEntry(idx) {
    return "entry-polyfill-" + idx + ".mjs";
}

function _installCopy() {
    _removeCheckDir();
    fs.mkdirSync(installDir, { recursive: true });
    fs.copyFileSync(path.join(libDir, "package.json"), path.join(installDir, "package.json"));
    fs.cpSync(path.join(libDir, "dist"), path.join(installDir, "dist"), { recursive: true });
    fs.mkdirSync(path.join(installDir, "bundle", "es5"), { recursive: true });
    polyfillBundles.forEach((file, idx) => {
        // _checkMap reports a missing file, so the other checks can still run
        if (fs.existsSync(path.join(libDir, file))) {
            fs.copyFileSync(path.join(libDir, file), path.join(installDir, file));
        }

        fs.writeFileSync(path.join(checkDir, _polyfillEntry(idx)), "import \"" + pkgName + "/" + file + "\";\n");
    });

    fs.writeFileSync(path.join(checkDir, unusedEntry), "import \"" + pkgName + "\";\n");

    // The require() only has to be in the bundle (e.g. because a CommonJS dependency has one). It sets failed to the
    // functions which throw an error, with the error
    fs.writeFileSync(path.join(checkDir, unusedRequireEntry), [
        "import { createAsyncPromise, createPromise, createSyncPromise, doAwait } from \"" + pkgName + "\";",
        "if (globalThis.neverSet) {",
        "    require(\"" + pkgName + "\");",
        "}",
        "const resolveIt = (resolve) => resolve(1);",
        "const calls = {",
        "    createPromise: () => createPromise(resolveIt),",
        "    createAsyncPromise: () => createAsyncPromise(resolveIt),",
        "    createSyncPromise: () => createSyncPromise(resolveIt),",
        "    doAwait: () => doAwait({ then: resolveIt }, (value) => value)",
        "};",
        "globalThis.failed = [];",
        "Object.keys(calls).forEach((name) => {",
        "    try {",
        "        calls[name]();",
        "    } catch (e) {",
        "        globalThis.failed.push(name + \" (\" + e.message + \")\");",
        "    }",
        "});",
        ""
    ].join("\n"));

    // The folder is a package of its own, otherwise the name would resolve to lib itself, as a package that has an
    // exports map can import itself by its name
    fs.writeFileSync(path.join(checkDir, "package.json"), JSON.stringify({ name: "exports-check", private: true }, null, 4) + "\n");

    fs.writeFileSync(path.join(checkDir, "entry-import.mjs"), [
        "import { createPromise } from \"" + pkgName + "\";",
        "export const p = createPromise((resolve) => resolve(1));",
        ""
    ].join("\n"));

    // An import and a require of the package, which must give one copy of it
    fs.writeFileSync(path.join(checkDir, "entry-both.js"), [
        "import { createPromise } from \"" + pkgName + "\";",
        "const required = require(\"" + pkgName + "\");",
        "export const p = [ createPromise((resolve) => resolve(1)), required.createResolvedPromise(2) ];",
        ""
    ].join("\n"));

    // ts-utils is found in lib/node_modules, as the package is installed in a folder under lib
    let tsUtils = null;
    try {
        tsUtils = require.resolve("@nevware21/ts-utils", { paths: [ installDir ] });
    } catch (e) {
        // Reported below
    }

    _check(!!tsUtils, "@nevware21/ts-utils resolves from the copy of the package");
}

function _checkNode() {
    // Prints where the package resolves to for a require and an import (import.meta.resolve isn't in Node before
    // 18.19 or 20.6), the exports which they don't both give (or give with another value), where a file and the
    // package.json resolve to, whether the build's ES module loads by its path as an ES module, and the exports which it
    // and its mod/browser.js don't give as the UMD module which a require gives. Node adds the "default" and (from v23)
    // "module.exports" names to an import of a CommonJS module, so these aren't compared
    const probe = (build) => [
        "import { createRequire } from \"module\";",
        "import { fileURLToPath } from \"url\";",
        "import * as ns from \"" + pkgName + "\";",
        "const req = createRequire(import.meta.url);",
        "const cjs = req(\"" + pkgName + "\");",
        "const esm = await import(\"" + pkgName + "/dist/" + build + "/mod/ts-async.js\");",
        "const browser = await import(\"" + pkgName + "/dist/" + build + "/mod/browser.js\");",
        "const names = (mod) => Object.keys(mod).filter((name) => name !== \"default\" && name !== \"module.exports\");",
        "const differ = (mod, isSame) => Array.from(new Set(names(cjs).concat(names(mod)))).filter((name) => {",
        "    return !(name in mod) || !(name in cjs) || (mod[name] === cjs[name]) !== isSame;",
        "});",
        "const result = {",
        "    count: names(cjs).length,",
        "    require: req.resolve(\"" + pkgName + "\"),",
        "    isDefault: ns.default === cjs,",
        "    isEsm: typeof esm.createPromise === \"function\" && !(\"default\" in esm),",
        "    import_: differ(ns, true),",
        "    esm: differ(esm, false),",
        "    browser: differ(browser, true),",
        "    file: req.resolve(\"" + pkgName + "/dist/es5/mod/ts-async.js\"),",
        "    pkg: req.resolve(\"" + pkgName + "/package.json\")",
        "};",
        "if (import.meta.resolve) {",
        "    result.import = fileURLToPath(import.meta.resolve(\"" + pkgName + "\"));",
        "}",
        "console.log(JSON.stringify(result));"
    ].join("\n");

    // Node 22.7 and later (and 20.19) load a .js file with ES module syntax as an ES module without "type": "module"
    // (and don't warn about it under node_modules), so it is turned off where Node has it
    const noDetect = process.allowedNodeEnvironmentFlags.has("--experimental-detect-module") ? [ "--no-experimental-detect-module" ] : [];

    // The probes don't get the caller's NODE_OPTIONS (e.g. --conditions or --require), which would change what they
    // resolve, and are stopped if they hang. Windows ignores the case of the name, but the copy keeps it as it was set
    const env = Object.assign({}, process.env);
    Object.keys(env).forEach((name) => {
        if (name.toUpperCase() === "NODE_OPTIONS") {
            delete env[name];
        }
    });

    conditions.forEach((condition) => {
        const name = condition ? "Node with --conditions=" + condition : "Node";
        console.log(name + " " + process.version + (noDetect.length ? " " + noDetect.join(" ") : ""));
        const build = condition ? "es6" : "es5";
        const args = noDetect.concat(condition ? [ "--conditions=" + condition ] : []).concat([ "--input-type=module", "-e", probe(build) ]);
        const run = spawnSync(process.execPath, args, { cwd: checkDir, encoding: "utf8", env: env, timeout: 60000 });
        let result = null;
        try {
            if (run.error) {
                throw run.error;
            }

            // It can still fail after it has written its result (e.g. an error thrown from a timer)
            if (run.status !== 0) {
                throw new Error("it ended with " + (run.signal || "exit code " + run.status));
            }

            result = JSON.parse(run.stdout.trim());
        } catch (e) {
            const output = (run.stderr || run.stdout || "").trim();
            _check(false, "the probe runs: " + e.message + (output ? "\n" + output : ""));
            return;
        }

        const expected = "dist/" + build + "/main/ts-async.js";
        _check(_relative(installDir, result.require) === expected, "require resolves to " + _relative(installDir, result.require) + ", expected " + expected);
        if (result.import) {
            _check(_relative(installDir, result.import) === expected, "import resolves to " + _relative(installDir, result.import) + ", expected " + expected);
        } else {
            console.log("  --   import.meta.resolve isn't available, so only the functions are compared");
        }

        const except = (names) => names.length ? ", except " + names.join(", ") : "";
        _check(result.count > 0 && result.isDefault && !result.import_.length, "an import and a require give the same " + result.count + " functions" + except(result.import_));
        _check(result.isEsm && !result.esm.length, "dist/" + build + "/mod/ts-async.js loads by its path as an ES module, with its own copy of these functions" + except(result.esm));
        _check(!result.browser.length, "dist/" + build + "/mod/browser.js gives the functions of the UMD module" + except(result.browser));
        _check(_relative(installDir, result.file) === "dist/es5/mod/ts-async.js", "a file resolves by its path (" + _relative(installDir, result.file) + ")");
        _check(_relative(installDir, result.pkg) === "package.json", "package.json resolves by its path (" + _relative(installDir, result.pkg) + ")");
    });
}

/**
 * Checks the builds of the package and of ts-utils that a bundle includes
 * @param name - The name of the bundle in the messages
 * @param files - The absolute paths of the files the bundle includes
 * @param condition - The condition of the bundle, or null
 * @param kinds - The kinds of module of each package that the bundle must include: "mod" (the ES module) and/or "main"
 * (the UMD module)
 */
function _checkBundle(name, files, condition, kinds) {
    const tsAsync = _buildFiles(files, "ts-async");
    const tsUtils = _buildFiles(files, "ts-utils");
    const expected = kinds.map((kind) => (condition ? "es6" : "es5") + "/" + kind + "/ts-async.js").sort();
    _check(JSON.stringify(tsAsync) === JSON.stringify(expected), name + " includes " + JSON.stringify(tsAsync) + ", expected " + JSON.stringify(expected));
    _check(files.filter((file) => file.endsWith("ts-async.js")).every((file) => !_relative(installDir, file).startsWith("..")), name + " includes the package from node_modules");
    const expectedUtils = kinds.map((kind) => expectedUtilsBuilds[String(condition)] + "/" + kind + "/ts-utils.js").sort();
    _check(JSON.stringify(tsUtils) === JSON.stringify(expectedUtils), name + " includes " + JSON.stringify(tsUtils) + " of ts-utils, expected " + JSON.stringify(expectedUtils));
}

/**
 * Checks that a bundler keeps an import of each polyfill bundle, and that the resulting bundle adds the Promise class
 * @param bundler - The name of the bundler in the messages
 * @param bundleFn - Bundles an entry file, and returns the code (as a script) and the absolute paths of the files that
 * the code includes something from
 */
async function _checkPolyfills(bundler, bundleFn) {
    for (let idx = 0; idx < polyfillBundles.length; idx++) {
        const file = polyfillBundles[idx];
        const name = "the " + bundler + " bundle of an import of " + file;
        if (!fs.existsSync(path.join(installDir, file))) {
            // _checkMap has reported it, and esbuild ends the process when a build with a metafile can't load a file
            continue;
        }

        try {
            const result = await bundleFn(path.join(checkDir, _polyfillEntry(idx)));
            _check(result.files.some((found) => _relative(installDir, found) === file), name + " includes it");

            // A new context has its own Promise class, so remove it as on an ES5 runtime
            const context = vm.createContext({ setTimeout: setTimeout, clearTimeout: clearTimeout });
            vm.runInContext("delete this.Promise;", context);
            const before = vm.runInContext("typeof Promise", context);
            vm.runInContext(result.code, context, { filename: file });
            const after = vm.runInContext("typeof Promise", context);
            _check(before === "undefined" && after === "function", name + " adds the Promise class (typeof Promise was " + before + ", is " + after + ")");

            const works = after === "function" && vm.runInContext("var p = new Promise(function (resolve) { resolve(1); }); p instanceof Promise && typeof p.then === \"function\"", context);
            _check(works, name + " adds a class that creates a promise");
        } catch (e) {
            _check(false, name + " can be created and run: " + e.message);
        }
    }
}

/**
 * Checks that Rollup finds no side effect in the code of the ES module of each build. Rollup doesn't look for one when
 * the package.json says that the module has none, so it is told that the files of the package may have one
 * @param rollup - The rollup function
 * @param nodeResolve - The function that creates the @rollup/plugin-node-resolve plugin
 */
async function _checkNoSideEffects(rollup, nodeResolve) {
    for (const condition of [ null, "es2015" ]) {
        const bundle = await rollup({
            input: path.join(checkDir, unusedEntry),
            plugins: [
                {
                    name: "may-have-side-effects",
                    async resolveId(source, importer, options) {
                        const resolved = importer ? await this.resolve(source, importer, Object.assign({}, options, { skipSelf: true })) : null;
                        if (resolved && !_relative(installDir, resolved.id).startsWith("..")) {
                            resolved.moduleSideEffects = true;
                        }

                        return resolved;
                    }
                },
                nodeResolve({ exportConditions: condition ? [ condition ] : [] })
            ],
            onwarn: () => {}
        });

        const files = _buildFiles(bundle.watchFiles, "ts-async");
        const chunk = (await bundle.generate({ format: "es" })).output[0];
        await bundle.close();

        const expected = (condition ? "es6" : "es5") + "/mod/ts-async.js";
        const code = chunk.code.trim();
        _check(files.length === 1 && files[0] === expected, "an unused import of the package" + (condition ? " with " + condition : "") + " loads " + JSON.stringify(files) + ", expected " + JSON.stringify([ expected ]));
        _check(!code, expected + " has no side effect" + (code ? ", but Rollup kept:\n" + code.slice(0, 500) : ""));
    }
}

/**
 * Checks that the ES module of each build uses nothing of ts-utils while it loads, by running its code with a stub in place
 * of ts-utils. Rollup only changes the imports into a require(), as without tree-shaking it keeps all of the code, also an
 * unused call with a PURE annotation
 * @param rollup - The rollup function
 */
async function _checkLoadsWithoutUtils(rollup) {
    const utilsName = "@nevware21/ts-utils";
    for (const build of builds) {
        const file = "dist/" + build + "/mod/ts-async.js";
        const used = [];
        let stubbed = false;
        let failed = null;
        try {
            const bundle = await rollup({ input: path.join(installDir, file), external: [ utilsName ], treeshake: false, onwarn: () => {} });
            const chunk = (await bundle.generate({ format: "cjs" })).output[0];
            await bundle.close();

            // Rollup reads each import from the result of the require() where the code uses it
            const stub = new Proxy({}, {
                get: (target, name) => {
                    used.push(String(name));
                    return () => undefined;
                }
            });
            const context = vm.createContext({
                exports: {},
                require: (name) => {
                    if (name !== utilsName) {
                        throw new Error("unexpected import of " + name);
                    }

                    stubbed = true;
                    return stub;
                }
            });
            vm.runInContext(chunk.code, context, { filename: file });
        } catch (e) {
            failed = e.message;
        }

        // Without the stub the check would pass without testing anything
        _check(stubbed, file + " loads the stub of ts-utils");
        _check(!failed && !used.length, file + " uses nothing of ts-utils while it loads" + (used.length ? ", except " + used.join(", ") : "") + (failed ? ", but it failed: " + failed : ""));
    }
}

async function _checkRollup() {
    const { rollup } = require("rollup");
    const { nodeResolve } = require("@rollup/plugin-node-resolve");
    console.log("Rollup " + require("rollup").VERSION);
    for (const condition of conditions) {
        const bundle = await rollup({
            input: path.join(checkDir, "entry-import.mjs"),
            plugins: [ nodeResolve({ exportConditions: condition ? [ condition ] : [] }) ],
            onwarn: () => {}
        });

        const files = bundle.watchFiles.slice();
        await bundle.close();
        _checkBundle(condition ? "with exportConditions: [\"" + condition + "\"] the bundle" : "the bundle", files, condition, [ "mod" ]);
    }

    await _checkNoSideEffects(rollup, nodeResolve);
    await _checkLoadsWithoutUtils(rollup);
    await _checkPolyfills("Rollup", async (input) => {
        const bundle = await rollup({ input: input, plugins: [ nodeResolve() ], onwarn: () => {} });
        const chunk = (await bundle.generate({ format: "iife" })).output[0];
        await bundle.close();
        return {
            code: chunk.code,
            files: Object.keys(chunk.modules).filter((file) => chunk.modules[file].renderedLength > 0)
        };
    });
}

async function _checkEsbuild() {
    let esbuild = null;
    try {
        esbuild = require("esbuild");
    } catch (e) {
        _check(false, "esbuild is installed (a devDependency in the root package.json, run npm install there)");
        return;
    }

    console.log("esbuild " + esbuild.version);

    function _optionsName(platform, esbuildConditions) {
        return "platform: \"" + platform + "\"" + (esbuildConditions ? ", conditions: " + JSON.stringify(esbuildConditions) : "");
    }

    /**
     * Bundles an import and a require of the package, and checks the builds that the bundle includes, and that an import
     * works in a bundle with these options
     * @param platform - esbuild's platform option
     * @param esbuildConditions - esbuild's conditions option, or undefined
     * @param condition - The condition that selects the build, or null
     * @param kinds - The kinds of module of each package that the bundle must include (mod and/or main)
     * @param viaBrowser - Whether the import must get mod/browser.js and the require main/browser.js (through the
     * "browser" condition), so the case can't pass through another condition which gives the same build
     */
    async function _bundle(platform, esbuildConditions, condition, kinds, viaBrowser) {
        const result = await esbuild.build({
            entryPoints: [ path.join(checkDir, "entry-both.js") ],
            absWorkingDir: checkDir,
            bundle: true,
            write: false,
            metafile: true,
            format: "esm",
            platform: platform,
            logLevel: "silent",
            conditions: esbuildConditions
        });

        const files = Object.keys(result.metafile.inputs).map((file) => path.resolve(checkDir, file));
        const name = "with " + _optionsName(platform, esbuildConditions) + " the bundle of an import and a require";
        _checkBundle(name, files, condition, kinds);
        if (viaBrowser) {
            const build = condition ? "es6" : "es5";
            const browserFiles = [ "dist/" + build + "/mod/browser.js", "dist/" + build + "/main/browser.js" ];
            const found = files.map((file) => _relative(installDir, file));
            _check(browserFiles.every((file) => found.indexOf(file) !== -1), name + " includes " + JSON.stringify(browserFiles) + " (the \"browser\" condition)");
        }

        await _checkRuns(platform, esbuildConditions);
    }

    /**
     * Bundles an app which has a require() of the package that is never called, and checks that its import of the package
     * works when the bundle runs
     * @param platform - esbuild's platform option
     * @param esbuildConditions - esbuild's conditions option, or undefined
     */
    async function _checkRuns(platform, esbuildConditions) {
        const name = "with " + _optionsName(platform, esbuildConditions) + " the bundle of an import and an unused require()";
        const result = await esbuild.build({
            entryPoints: [ path.join(checkDir, unusedRequireEntry) ],
            absWorkingDir: checkDir,
            bundle: true,
            write: false,
            metafile: true,
            format: "iife",
            platform: platform,
            logLevel: "silent",
            conditions: esbuildConditions
        });

        // Without the require() in the bundle the check would pass without testing anything
        const input = result.metafile.inputs[unusedRequireEntry];
        _check(!!input && input.imports.some((found) => found.kind === "require-call"), name + " includes the require()");

        let failed = null;
        try {
            const context = vm.createContext({ setTimeout: setTimeout, clearTimeout: clearTimeout });
            vm.runInContext(result.outputFiles[0].text, context, { filename: unusedRequireEntry });
            failed = Array.from(context.failed);
        } catch (e) {
            failed = [ e.message ];
        }

        _check(!failed.length, name + " runs" + (failed.length ? ", except " + failed.join(", ") : ""));
    }

    /**
     * Checks that an unused import of the package adds nothing to a bundle for the browser
     * @param esbuildConditions - esbuild's conditions option, or undefined
     */
    async function _checkUnused(esbuildConditions) {
        const result = await esbuild.build({
            entryPoints: [ path.join(checkDir, unusedEntry) ],
            absWorkingDir: checkDir,
            outfile: path.join(checkDir, "out.js"),
            bundle: true,
            write: false,
            metafile: true,
            format: "esm",
            platform: "browser",
            logLevel: "silent",
            conditions: esbuildConditions
        });

        const inputs = result.metafile.outputs["out.js"].inputs;
        const kept = Object.keys(inputs).filter((file) => inputs[file].bytesInOutput > 0);
        _check(!kept.length, "with " + _optionsName("browser", esbuildConditions) + " an unused import adds nothing to the bundle" + (kept.length ? ", but it has " + JSON.stringify(kept) : ""));
    }

    for (const condition of conditions) {
        // Without conditions esbuild adds "module" (from v0.16, except for the neutral platform), so the README says to
        // add it with a condition
        await _bundle("browser", condition ? [ condition, "module" ] : undefined, condition, [ "mod" ]);

        // Without "module" the browser platform's "browser" condition gives the files which load main/browser-impl.js,
        // which the browser field replaces with the ES module
        await _bundle("browser", condition ? [ condition ] : [], condition, [ "mod" ], true);
        await _checkUnused(condition ? [ condition ] : []);
        await _checkUnused(condition ? [ condition, "module" ] : undefined);

        // The node platform adds "module" without conditions, otherwise "node" gives the UMD module for both
        await _bundle("node", condition ? [ condition ] : undefined, condition, [ condition ? "main" : "mod" ]);

        // "react-native" matches before "browser", so a tool which sets both (e.g. Metro for the web with React Native's
        // own config) gets the UMD module for both, which the browser field doesn't replace
        await _bundle("browser", condition ? [ "react-native", condition ] : [ "react-native" ], condition, [ "main" ]);
    }

    // The neutral platform sets none of these conditions, so an import gets the ES module and a require() the UMD
    // module (two copies, as ts-utils documents), unless "module" is added
    await _bundle("neutral", undefined, null, [ "mod", "main" ]);
    await _bundle("neutral", [ "module" ], null, [ "mod" ]);

    await _checkPolyfills("esbuild", async (input) => {
        const result = await esbuild.build({
            entryPoints: [ input ],
            absWorkingDir: checkDir,
            outfile: path.join(checkDir, "out.js"),
            bundle: true,
            write: false,
            metafile: true,
            format: "iife",
            logLevel: "silent"
        });

        const inputs = result.metafile.outputs["out.js"].inputs;
        return {
            code: result.outputFiles[0].text,
            files: Object.keys(inputs).filter((file) => inputs[file].bytesInOutput > 0).map((file) => path.resolve(checkDir, file))
        };
    });
}

async function main() {
    const pkg = _checkMap();
    _checkBuildFiles(pkg);
    try {
        _installCopy();
        _checkNode();
        await _checkRollup();
        await _checkEsbuild();
    } finally {
        try {
            _removeCheckDir();
        } catch (e) {
            // The next run removes the folder first, so this must not fail the checks or replace their error
            console.warn("  --   " + checkDir + " was not removed: " + e.message);
        }
    }

    if (errors.length) {
        console.error("\n" + errors.length + " exports check(s) failed");
        process.exitCode = 1;
    } else {
        console.log("\nThe exports checks passed");
    }
}

main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
});
