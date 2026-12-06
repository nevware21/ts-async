/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */
"use strict";

/**
 * Post-processing script that writes the types file used by TypeScript before 4.5.
 *
 * The bundled declaration file (dist/types/ts-async.d.ts) uses TypeScript's built-in `Awaited` type,
 * which was added in TypeScript 4.5, so earlier versions fail with "Cannot find name 'Awaited'".
 * This script writes dist/types-ts4.4/ts-async.d.ts: the same file with every `Awaited<` replaced by
 * a local `_Awaited<` alias, which unwraps one level of promise. The "typesVersions" field in
 * package.json gives that file to TypeScript before 4.5, and TypeScript 4.5 and later keep using
 * dist/types/ts-async.d.ts unchanged.
 *
 * Run after setTsReferences.js, so the alias is placed after the lib reference directive.
 */

var fs = require("fs");
var path = require("path");

var bundledDtsFile = path.resolve(__dirname, "../dist/types/ts-async.d.ts");
var ts44DtsFile = path.resolve(__dirname, "../dist/types-ts4.4/ts-async.d.ts");
var referenceDirective = "/// <reference lib=\"es2018\" />";
// "\b" doesn't match between "_" and "A", so this never matches the "_Awaited<" alias
var awaitedRe = /\bAwaited\s*</g;
var aliasName = "_Awaited";

function fail(message) {
    console.error("ERROR: " + message);
    process.exit(1);
}

if (!fs.existsSync(bundledDtsFile)) {
    fail("Bundled d.ts file not found: " + bundledDtsFile);
}

var content = fs.readFileSync(bundledDtsFile, "utf8");
var newLine = content.indexOf("\r\n") !== -1 ? "\r\n" : "\n";

if (content.indexOf(aliasName) !== -1) {
    fail("The bundled d.ts file already uses the name '" + aliasName + "', choose another name for the alias");
}

var directiveIdx = content.indexOf(referenceDirective);
if (directiveIdx === -1) {
    fail("The bundled d.ts file has no '" + referenceDirective + "' directive, run setTsReferences.js first");
}

var awaitedCount = (content.match(awaitedRe) || []).length;
var ts44Content = content.replace(awaitedRe, aliasName + "<");

// Keep the reference directive at the top of the file, as TypeScript only reads directives before the first statement
var insertIdx = directiveIdx + referenceDirective.length;
var alias = [
    "",
    "/**",
    " * One level of the built-in `Awaited` type (TypeScript 4.5+), for the TypeScript versions before 4.5 that",
    " * are given this file through the \"typesVersions\" field in package.json. A promise of a promise is only",
    " * unwrapped once, where `Awaited` unwraps every level.",
    " */",
    "declare type " + aliasName + "<T> = T extends PromiseLike<infer U> ? U : T;"
].join(newLine);

ts44Content = ts44Content.substring(0, insertIdx) + alias + ts44Content.substring(insertIdx);

if (/\bAwaited\s*</.test(ts44Content)) {
    fail("The TypeScript 4.4 types file still uses the built-in 'Awaited' type");
}

fs.mkdirSync(path.dirname(ts44DtsFile), { recursive: true });
fs.writeFileSync(ts44DtsFile, ts44Content, "utf8");
console.log("Wrote " + path.relative(process.cwd(), ts44DtsFile) + ", replacing " + awaitedCount + " uses of 'Awaited' with '" + aliasName + "'");
