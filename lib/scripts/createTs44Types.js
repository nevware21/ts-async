/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */
"use strict";

/**
 * Post-processing script that writes the types files used by TypeScript before 4.5.
 *
 * The result types of the helpers use this package's `AwaitedValue` type, a copy of TypeScript's built-in
 * `Awaited` type (added in TypeScript 4.5), instead of the built-in type, so that a declaration file a
 * project emits for a function returning a helper's result refers to `AwaitedValue` rather than `Awaited`.
 * The "typesVersions" field in package.json gives the files this script writes to TypeScript before 4.5, also when
 * it reads a project's declaration file that refers to `AwaitedValue`, and TypeScript 4.5 and later keep using
 * dist/types/ts-async.d.ts unchanged:
 * - dist/types-ts4.4/ts-async.d.ts, for TypeScript 4.1 to 4.4: the bundled file with the tuple results changed (see
 *   below).
 * - dist/types-ts4.0/ts-async.d.ts, for TypeScript before 4.1: the same file with a definition of `AwaitedValue` that
 *   unwraps one level of promise, as the copy unwraps every level with a recursive conditional type, which
 *   TypeScript before 4.1 can't read.
 *
 * The tuple results are changed, as TypeScript before 4.5 maps an `any` input to an object
 * (`{ [x: string]: X }`) instead of an array: the result of a tuple overload,
 * `<T extends readonly unknown[] | []>(...): IPromise<{ -readonly [P in keyof T]: X }>`, is written as
 * `IPromise<0 extends (1 & T) ? (E)[] & { -readonly [P in keyof T]: X } : { -readonly [P in keyof T]: X }>`, where
 * E is X with `T[P]` replaced by `T[number]` (e.g. `AwaitedValue<T[number]>`). For an `any` input E is `any`, and in
 * generic code, where the condition isn't resolved, the elements of the array branch have the same type as those
 * of the mapped type, so `any` doesn't leak into the generic code. The `any` branch keeps the mapped type, so a
 * generic function that declares the mapped type as its return type (e.g.
 * `<T extends readonly unknown[] | []>(values: T): IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]> }>`
 * returning `createAllPromise(values)`) still compiles.
 *
 * Known differences from TypeScript 4.5+:
 * - Before TypeScript 4.1 a promise of a promise is only unwrapped one level, e.g. `createResolvedPromise(nested)`
 *   is an `IPromise<IPromise<number>>` when `nested` is an `IPromise<IPromise<number>>`. So in generic code
 *   `AwaitedValue<PromiseLike<T>>` is `T` instead of `AwaitedValue<T>`, and a generic function that declares
 *   `IPromise<AwaitedValue<T>>` as the result for a promise of `T` (e.g. `<T>(value: IPromise<T>): IPromise<AwaitedValue<T>>`
 *   returning `createResolvedPromise(value)`) doesn't compile.
 * - An `any` input to a tuple overload resolves to `E[] & { [x: string]: E }` (e.g. `createAllPromise(value)`
 *   is an `IPromise<any[] & { [x: string]: any }>` and `createAllSettledPromise(value)` an
 *   `IPromise<IPromiseResult<any>[] & { [x: string]: IPromiseResult<any> }>`) instead of `E[]`, which can be used as
 *   an array.
 * - A project's declaration file is read as it was emitted, so its tuple results aren't guarded for an `any` input,
 *   and before TypeScript 4.1 a promise in its `AwaitedValue<T>` types is also only unwrapped one level.
 * - A declaration file that a project emits with TypeScript before 4.5 has the guarded tuple results inline
 *   (e.g. `IPromise<0 extends 1 & T ? AwaitedValue<T[number]>[] & {...} : {...}>`), which compiles on every
 *   supported version, but in generic code the generic array functions (e.g. map) of such a result can't be called
 *   with TypeScript 4.7 and later, nor before 4.2 for the all helpers or with any version for the allSettled helpers,
 *   unless the type parameter is constrained to `readonly unknown[]`. One emitted with TypeScript before 4.1 also has the results of the one-level `AwaitedValue`
 *   (e.g. `IPromise<IPromise<T>>` for the resolved helpers given an `IPromise<IPromise<T>>` in generic code), which
 *   every version then reads.
 *
 * The script fails, instead of writing a file that is silently wrong, when the bundled d.ts file no longer
 * has the shapes it expects: a use of the built-in `Awaited` type (which a project's declaration file would
 * then refer to), an `AwaitedValue` definition that isn't the expected copy of the built-in type, a mapped
 * type that is not the result of a tuple overload (whose type parameter is `T extends readonly unknown[] | []`), or
 * a number of tuple results other than the 10 of the all and allSettled helpers (update expectedGuards when a helper
 * is added or removed).
 *
 * Run after setTsReferences.js, so the file has the lib reference directive.
 */

