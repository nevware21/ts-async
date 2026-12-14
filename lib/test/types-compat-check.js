/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */
"use strict";

/**
 * Compiles the project in lib/test/types-compat with each TypeScript version listed below, to check that the
 * published types compile, with "skipLibCheck": false, on the TypeScript versions they support (3.6 and later). The
 * versions are those where the types or the compiler change: the oldest supported version, the versions either side
 * of 4.1 (recursive conditional types) and of 4.5 (the built-in Awaited type), the version the library is built with,
 * and the latest versions (6.0 and 7.0, which no longer accept "moduleResolution": "node", so they are run with
 * "module": "preserve" and "moduleResolution": "bundler").
 *
 * Each version compiles the project twice, with "strict" on (from its tsconfig.json) and off, as the types can differ
 * when strictNullChecks is off (e.g. an `undefined` element of a tuple).
 *
 * It also checks which types file each version reads through the "typesVersions" field in lib/package.json:
 * TypeScript before 4.1 must be given dist/types-ts4.0/ts-async.d.ts, TypeScript 4.1 to 4.4
 * dist/types-ts4.4/ts-async.d.ts, and later versions dist/types/ts-async.d.ts.
 *
 * First it builds lib/test/types-compat/dependent, a library that uses the package, with the TypeScript version the
 * library is built with (to dependent/dist), with TypeScript 4.9 (to dependent/dist/ts4.9), as TypeScript 4.4
 * to 4.9 can write a declaration that doesn't compile (a renamed type parameter that a mapped type doesn't use), and
 * with TypeScript 4.4 and 3.6 (to dependent/dist/ts4.4 and dependent/dist/ts3.6), which read the types for TypeScript
 * before 4.5 and copy their guarded tuple results into the declaration file. It checks that each emitted declaration
 * file refers to the package's AwaitedValue type and not to the built-in Awaited type (TypeScript 4.5+), and to each
 * all helper (and PolyPromise.all and PolyPromise.allSettled) as `typeof` the helper.
 * The project then imports these declaration files, so each version also checks that they compile with it.
 *
 * Each version also compiles lib/test/types-compat/errors, which must fail with the named error on each line that ends
 * with an "expected error TSnnnn" comment, and with no error on any other line, to check that the types reject code
 * that they should reject. Each version from 4.1 also compiles lib/test/types-compat/recursive, which checks that
 * AwaitedValue unwraps every level of promise (in dist/types-ts4.0 it unwraps one level). Each version also compiles
 * lib/test/types-compat/any-input, which checks the exact result of an `any` input to the tuple overloads of the all and
 * allSettled helpers: an array from 4.5 (its index.ts), and before 4.5 the array that is also the tuple's mapped type
 * (its ts44.ts, with its tsconfig.ts44.json), as the main project accepts either.
 *
 * Versions other than the one the library is built with are installed into a temporary folder, which is removed at the end.
 * Run after the build, as it checks the generated dist/types, dist/types-ts4.0 and dist/types-ts4.4 files.
 */

const { execSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const projectDir = path.resolve(__dirname, "types-compat");
const dependentDir = path.join(projectDir, "dependent");
const errorsDir = path.join(projectDir, "errors");
const recursiveDir = path.join(projectDir, "recursive");
const anyInputDir = path.join(projectDir, "any-input");
const errorsFile = path.join(errorsDir, "index.ts");
const expectedErrorMarker = "// expected error";
const expectedErrorRe = /\/\/ expected error (TS\d+(?: or TS\d+)*)$/;

// The dependent library is built with the version the package is built with, with a version that can write a
// declaration that doesn't compile, and with a version that reads each of the types files for TypeScript before 4.5
const dependentBuilds = [
    { version: null, outDir: "dist" },
    { version: "4.9.5", outDir: "dist/ts4.9" },
    { version: "4.4.4", outDir: "dist/ts4.4" },
    { version: "3.6.5", outDir: "dist/ts3.6" }
];

// The members of the dependent library that a declaration file refers to as `typeof` a helper (see dependent/index.ts):
// the all helpers are functions, and PolyPromise.all and PolyPromise.allSettled have the type of the async helpers. The
// PolyPromise members are written twice, as a constant and in the helpers object.
const typeofMembers = [
    { member: "all", helper: "createAllPromise", count: 1 },
    { member: "asyncAll", helper: "createAsyncAllPromise", count: 1 },
    { member: "idleAll", helper: "createIdleAllPromise", count: 1 },
    { member: "syncAll", helper: "createSyncAllPromise", count: 1 },
    { member: "polyAll", helper: "createAsyncAllPromise", count: 2 },
    { member: "polyAllSettled", helper: "createAsyncAllSettledPromise", count: 2 }
];
const localTsc = require.resolve("typescript/bin/tsc", { paths: [ path.resolve(__dirname, "..") ] });
const localVersion = require(path.join(path.dirname(localTsc), "../package.json")).version;

const TYPES = "dist/types/ts-async.d.ts";
const TYPES_TS44 = "dist/types-ts4.4/ts-async.d.ts";
const TYPES_TS40 = "dist/types-ts4.0/ts-async.d.ts";

// TypeScript 6.0 and later reject "moduleResolution": "node" (node10), which the versions before 4.7 need
const BUNDLER_ARGS = " --module preserve --moduleResolution bundler";

// recursive: also compile the recursive project, which needs AwaitedValue to unwrap every level of promise
const checks = [
    { version: "3.6.5", types: TYPES_TS40 },                                        // The oldest supported version
    { version: "4.0.8", types: TYPES_TS40 },                                        // The last version without recursive conditional types
    { version: "4.1.6", types: TYPES_TS44, recursive: true },                       // The first version with recursive conditional types
    { version: "4.4.4", types: TYPES_TS44, recursive: true },                       // The last version without the built-in Awaited type
    { version: "4.5.5", types: TYPES, recursive: true },                            // The first version with the built-in Awaited type
    { version: null, types: TYPES, recursive: true },                               // The version the library is built with
    { version: "6.0.3", types: TYPES, recursive: true, args: BUNDLER_ARGS },        // The latest versions
    { version: "7.0.2", types: TYPES, recursive: true, args: BUNDLER_ARGS }
];

// Each version is run with the project's "strict": true, and again with it turned off
const modes = [
    { name: "strict", args: "" },
    { name: "not strict", args: " --strict false" }
];

const libDir = path.resolve(__dirname, "..");

/**
 * Installs the versions other than the one the library is built with, each as "typescript-<version>", into a temporary
 * folder. They are not run through npx, as it takes a version that is nested anywhere in node_modules as installed (e.g.
 * the one that @microsoft/api-extractor depends on), but then runs node_modules/.bin/tsc, which is a different version.
 * @returns The temporary folder
 */
function installVersions() {
    const versions = dependentBuilds.concat(checks).map((item) => item.version).filter((version, idx, all) => version && all.indexOf(version) === idx);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ts-async-types-compat-"));

    process.on("exit", () => {
        try {
            fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
        } catch (e) {
            console.warn("Unable to remove " + dir + ": " + e.message);
        }
    });

    console.log("Installing TypeScript " + versions.join(", ") + "...");
    fs.writeFileSync(path.join(dir, "package.json"), "{ \"private\": true }");

    try {
        execSync("npm install --no-audit --no-fund " + versions.map((version) => "typescript-" + version + "@npm:typescript@" + version).join(" "),
            { cwd: dir, encoding: "utf8", stdio: [ "ignore", "pipe", "pipe" ] });
    } catch (e) {
        console.error(((e.stdout || "") + (e.stderr || "")).trim());
        console.error("\nUnable to install the TypeScript versions, the published types were not checked.");
        process.exit(1);
    }

    return dir;
}

/**
 * Returns the command that runs a TypeScript version
 * @param version - The version, or null for the version the library is built with
 */
function getTsc(version) {
    return "node \"" + (version ? path.join(versionsDir, "node_modules", "typescript-" + version, "bin", "tsc") : localTsc) + "\"";
}

function normalizePath(filePath) {
    return filePath.trim().replace(/\\/g, "/").toLowerCase();
}

function getTypesPath(typesFile) {
    return normalizePath(path.join(libDir, typesFile));
}

function getListedTypes(output) {
    // --listFiles prints each file of the program on its own line, as its real path (the package is a link to lib)
    const typesPaths = [ getTypesPath(TYPES), getTypesPath(TYPES_TS44), getTypesPath(TYPES_TS40) ];

    return output.split(/\r?\n/).filter((line) => typesPaths.indexOf(normalizePath(line)) !== -1).map((line) => line.trim());
}

function buildDependent(build) {
    const version = build.version || localVersion;
    const tsc = getTsc(build.version);
    const outDir = path.join(dependentDir, build.outDir);
    const dependentDts = path.join(outDir, "index.d.ts");

    console.log("Building the declaration file of a library that uses the package with TypeScript " + version + "...");
    fs.rmSync(outDir, { recursive: true, force: true });

    try {
        // The package is a link to lib, which TypeScript 3.6 follows to its real path and so refers to the package's types
        // with a relative path, where from an installed package it writes "@nevware21/ts-async"
        execSync(tsc + " -p \"" + dependentDir + "\" --preserveSymlinks --outDir \"" + outDir + "\"", { encoding: "utf8", stdio: [ "ignore", "pipe", "pipe" ] });
    } catch (e) {
        console.error(((e.stdout || "") + (e.stderr || "")).trim());
        console.error("\nThe library that uses the package (" + dependentDir + ") does not compile with TypeScript " + version + ".");
        process.exit(1);
    }

    const declarations = fs.readFileSync(dependentDts, "utf8");
    if (/\bAwaited\s*</.test(declarations) || !/\bAwaitedValue</.test(declarations)) {
        console.error(declarations);
        console.error("\nThe declaration file of the library that uses the package should refer to the package's AwaitedValue type, not to the built-in Awaited type.");
        process.exit(1);
    }

    const notTypeof = typeofMembers.filter((check) => {
        // A helper the library doesn't import is written as typeof import("@nevware21/ts-async").helper
        const typeofRe = new RegExp("\\b" + check.member + ": typeof (import\\(\"@nevware21/ts-async\"\\)\\.)?" + check.helper + ";", "g");
        return (declarations.match(typeofRe) || []).length !== check.count;
    });
    if (notTypeof.length) {
        console.error(declarations);
        console.error("\nThe declaration file of the library that uses the package should refer to these members as typeof the helper: " +
            notTypeof.map((check) => check.member + " (typeof " + check.helper + ")").join(", "));
        process.exit(1);
    }

    console.log(" - " + path.relative(libDir, dependentDts) + ": refers to AwaitedValue, and to the all helpers, PolyPromise.all and PolyPromise.allSettled as typeof the helper");
}

/**
 * Returns the lines of the errors project that end with the expected error marker: the line number (from 1) and the
 * error code it names
 */
function getExpectedErrors() {
    const lines = fs.readFileSync(errorsFile, "utf8").split(/\r?\n/);
    const expected = [];
    lines.forEach((line, idx) => {
        if (line.indexOf(expectedErrorMarker) !== -1) {
            const match = expectedErrorRe.exec(line.trim());
            if (!match) {
                console.error("Line " + (idx + 1) + " of " + errorsFile + " must end with \"" + expectedErrorMarker + " TSnnnn\" (or \"TSnnnn or TSnnnn\"), naming the expected error.");
                process.exit(1);
            }

            expected.push({ line: idx + 1, codes: match[1].split(" or ") });
        }
    });

    return expected;
}

/**
 * Compiles the errors project, which must fail with the expected error on each expected line and with no error on
 * any other line
 * @returns The problems found, an empty array when the errors are the expected ones
 */
function checkErrors(tsc, args, expectedErrors) {
    let output = "";
    try {
        output = execSync(tsc + " -p \"" + errorsDir + "\" --pretty false" + args, { encoding: "utf8", stdio: [ "ignore", "pipe", "pipe" ] });
    } catch (e) {
        output = (e.stdout || "") + (e.stderr || "");
    }

    const errorsPath = normalizePath(errorsFile);
    const errorLines = {};
    const problems = [];
    output.split(/\r?\n/).forEach((line) => {
        const match = /^(.*)\((\d+),\d+\): error (TS\d+)/.exec(line.trim());
        if (match && normalizePath(path.resolve(match[1])) === errorsPath) {
            (errorLines[match[2]] = errorLines[match[2]] || []).push(match[3]);
        } else if (/error TS\d+/.test(line)) {
            problems.push("unexpected error: " + line.trim());
        }
    });

    expectedErrors.forEach((expected) => {
        const codes = errorLines[expected.line];
        if (!codes) {
            problems.push("no error on line " + expected.line + " of " + path.relative(libDir, errorsFile));
        } else if (!expected.codes.some((code) => codes.indexOf(code) !== -1)) {
            problems.push("expected " + expected.codes.join(" or ") + " on line " + expected.line + " of " + path.relative(libDir, errorsFile) + ", but got " + codes.join(", "));
        }
        delete errorLines[expected.line];
    });

    Object.keys(errorLines).forEach((lineNum) => {
        problems.push("unexpected error on line " + lineNum + " of " + path.relative(libDir, errorsFile) + ": " +
            output.split(/\r?\n/).filter((line) => line.indexOf("(" + lineNum + ",") !== -1).join(" ").trim());
    });

    return problems;
}

let failed = false;

const versionsDir = installVersions();

dependentBuilds.forEach(buildDependent);

const expectedErrors = getExpectedErrors();
if (!expectedErrors.length) {
    console.error("The errors project (" + errorsFile + ") has no lines that end with \"" + expectedErrorMarker + " TSnnnn\".");
    process.exit(1);
}

/**
 * Compiles a project that must compile
 * @returns The diagnostics, or null when the project compiled
 */
function compileProject(tsc, dir, args) {
    try {
        execSync(tsc + " -p \"" + dir + "\"" + args, { encoding: "utf8", stdio: [ "ignore", "pipe", "pipe" ] });
        return null;
    } catch (e) {
        return (e.stdout || "") + (e.stderr || "");
    }
}

/**
 * Prints the diagnostics of a compiler output, not the list of files
 */
function printDiagnostics(output) {
    output.split(/\r?\n/).filter((line) => line.trim() && !/\.ts$/.test(line.trim())).forEach((line) => {
        console.error("     " + line);
    });
}

console.log("Checking the published types with each supported TypeScript version...");

checks.forEach((check) => modes.forEach((mode) => {
    const version = (check.version || localVersion) + " (" + mode.name + ")";
    const tsc = getTsc(check.version);
    const args = (check.args || "") + mode.args;
    const command = tsc + " -p \"" + projectDir + "\" --listFiles" + args;

    let output;
    let compiled = true;
    try {
        output = execSync(command, { encoding: "utf8", stdio: [ "ignore", "pipe", "pipe" ] });
    } catch (e) {
        compiled = false;
        output = (e.stdout || "") + (e.stderr || "");
    }

    const listed = getListedTypes(output);
    const readExpected = listed.length === 1 && normalizePath(listed[0]) === getTypesPath(check.types);
    const errorProblems = checkErrors(tsc, args, expectedErrors);
    const recursiveOutput = check.recursive ? compileProject(tsc, recursiveDir, args) : null;
    // The types for TypeScript before 4.5 resolve an `any` input to the array that is also the tuple's mapped type
    const anyInputProject = path.join(anyInputDir, check.types === TYPES ? "tsconfig.json" : "tsconfig.ts44.json");
    const anyInputOutput = compileProject(tsc, anyInputProject, args);

    if (compiled && readExpected && !errorProblems.length && recursiveOutput === null && anyInputOutput === null) {
        console.log(" - TypeScript " + version + ": compiled the main" + (check.recursive ? ", recursive" : "") + " and any-input projects, using " +
            check.types + ", and reported the " + expectedErrors.length + " expected errors");
        return;
    }

    failed = true;
    errorProblems.forEach((problem) => {
        console.error(" - TypeScript " + version + ": errors project, " + problem);
    });
    if (!compiled) {
        console.error(" - TypeScript " + version + ": FAILED to compile");
        printDiagnostics(output);
    }

    if (recursiveOutput !== null) {
        console.error(" - TypeScript " + version + ": FAILED to compile the recursive project");
        printDiagnostics(recursiveOutput);
    }

    if (anyInputOutput !== null) {
        console.error(" - TypeScript " + version + ": FAILED to compile the any-input project (" + path.basename(anyInputProject) + ")");
        printDiagnostics(anyInputOutput);
    }

    if (!readExpected) {
        console.error(" - TypeScript " + version + ": expected to read " + check.types + ", but read [" + listed.join(", ") + "]");
    }
}));

if (failed) {
    console.error("\nThe published types do not compile on every supported TypeScript version.");
    process.exit(1);
}

console.log("The published types compile on every supported TypeScript version.");
