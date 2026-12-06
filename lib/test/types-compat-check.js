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
 * published types compile, with "skipLibCheck": false, on every TypeScript version they support (3.6 and later).
 *
 * It also checks which types file each version reads: TypeScript before 4.5 must be given
 * dist/types-ts4.4/ts-async.d.ts through the "typesVersions" field in lib/package.json, and later versions
 * dist/types/ts-async.d.ts.
 *
 * Versions other than the one the library is built with are run through npx, which downloads them on first use.
 * Run after the build, as it checks the generated dist/types and dist/types-ts4.4 files.
 */

const { execSync } = require("child_process");
const path = require("path");

const projectDir = path.resolve(__dirname, "types-compat");
const localTsc = require.resolve("typescript/bin/tsc", { paths: [ path.resolve(__dirname, "..") ] });
const localVersion = require(path.join(path.dirname(localTsc), "../package.json")).version;

const TYPES = "dist/types/ts-async.d.ts";
const TYPES_TS44 = "dist/types-ts4.4/ts-async.d.ts";

const checks = [
    { version: "3.6.5", types: TYPES_TS44 },    // The oldest supported version
    { version: "4.4.4", types: TYPES_TS44 },    // The last version without the built-in Awaited type
    { version: "4.5.5", types: TYPES },         // The first version with the built-in Awaited type
    { version: null, types: TYPES }             // The version the library is built with
];

const libDir = path.resolve(__dirname, "..");

function normalizePath(filePath) {
    return filePath.trim().replace(/\\/g, "/").toLowerCase();
}

function getTypesPath(typesFile) {
    return normalizePath(path.join(libDir, typesFile));
}

function getListedTypes(output) {
    // --listFiles prints each file of the program on its own line, as its real path (the package is a link to lib)
    const typesPaths = [ getTypesPath(TYPES), getTypesPath(TYPES_TS44) ];

    return output.split(/\r?\n/).filter((line) => typesPaths.indexOf(normalizePath(line)) !== -1).map((line) => line.trim());
}

let failed = false;

console.log("Checking the published types with each supported TypeScript version...");

checks.forEach((check) => {
    const version = check.version || localVersion;
    const tsc = check.version ? "npx --yes --package typescript@" + check.version + " tsc" : "node \"" + localTsc + "\"";
    const command = tsc + " -p \"" + projectDir + "\" --listFiles";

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

    if (compiled && readExpected) {
        console.log(" - TypeScript " + version + ": compiled, using " + check.types);
        return;
    }

    failed = true;
    if (!compiled) {
        console.error(" - TypeScript " + version + ": FAILED to compile");
        // Print the diagnostics, not the list of files
        output.split(/\r?\n/).filter((line) => line.trim() && !/\.ts$/.test(line.trim())).forEach((line) => {
            console.error("     " + line);
        });
    }

    if (!readExpected) {
        console.error(" - TypeScript " + version + ": expected to read " + check.types + ", but read [" + listed.join(", ") + "]");
    }
});

if (failed) {
    console.error("\nThe published types do not compile on every supported TypeScript version.");
    process.exit(1);
}

console.log("The published types compile on every supported TypeScript version.");