var fs = require("fs");
var path = require("path");

var bundledDtsFile = path.resolve(__dirname, "../dist/types/ts-async.d.ts");
// The types for TypeScript 4.1 to 4.4, and for TypeScript before 4.1
var ts44DtsFile = path.resolve(__dirname, "../dist/types-ts4.4/ts-async.d.ts");
var ts40DtsFile = path.resolve(__dirname, "../dist/types-ts4.0/ts-async.d.ts");
var referenceDirective = "/// <reference lib=\"es2018\" />";
// "\b" and "\s*<" don't match "AwaitedValue<", so this only matches the built-in type
var builtinAwaitedRe = /\bAwaited\s*</;
var awaitedName = "AwaitedValue";
// The definition in the bundled d.ts file (whitespace normalized), and the one-level definition that replaces it
var awaitedDefStart = "export declare type " + awaitedName + "<T> = ";
var awaitedDefEnd = " : never : T;";
var awaitedDef = awaitedDefStart + "T extends null | undefined ? T : T extends object & { then(onfulfilled: infer F, ...args: infer _): any; } ? " +
    "F extends ((value: infer V, ...args: infer _) => any) ? " + awaitedName + "<V>" + awaitedDefEnd;
var recursiveResult = "? " + awaitedName + "<V>" + awaitedDefEnd;
var oneLevelResult = "? V" + awaitedDefEnd;
var commentLineRe = /^\s*(\/\*\*|\*|\/\/)/;
// Captures the result of a tuple overload, which declares a type parameter `T extends readonly unknown[] | []` and returns
// a mapped type of that parameter: the type parameter name, the rest of the signature (on the same line), and the spacing,
// key name and value type of the mapped type
var tupleMapRe = /<(\w+) extends readonly unknown\[\] \| \[\]>(\([^\n]*\): )IPromise<\{(\s*)-readonly \[(\w+) in keyof \1\]: ([^;{}]*);(\s*)\}/g;
var guardText = "0 extends (1 & ";
// The tuple overloads of the 5 all and 5 allSettled helpers (PolyPromise.all and PolyPromise.allSettled have the types
// of the async helpers)
var expectedGuards = 10;
// Every mapped type (e.g. `[K in keyof X]`, `[K in Keys]`), so a mapped type that tupleMapRe misses is reported
var mappedTypeRe = /\[\w+ in [^\]]+\]/g;

function fail(message) {
    console.error("ERROR: " + message);
    process.exit(1);
}

function isCode(line) {
    return !commentLineRe.test(line);
}

function countMatches(text, regex) {
    return (text.match(regex) || []).length;
}

function getCode(text) {
    return text.split(newLine).filter(isCode).join(newLine);
}

function writeFile(dtsFile, text) {
    fs.mkdirSync(path.dirname(dtsFile), { recursive: true });
    fs.writeFileSync(dtsFile, text, "utf8");
}

if (!fs.existsSync(bundledDtsFile)) {
    fail("Bundled d.ts file not found: " + bundledDtsFile);
}

var content = fs.readFileSync(bundledDtsFile, "utf8");
var newLine = content.indexOf("\r\n") !== -1 ? "\r\n" : "\n";

if (content.indexOf(referenceDirective) === -1) {
    fail("The bundled d.ts file has no '" + referenceDirective + "' directive, run setTsReferences.js first");
}

// Split on either line ending, so a file with mixed line endings is written with one
var lines = content.split(/\r?\n/);

