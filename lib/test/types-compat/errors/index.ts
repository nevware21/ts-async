/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// Compiled by lib/test/types-compat-check.js with each TypeScript version it lists, strict and not strict. Unlike
// ../index.ts this project must not compile: each line that ends with an "expected error TSnnnn" comment must have
// that error (or one of the errors of an "expected error TSnnnn or TSnnnn" comment, for an error whose code depends
// on the options), and no other line may have one. So it checks that the published types reject code that they should
// reject, which a project that has to compile can't check (e.g. a result that is `any` where it should be unknown).

import {
    PolyPromise, createAllPromise, createAllSettledPromise, createAsyncAllPromise, createAsyncAllSettledPromise,
    createIdleAllPromise, createIdleAllSettledPromise, createNativeAllPromise, createNativeAllSettledPromise,
    createSyncAllPromise, createSyncAllSettledPromise
} from "@nevware21/ts-async";

// In generic code an element of a tuple result has the awaited type of the input's element, not `any`, so reading a
// property of an element that is unknown is an error. Also before TypeScript 4.5, where dist/types-ts4.4 (and before
// 4.1 dist/types-ts4.0) guards each tuple result for an `any` input with a condition that generic code can't resolve.
// Reading a property of an unknown value is error TS2571 ("Object is of type 'unknown'") with "strict" on, and TS2339
// ("Property ... does not exist on type 'unknown'") with it off.
export function allElements<T extends readonly unknown[]>(values: T) {
    return [
        createAllPromise(values).then((results) => results[0].length),                         // expected error TS2571 or TS2339
        createSyncAllPromise(values).then((results) => results[0].length),                     // expected error TS2571 or TS2339
        createAsyncAllPromise(values).then((results) => results[0].length),                    // expected error TS2571 or TS2339
        createIdleAllPromise(values).then((results) => results[0].length),                     // expected error TS2571 or TS2339
        createNativeAllPromise(values).then((results) => results[0].length),                   // expected error TS2571 or TS2339
        PolyPromise.all(values).then((results) => results[0].length)                           // expected error TS2571 or TS2339
    ];
}

export function allSettledElements<T extends readonly unknown[]>(values: T) {
    return [
        createAllSettledPromise(values).then((results) => results[0].value.length),            // expected error TS2571 or TS2339
        createSyncAllSettledPromise(values).then((results) => results[0].value.length),        // expected error TS2571 or TS2339
        createAsyncAllSettledPromise(values).then((results) => results[0].value.length),       // expected error TS2571 or TS2339
        createIdleAllSettledPromise(values).then((results) => results[0].value.length),        // expected error TS2571 or TS2339
        createNativeAllSettledPromise(values).then((results) => results[0].value.length),      // expected error TS2571 or TS2339
        PolyPromise.allSettled(values).then((results) => results[0].value.length)              // expected error TS2571 or TS2339
    ];
}
