/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// A library that uses the package, compiled by lib/test/types-compat-check.js with the TypeScript version the package
// is built with, which writes its declaration file to dependent/dist, with TypeScript 4.9 (dependent/dist/ts4.9),
// one of the versions that can write a declaration that doesn't compile, and with TypeScript 4.4 (dependent/dist/ts4.4)
// and 3.6 (dependent/dist/ts3.6), which read dist/types-ts4.4 and dist/types-ts4.0 and copy their guarded tuple results
// into the declaration file. Its functions don't declare their return types, so the declaration file refers to the
// result types of the helpers (AwaitedValue). ../index.ts then checks the types of its functions with each supported
// TypeScript version, including the versions before 4.5, which don't have the built-in Awaited type and are given
// dist/types-ts4.4 (or dist/types-ts4.0 before 4.1) for the package's types.

import {
    PolyPromise, createAllPromise, createAllSettledPromise, createAnyPromise, createAsyncAllPromise, createIdleAllPromise,
    createNativeResolvedPromise, createRacePromise, createResolvedPromise, createSyncAllPromise, createSyncResolvedPromise
} from "@nevware21/ts-async";

export function resolveLater<T>(value: T) {
    return createResolvedPromise(value);
}

export function resolveNative<T>(value: T | PromiseLike<T>) {
    return createNativeResolvedPromise(value);
}

export function resolveSync<T>(value: T) {
    return createSyncResolvedPromise(value);
}

export function resolvePoly<T>(value: T) {
    return PolyPromise.resolve(value);
}

export function allOf<T extends readonly unknown[] | []>(values: T) {
    return createAllPromise(values);
}

export function allOfIterable<T>(values: Iterable<T | PromiseLike<T>>) {
    return createAllPromise(values);
}

export function settleAll<T extends readonly unknown[] | []>(values: T) {
    return createAllSettledPromise(values);
}

export function firstOf<T extends readonly unknown[] | []>(values: T) {
    return createRacePromise(values);
}

export function anyOf<T>(values: Iterable<T | PromiseLike<T>>) {
    return createAnyPromise(values);
}

export async function awaitLater<T>(value: T) {
    return await createResolvedPromise(value);
}

// PolyPromise.all and PolyPromise.allSettled have the type of the async helpers, so the declaration file also refers to
// them as `typeof` the helper. When they were overloaded methods, TypeScript 4.4 to 4.9 wrote the second copy of their
// signatures (here, in helpers) with a renamed type parameter that the mapped type didn't use.
export const polyAll = PolyPromise.all;
export const polyAllSettled = PolyPromise.allSettled;

// An object of helpers without a declared type, which the declaration file types as `typeof createAllPromise` (and so
// on) as the all helpers are functions. When they were constants, TypeScript 4.4 to 4.9 wrote their tuple signature
// with a renamed type parameter that its mapped type didn't use, which doesn't compile for the library's users
export const helpers = {
    resolve: createResolvedPromise,
    all: createAllPromise,
    asyncAll: createAsyncAllPromise,
    idleAll: createIdleAllPromise,
    syncAll: createSyncAllPromise,
    polyAll: PolyPromise.all,
    polyAllSettled: PolyPromise.allSettled
};