// The doc comments can mention the built-in type, the declarations can't
lines.forEach(function (line) {
    if (isCode(line) && builtinAwaitedRe.test(line)) {
        fail("The bundled d.ts file uses the built-in 'Awaited' type, use '" + awaitedName + "' instead: " + line.trim());
    }
});

var ts44Content = lines.join(newLine);

// The AwaitedValue definition is replaced in the types for TypeScript before 4.1 (below)
var defIdx = ts44Content.indexOf(awaitedDefStart);
if (defIdx === -1 || ts44Content.indexOf(awaitedDefStart, defIdx + 1) !== -1) {
    fail("Expected one '" + awaitedDefStart.trim() + "' definition in the bundled d.ts file, update the script");
}

var defEndIdx = ts44Content.indexOf(awaitedDefEnd, defIdx);
var defText = defEndIdx === -1 ? "" : ts44Content.substring(defIdx, defEndIdx + awaitedDefEnd.length);
if (defText.replace(/\s+/g, " ") !== awaitedDef) {
    fail("The '" + awaitedName + "' definition is not the expected copy of the built-in 'Awaited' type, update the script: " + (defText || ts44Content.substring(defIdx, defIdx + 200)));
}

// A tuple result maps an `any` input to an array, which also has the mapped type so generic code can still return it as that type.
// The array's elements have the mapped type's value type for any element (T[number]), which is `any` for an `any` input
var tupleCount = 0;
ts44Content = ts44Content.replace(tupleMapRe, function (_match, typeName, signature, startSpace, keyName, valueType, endSpace) {
    var element = typeName + "[" + keyName + "]";
    if (valueType.indexOf(element) === -1) {
        fail("The value type of a tuple result doesn't use '" + element + "', update the script: " + valueType);
    }

    var elementType = valueType.split(element).join(typeName + "[number]");
    var mappedType = "{" + startSpace + "-readonly [" + keyName + " in keyof " + typeName + "]: " + valueType + ";" + endSpace + "}";

    tupleCount++;
    return "<" + typeName + " extends readonly unknown[] | []>" + signature + "IPromise<" + guardText + typeName + ") ? (" + elementType + ")[] & " +
        mappedType + " : " + mappedType;
});

// Only count the mapped types and guards outside of the doc comments, each guarded result has the mapped type twice
var codeContent = getCode(ts44Content);
var guardCount = codeContent.split(guardText).length - 1;
if (countMatches(codeContent, mappedTypeRe) !== 2 * guardCount) {
    fail("The bundled d.ts file has a mapped type that is not a guarded tuple result, update tupleMapRe");
}

if (tupleCount !== expectedGuards || guardCount !== expectedGuards) {
    fail("Expected " + expectedGuards + " tuple results in the bundled d.ts file, but guarded " + tupleCount + " (" + guardCount +
        " guards), update expectedGuards when a helper with a tuple overload is added or removed");
}

// The tuple results replaced above must not have changed the AwaitedValue definition (e.g. a tupleMapRe that matches
// across it), which is replaced below by its text; look for the definition itself, as another declaration may also
// refer to AwaitedValue<V>
if (ts44Content.indexOf(defText) === -1) {
    fail("The TypeScript 4.1 to 4.4 types file should have the recursive '" + awaitedName + "' definition");
}

// TypeScript before 4.1 can't read a recursive conditional type, so its AwaitedValue definition unwraps one level of promise
var oneLevelDefText = defText.replace(recursiveResult, oneLevelResult);
var ts40Content = ts44Content.split(defText).join(oneLevelDefText);
if (oneLevelDefText === defText || ts40Content.indexOf(defText) !== -1 || getCode(ts40Content).split(guardText).length - 1 !== expectedGuards) {
    fail("The TypeScript 4.0 types file still has the recursive '" + awaitedName + "' definition, update the script: " + defText);
}

writeFile(ts44DtsFile, ts44Content);
console.log("Wrote " + path.relative(process.cwd(), ts44DtsFile) + ", guarding " + tupleCount + " tuple results for an 'any' input");
writeFile(ts40DtsFile, ts40Content);
console.log("Wrote " + path.relative(process.cwd(), ts40DtsFile) + ", also unwrapping one level of promise in '" + awaitedName + "'");
