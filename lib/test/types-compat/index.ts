/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// Compiled by lib/test/types-compat-check.js with each TypeScript version it lists (the oldest version that
// the published types support, the versions either side of 4.1 and 4.5, the version the library is built with and
// the latest versions), strict and not strict, with "skipLibCheck": false, so the build fails if they stop compiling
// on one of them.
// It imports the package by name, so TypeScript resolves the types as a consumer's project does,
// including the "typesVersions" field in lib/package.json. The results of the all, allSettled, race, any
// and resolved helpers are passed to _expectType(), which only compiles when the result is exactly the
// expected type, so a type that is wrong but still assignable (e.g. any, a promise of a promise or an
// array instead of a tuple) fails too. The other declarations state their expected type.

import {
    AwaitedValue, IPromise, IPromiseResult, PolyPromise, arrForEachAsync, createAllPromise, createAllSettledPromise,
    createAnyPromise, createAsyncAllPromise, createAsyncAllSettledPromise, createAsyncAnyPromise, createAsyncPromise,
    createAsyncRacePromise, createAsyncRejectedPromise, createAsyncResolvedPromise, createIdleAllPromise, createIdleAllSettledPromise,
    createIdleAnyPromise, createIdlePromise, createIdleRacePromise, createIdleRejectedPromise, createIdleResolvedPromise,
    createNativeAllPromise, createNativeAllSettledPromise,
    createNativeAnyPromise, createNativePromise, createNativeRacePromise, createNativeRejectedPromise, createNativeResolvedPromise,
    createPromise, createRacePromise, createRejectedPromise, createResolvedPromise, createSyncAllPromise,
    createSyncAllSettledPromise, createSyncAnyPromise, createSyncPromise, createSyncRacePromise, createSyncRejectedPromise,
    createSyncResolvedPromise,
    createTaskScheduler, createTimeoutPromise, doAwait, doAwaitResponse, doFinally
} from "@nevware21/ts-async";
import {
    allOf, allOfIterable, anyOf, awaitLater, firstOf, helpers, resolveLater, resolveNative, resolvePoly, resolveSync, settleAll
} from "./dependent/dist/index";
import { helpers as helpersTs49, polyAll as polyAllTs49, polyAllSettled as polyAllSettledTs49 } from "./dependent/dist/ts4.9/index";
import {
    allOf as allOfTs44, allOfIterable as allOfIterableTs44, helpers as helpersTs44, resolveLater as resolveLaterTs44, settleAll as settleAllTs44
} from "./dependent/dist/ts4.4/index";
import {
    allOf as allOfTs36, allOfIterable as allOfIterableTs36, helpers as helpersTs36, resolveLater as resolveLaterTs36, settleAll as settleAllTs36
} from "./dependent/dist/ts3.6/index";

/**
 * Resolves to true only when A and B are the identical type
 */
type _IsExact<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;

/**
 * Returns a function that returns its value, and only compiles when the value's type is exactly E
 */
declare function _expectType<E>(): <A>(value: A, exact: _IsExact<A, E>) => A;

/**
 * Returns a function that returns its value, and only compiles (pass true) when the value's type is exactly the result
 * of a tuple overload for an `any` input whose elements are E: an IPromise<E[]> with TypeScript 4.5 and later, and
 * before 4.5 an IPromise<E[] & { [x: string]: E }>, the array that is also the mapped type. It accepts either with every
 * version, the any-input project checks that each version has its own.
 */
declare function _expectAnyResult<E>(): <A>(value: A, exact: _IsExact<A, IPromise<E[]>> extends true ? true : _IsExact<A, IPromise<E[] & { [x: string]: E }>>) => A;

declare function getCount(): IPromise<number>;

export const created: IPromise<number> = createPromise<number>((resolve) => resolve(1));
export const sync: IPromise<number> = createSyncPromise<number>((resolve) => resolve(1));
export const asyncPromise: IPromise<number> = createAsyncPromise<number>((resolve) => resolve(1), 10);
export const idle: IPromise<number> = createIdlePromise<number>((resolve) => resolve(1));
export const native: IPromise<number> = createNativePromise<number>((resolve) => resolve(1));

export const resolved = _expectType<IPromise<string>>()(createResolvedPromise("value"), true);
export const rejected: IPromise<number> = createRejectedPromise<number>(new Error("failed"));
export const rejectedNever = _expectType<IPromise<never>>()(createRejectedPromise(new Error("failed")), true);
export const rejectedNeverEach = [
    _expectType<IPromise<never>>()(createSyncRejectedPromise(new Error("failed")), true),
    _expectType<IPromise<never>>()(createAsyncRejectedPromise(new Error("failed")), true),
    _expectType<IPromise<never>>()(createIdleRejectedPromise(new Error("failed")), true),
    _expectType<IPromise<never>>()(createNativeRejectedPromise(new Error("failed")), true),
    _expectType<IPromise<never>>()(PolyPromise.reject(new Error("failed")), true)
];

// The tuple overload of the race and any helpers of each variant: an array literal whose elements have different
// types can't be passed to the iterable overload
export const raceMixedEach = [
    _expectType<IPromise<number | string>>()(createSyncRacePromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createAsyncRacePromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createIdleRacePromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createNativeRacePromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(PolyPromise.race([ getCount(), "value" ]), true)
];
export const anyMixedEach = [
    _expectType<IPromise<number | string>>()(createAnyPromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createSyncAnyPromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createAsyncAnyPromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createIdleAnyPromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(createNativeAnyPromise([ getCount(), "value" ]), true),
    _expectType<IPromise<number | string>>()(PolyPromise.any([ getCount(), "value" ]), true)
];
export const timeout: IPromise<string> = createTimeoutPromise(10, true, "done");

// The all helpers keep the type of each element of a tuple, and accept an iterable of values or promises
export const all = _expectType<IPromise<[number, number]>>()(createAllPromise([ getCount(), getCount() ]), true);
export const allTuple = _expectType<IPromise<[number, string]>>()(createAllPromise([ getCount(), "value" ]), true);
export const allEmpty = _expectType<IPromise<[]>>()(createAllPromise([]), true);
export const allIterable = _expectType<IPromise<number[]>>()(createAllPromise(new Set([ getCount(), 1 ])), true);
export const syncAllTuple = _expectType<IPromise<[number, string]>>()(createSyncAllPromise([ getCount(), "value" ]), true);
export const asyncAllTuple = _expectType<IPromise<[number, string]>>()(createAsyncAllPromise([ getCount(), "value" ]), true);
export const idleAllTuple = _expectType<IPromise<[number, string]>>()(createIdleAllPromise([ getCount(), "value" ]), true);
export const nativeAllTuple = _expectType<IPromise<[number, string]>>()(createNativeAllPromise([ getCount(), "value" ]), true);
export const nativeAllIterable = _expectType<IPromise<number[]>>()(createNativeAllPromise(new Set([ getCount(), 1 ])), true);
export const polyAllTuple = _expectType<IPromise<[number, string]>>()(PolyPromise.all([ getCount(), "value" ]), true);

// A tuple whose elements have the same type also resolves to a tuple, as each tuple overload is listed first
export const syncAllSame = _expectType<IPromise<[number, number]>>()(createSyncAllPromise([ getCount(), getCount() ]), true);
export const asyncAllSame = _expectType<IPromise<[number, number]>>()(createAsyncAllPromise([ getCount(), getCount() ]), true);
export const idleAllSame = _expectType<IPromise<[number, number]>>()(createIdleAllPromise([ getCount(), getCount() ]), true);
export const nativeAllSame = _expectType<IPromise<[number, number]>>()(createNativeAllPromise([ getCount(), getCount() ]), true);
export const polyAllSame = _expectType<IPromise<[number, number]>>()(PolyPromise.all([ getCount(), getCount() ]), true);
export const syncAllSettledSame = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<number>]>>()(createSyncAllSettledPromise([ getCount(), getCount() ]), true);
export const asyncAllSettledSame = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<number>]>>()(createAsyncAllSettledPromise([ getCount(), getCount() ]), true);
export const idleAllSettledSame = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<number>]>>()(createIdleAllSettledPromise([ getCount(), getCount() ]), true);
export const nativeAllSettledSame = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<number>]>>()(createNativeAllSettledPromise([ getCount(), getCount() ]), true);
export const polyAllSettledSame = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<number>]>>()(PolyPromise.allSettled([ getCount(), getCount() ]), true);

// An iterable resolves to an array of the awaited element type in each implementation
declare const counts: Set<IPromise<number> | number>;
export const syncAllIterable = _expectType<IPromise<number[]>>()(createSyncAllPromise(counts), true);
export const asyncAllIterable = _expectType<IPromise<number[]>>()(createAsyncAllPromise(counts), true);
export const idleAllIterable = _expectType<IPromise<number[]>>()(createIdleAllPromise(counts), true);
export const polyAllIterable = _expectType<IPromise<number[]>>()(PolyPromise.all(counts), true);

// An undefined element stays undefined (also when strictNullChecks is off), and a thenable that isn't a PromiseLike is unwrapped
declare const nothing: undefined;
declare const thenable: { then(onfulfilled: (value: number) => void): void };
export const allUndefined = _expectType<IPromise<[number, undefined]>>()(createAllPromise([ getCount(), nothing ]), true);
export const allThenable = _expectType<IPromise<[number, number]>>()(createAllPromise([ getCount(), thenable ]), true);
export const allSettledUndefined = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<undefined>]>>()(createAllSettledPromise([ getCount(), nothing ]), true);

// The resolved helpers resolve to the awaited type of a promise or thenable, and to void with no value
export const resolvedVoid = _expectType<IPromise<void>>()(createResolvedPromise(), true);
export const resolvedPromise = _expectType<IPromise<number>>()(createResolvedPromise(getCount()), true);
export const syncResolved = _expectType<IPromise<number>>()(createSyncResolvedPromise(getCount()), true);
export const asyncResolved = _expectType<IPromise<number>>()(createAsyncResolvedPromise(getCount()), true);
export const idleResolved = _expectType<IPromise<number>>()(createIdleResolvedPromise(getCount()), true);
export const nativeResolved = _expectType<IPromise<number>>()(createNativeResolvedPromise(getCount()), true);
export const nativeRejected = _expectType<IPromise<number>>()(createNativeRejectedPromise<number>(new Error("failed")), true);
export const polyResolved = _expectType<IPromise<number>>()(PolyPromise.resolve(getCount()), true);
export const polyResolvedVoid = _expectType<IPromise<void>>()(PolyPromise.resolve(), true);

// An explicit type argument with a promise resolves to the type argument, and a promise type argument is unwrapped
export const resolvedExplicit = _expectType<IPromise<number>>()(createResolvedPromise<number>(getCount()), true);
export const asyncResolvedExplicit = _expectType<IPromise<number>>()(createAsyncResolvedPromise<number>(getCount()), true);
export const idleResolvedExplicit = _expectType<IPromise<number>>()(createIdleResolvedPromise<number>(getCount()), true);
export const syncResolvedExplicit = _expectType<IPromise<number>>()(createSyncResolvedPromise<number>(getCount()), true);
export const nativeResolvedExplicit = _expectType<IPromise<number>>()(createNativeResolvedPromise<number>(getCount()), true);
export const polyResolvedExplicit = _expectType<IPromise<number>>()(PolyPromise.resolve<number>(getCount()), true);
export const resolvedPromiseArg = _expectType<IPromise<number>>()(createResolvedPromise<IPromise<number>>(getCount()), true);
export const polyResolvedPromiseArg = _expectType<IPromise<number>>()(PolyPromise.resolve<IPromise<number>>(getCount()), true);
export const syncResolvedUnionArg = _expectType<IPromise<number | string>>()(createSyncResolvedPromise<number | IPromise<string>>(1), true);

// A union of promises or values resolves to the union of the awaited types
declare const unionPromise: IPromise<number> | IPromise<string>;
declare const unionValue: string | IPromise<number>;
export const resolvedUnion = _expectType<IPromise<number | string>>()(createResolvedPromise(unionPromise), true);
export const syncResolvedUnion = _expectType<IPromise<number | string>>()(createSyncResolvedPromise(unionValue), true);
export const nativeResolvedUnion = _expectType<IPromise<number | string>>()(createNativeResolvedPromise(unionPromise), true);
export const polyResolvedUnion = _expectType<IPromise<number | string>>()(PolyPromise.resolve(unionValue), true);

// Generic code that returns a helper's result as the type of its input
export function resolveValue<T>(value: T): IPromise<T> {
    return createResolvedPromise(value);
}

export function resolvePromise<T>(value: T | PromiseLike<T>): IPromise<T> {
    return createResolvedPromise(value);
}

export function allValues<T>(values: Iterable<PromiseLike<T>>): IPromise<T[]> {
    return createAllPromise(values);
}

export function allPromises<T>(values: IPromise<T>[]): IPromise<T[]> {
    return createAllPromise(values);
}

export function settleValues<T>(values: Iterable<PromiseLike<T>>): IPromise<IPromiseResult<T>[]> {
    return createAllSettledPromise(values);
}

export function raceValues<T>(values: Iterable<T | PromiseLike<T>>): IPromise<T> {
    return createRacePromise(values);
}

// Generic code that declares the helper's result with the package's own types
export function resolveAsAwaited<T>(value: T): IPromise<AwaitedValue<T>> {
    return createResolvedPromise(value);
}

export function allAsAwaited<T>(values: Iterable<T | PromiseLike<T>>): IPromise<AwaitedValue<T>[]> {
    return createAllPromise(values);
}

export function raceAsAwaited<T>(values: Iterable<T | PromiseLike<T>>): IPromise<AwaitedValue<T>> {
    return createRacePromise(values);
}

export function allMapped<T extends readonly unknown[] | []>(values: T): IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]> }> {
    return createAllPromise(values);
}

export function settleMapped<T extends readonly unknown[] | []>(values: T): IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>> }> {
    return createAllSettledPromise(values);
}

// Generic code without a declared return type unwraps a promise that it passes straight through
function passResolved<U>(value: U) {
    return createResolvedPromise(value);
}

function passRace<U>(values: Iterable<U>) {
    return createRacePromise(values);
}

export const passedResolved = _expectType<IPromise<number>>()(passResolved(getCount()), true);
export const passedRace = _expectType<IPromise<number>>()(passRace([ getCount() ]), true);

// A value whose type is a constrained type parameter resolves to the awaited type of the parameter, which needs the
// `<T>(value: T)` signature of the resolved helpers to be listed before `<T>(value: T | PromiseLike<T>)`
declare const one: IPromise<1>;

function resolveConstrained<U extends PromiseLike<number>>(value: U) {
    return createResolvedPromise(value);
}

function syncResolveConstrained<U extends PromiseLike<number>>(value: U) {
    return createSyncResolvedPromise(value);
}

function asyncResolveConstrained<U extends PromiseLike<number>>(value: U) {
    return createAsyncResolvedPromise(value);
}

function idleResolveConstrained<U extends PromiseLike<number>>(value: U) {
    return createIdleResolvedPromise(value);
}

function nativeResolveConstrained<U extends PromiseLike<number>>(value: U) {
    return createNativeResolvedPromise(value);
}

function polyResolveConstrained<U extends PromiseLike<number>>(value: U) {
    return PolyPromise.resolve(value);
}

export const resolvedConstrained = _expectType<IPromise<1>>()(resolveConstrained(one), true);
export const syncResolvedConstrained = _expectType<IPromise<1>>()(syncResolveConstrained(one), true);
export const asyncResolvedConstrained = _expectType<IPromise<1>>()(asyncResolveConstrained(one), true);
export const idleResolvedConstrained = _expectType<IPromise<1>>()(idleResolveConstrained(one), true);
export const nativeResolvedConstrained = _expectType<IPromise<1>>()(nativeResolveConstrained(one), true);
export const polyResolvedConstrained = _expectType<IPromise<1>>()(polyResolveConstrained(one), true);

// The iterable overloads of each implementation resolve to the awaited type of a type parameter
export function iterableResults<U>(values: Iterable<U>) {
    return [
        _expectType<IPromise<AwaitedValue<U>[]>>()(createAllPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>[]>>()(createSyncAllPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>[]>>()(createAsyncAllPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>[]>>()(createIdleAllPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>[]>>()(createNativeAllPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>[]>>()(PolyPromise.all(values), true),
        _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createAllSettledPromise(values), true),
        _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createSyncAllSettledPromise(values), true),
        _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createAsyncAllSettledPromise(values), true),
        _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createIdleAllSettledPromise(values), true),
        _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createNativeAllSettledPromise(values), true),
        _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(PolyPromise.allSettled(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createRacePromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createSyncRacePromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createAsyncRacePromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createIdleRacePromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createNativeRacePromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(PolyPromise.race(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createAnyPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createSyncAnyPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createAsyncAnyPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createIdleAnyPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(createNativeAnyPromise(values), true),
        _expectType<IPromise<AwaitedValue<U>>>()(PolyPromise.any(values), true)
    ];
}

// An `any` input resolves to an array, before TypeScript 4.5 to an array that is also the tuple's mapped type
// (`any[] & { [x: string]: any }`), so the generic functions above that declare the mapped type compile. Each of
// the 12 tuple results that dist/types-ts4.0 and dist/types-ts4.4 guard for an `any` input is checked (PolyPromise.all
// and PolyPromise.allSettled have the types of the async helpers)
declare const anyValues: any;
export const allAny = _expectAnyResult<any>()(createAllPromise(anyValues), true);
export const syncAllAny = _expectAnyResult<any>()(createSyncAllPromise(anyValues), true);
export const asyncAllAny = _expectAnyResult<any>()(createAsyncAllPromise(anyValues), true);
export const idleAllAny = _expectAnyResult<any>()(createIdleAllPromise(anyValues), true);
export const nativeAllAny = _expectAnyResult<any>()(createNativeAllPromise(anyValues), true);
export const polyAllAny = _expectAnyResult<any>()(PolyPromise.all(anyValues), true);
export const allSettledAny = _expectAnyResult<IPromiseResult<any>>()(createAllSettledPromise(anyValues), true);
export const syncAllSettledAny = _expectAnyResult<IPromiseResult<any>>()(createSyncAllSettledPromise(anyValues), true);
export const asyncAllSettledAny = _expectAnyResult<IPromiseResult<any>>()(createAsyncAllSettledPromise(anyValues), true);
export const idleAllSettledAny = _expectAnyResult<IPromiseResult<any>>()(createIdleAllSettledPromise(anyValues), true);
export const nativeAllSettledAny = _expectAnyResult<IPromiseResult<any>>()(createNativeAllSettledPromise(anyValues), true);
export const polyAllSettledAny = _expectAnyResult<IPromiseResult<any>>()(PolyPromise.allSettled(anyValues), true);
export const allAnyLength: IPromise<number> = createAllPromise(anyValues).then((values) => values.map((value) => value).length);

// A union of arrays resolves to a union of arrays
declare const countsOrNames: IPromise<number>[] | IPromise<string>[];
export const allUnion = _expectType<IPromise<number[] | string[]>>()(createAllPromise(countsOrNames), true);
export const syncAllUnion = _expectType<IPromise<number[] | string[]>>()(createSyncAllPromise(countsOrNames), true);
export const polyAllUnion = _expectType<IPromise<number[] | string[]>>()(PolyPromise.all(countsOrNames), true);
export const allSettledUnion = _expectType<IPromise<IPromiseResult<number>[] | IPromiseResult<string>[]>>()(createAllSettledPromise(countsOrNames), true);
export const raceUnion = _expectType<IPromise<number | string>>()(createRacePromise(countsOrNames), true);

// An explicit unknown[] or any[] type argument selects the tuple overload, so it is the type of the input
declare const countList: IPromise<number>[];
export const allUnknownArg = _expectType<IPromise<unknown[]>>()(createAllPromise<unknown[]>(countList), true);
export const allAnyArg = _expectType<IPromise<any[]>>()(createAllPromise<any[]>(countList), true);
export const allSettledUnknownArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(createAllSettledPromise<unknown[]>(countList), true);
export const raceUnknownArg = _expectType<IPromise<unknown>>()(createRacePromise<unknown[]>(countList), true);
export const anyUnknownArg = _expectType<IPromise<unknown>>()(createAnyPromise<unknown[]>(countList), true);

// With unknown[], an array of promises of arrays matches both the tuple overload (whose elements are then unknown) and
// the iterable overload (whose elements would be unknown[]): each variant tries the tuple overload first, as the
// native Promise does
declare const listList: IPromise<unknown[]>[];
export const allBothArg = _expectType<IPromise<unknown[]>>()(createAllPromise<unknown[]>(listList), true);
export const syncAllBothArg = _expectType<IPromise<unknown[]>>()(createSyncAllPromise<unknown[]>(listList), true);
export const asyncAllBothArg = _expectType<IPromise<unknown[]>>()(createAsyncAllPromise<unknown[]>(listList), true);
export const idleAllBothArg = _expectType<IPromise<unknown[]>>()(createIdleAllPromise<unknown[]>(listList), true);
export const nativeAllBothArg = _expectType<IPromise<unknown[]>>()(createNativeAllPromise<unknown[]>(listList), true);
export const polyAllBothArg = _expectType<IPromise<unknown[]>>()(PolyPromise.all<unknown[]>(listList), true);
export const allSettledBothArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(createAllSettledPromise<unknown[]>(listList), true);
export const syncAllSettledBothArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(createSyncAllSettledPromise<unknown[]>(listList), true);
export const asyncAllSettledBothArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(createAsyncAllSettledPromise<unknown[]>(listList), true);
export const idleAllSettledBothArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(createIdleAllSettledPromise<unknown[]>(listList), true);
export const nativeAllSettledBothArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(createNativeAllSettledPromise<unknown[]>(listList), true);
export const polyAllSettledBothArg = _expectType<IPromise<IPromiseResult<unknown>[]>>()(PolyPromise.allSettled<unknown[]>(listList), true);
export const raceBothArg = _expectType<IPromise<unknown>>()(createRacePromise<unknown[]>(listList), true);
export const syncRaceBothArg = _expectType<IPromise<unknown>>()(createSyncRacePromise<unknown[]>(listList), true);
export const asyncRaceBothArg = _expectType<IPromise<unknown>>()(createAsyncRacePromise<unknown[]>(listList), true);
export const idleRaceBothArg = _expectType<IPromise<unknown>>()(createIdleRacePromise<unknown[]>(listList), true);
export const nativeRaceBothArg = _expectType<IPromise<unknown>>()(createNativeRacePromise<unknown[]>(listList), true);
export const polyRaceBothArg = _expectType<IPromise<unknown>>()(PolyPromise.race<unknown[]>(listList), true);
export const anyBothArg = _expectType<IPromise<unknown>>()(createAnyPromise<unknown[]>(listList), true);
export const syncAnyBothArg = _expectType<IPromise<unknown>>()(createSyncAnyPromise<unknown[]>(listList), true);
export const asyncAnyBothArg = _expectType<IPromise<unknown>>()(createAsyncAnyPromise<unknown[]>(listList), true);
export const idleAnyBothArg = _expectType<IPromise<unknown>>()(createIdleAnyPromise<unknown[]>(listList), true);
export const nativeAnyBothArg = _expectType<IPromise<unknown>>()(createNativeAnyPromise<unknown[]>(listList), true);
export const polyAnyBothArg = _expectType<IPromise<unknown>>()(PolyPromise.any<unknown[]>(listList), true);

// AwaitedValue keeps null and undefined (also when strictNullChecks is off), the resolved helpers of each variant
// resolve to void with no value, and a readonly tuple input resolves to a mutable tuple
declare const awaitedNull: AwaitedValue<null>;
declare const awaitedUndefined: AwaitedValue<undefined>;
declare const readonlyPair: readonly [IPromise<number>, string];
export const awaitedNullType = _expectType<null>()(awaitedNull, true);
export const awaitedUndefinedType = _expectType<undefined>()(awaitedUndefined, true);
export const syncResolvedVoid = _expectType<IPromise<void>>()(createSyncResolvedPromise(), true);
export const asyncResolvedVoid = _expectType<IPromise<void>>()(createAsyncResolvedPromise(), true);
export const idleResolvedVoid = _expectType<IPromise<void>>()(createIdleResolvedPromise(), true);
export const nativeResolvedVoid = _expectType<IPromise<void>>()(createNativeResolvedPromise(), true);
export const allReadonly = _expectType<IPromise<[number, string]>>()(createAllPromise(readonlyPair), true);
export const allSettledReadonly = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(createAllSettledPromise(readonlyPair), true);

// The allSettled, race and any helpers keep the type of each element of a tuple
export const allSettled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<number>]>>()(createAllSettledPromise([ getCount(), getCount() ]), true);
export const race = _expectType<IPromise<number>>()(createRacePromise([ getCount(), getCount() ]), true);
export const raceMixed = _expectType<IPromise<number | string>>()(createRacePromise([ getCount(), "value" ]), true);
export const any = _expectType<IPromise<number>>()(createAnyPromise([ getCount(), getCount() ]), true);
export const syncAllSettled = _expectType<IPromise<[IPromiseResult<number>]>>()(createSyncAllSettledPromise([ getCount() ]), true);
export const syncRace = _expectType<IPromise<number>>()(createSyncRacePromise([ getCount() ]), true);
export const syncAny = _expectType<IPromise<number>>()(createSyncAnyPromise([ getCount() ]), true);
export const asyncAllSettled = _expectType<IPromise<[IPromiseResult<number>]>>()(createAsyncAllSettledPromise([ getCount() ]), true);
export const asyncRace = _expectType<IPromise<number>>()(createAsyncRacePromise([ getCount() ]), true);
export const idleAny = _expectType<IPromise<number>>()(createIdleAnyPromise([ getCount() ]), true);
export const nativeAllSettled = _expectType<IPromise<[IPromiseResult<number>]>>()(createNativeAllSettledPromise([ getCount() ]), true);
export const nativeRace = _expectType<IPromise<number>>()(createNativeRacePromise([ getCount() ]), true);
export const nativeAny = _expectType<IPromise<number>>()(createNativeAnyPromise([ getCount() ]), true);
export const polyAllSettled = _expectType<IPromise<[IPromiseResult<number>]>>()(PolyPromise.allSettled([ getCount() ]), true);
export const polyRace = _expectType<IPromise<number>>()(PolyPromise.race([ getCount() ]), true);
export const polyAny = _expectType<IPromise<number>>()(PolyPromise.any([ getCount() ]), true);

// The declaration file of a library built with a later TypeScript version refers to AwaitedValue, which each version reads
// from the package's types, so it compiles before TypeScript 4.5 too (dependent/index.ts)
export const depResolved = _expectType<IPromise<number>>()(resolveLater(getCount()), true);
export const depResolvedValue = _expectType<IPromise<string>>()(resolveLater("value"), true);
export const depResolvedNative = _expectType<IPromise<number>>()(resolveNative(getCount()), true);
export const depResolvedSync = _expectType<IPromise<number>>()(resolveSync(getCount()), true);
export const depResolvedPoly = _expectType<IPromise<number>>()(resolvePoly(getCount()), true);
export const depAll = _expectType<IPromise<[number, string]>>()(allOf([ getCount(), "value" ]), true);
export const depAllIterable = _expectType<IPromise<number[]>>()(allOfIterable(new Set([ getCount(), 1 ])), true);
export const depSettled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(settleAll([ getCount(), "value" ]), true);
export const depRace = _expectType<IPromise<number | string>>()(firstOf([ getCount(), "value" ]), true);
export const depAny = _expectType<IPromise<number>>()(anyOf([ getCount(), getCount() ]), true);
export const depAwait = _expectType<Promise<number>>()(awaitLater(getCount()), true);
export const depHelpersResolve = _expectType<IPromise<number>>()(helpers.resolve(getCount()), true);
export const depHelpersAll = _expectType<IPromise<[number, string]>>()(helpers.all([ getCount(), "value" ]), true);
export const depHelpersAsyncAll = _expectType<IPromise<[number, string]>>()(helpers.asyncAll([ getCount(), "value" ]), true);
export const depHelpersIdleAll = _expectType<IPromise<[number, string]>>()(helpers.idleAll([ getCount(), "value" ]), true);
export const depHelpersSyncAll = _expectType<IPromise<[number, string]>>()(helpers.syncAll([ getCount(), "value" ]), true);
export const depHelpersPolyAll = _expectType<IPromise<[number, string]>>()(helpers.polyAll([ getCount(), "value" ]), true);
export const depHelpersPolyAllSettled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(helpers.polyAllSettled([ getCount(), "value" ]), true);

// The same library's declaration file written by TypeScript 4.9, which wrote a renamed type parameter that the mapped
// type didn't use for a constant (or a method written twice) with these overloads
export const depTs49All = _expectType<IPromise<[number, string]>>()(helpersTs49.all([ getCount(), "value" ]), true);
export const depTs49PolyAll = _expectType<IPromise<[number, string]>>()(helpersTs49.polyAll([ getCount(), "value" ]), true);
export const depTs49PolyAllConst = _expectType<IPromise<[number, string]>>()(polyAllTs49([ getCount(), "value" ]), true);
export const depTs49PolyAllSettledConst = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(polyAllSettledTs49([ getCount(), "value" ]), true);

// The same library's declaration files written by TypeScript 4.4 (from dist/types-ts4.4) and 3.6 (from dist/types-ts4.0),
// which copy the guarded tuple results into the declaration file
export const depTs44Resolved = _expectType<IPromise<number>>()(resolveLaterTs44(getCount()), true);
export const depTs44All = _expectType<IPromise<[number, string]>>()(allOfTs44([ getCount(), "value" ]), true);
export const depTs44AllIterable = _expectType<IPromise<number[]>>()(allOfIterableTs44(new Set([ getCount(), 1 ])), true);
export const depTs44Settled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(settleAllTs44([ getCount(), "value" ]), true);
export const depTs44HelpersAll = _expectType<IPromise<[number, string]>>()(helpersTs44.all([ getCount(), "value" ]), true);
export const depTs44HelpersPolyAllSettled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(helpersTs44.polyAllSettled([ getCount(), "value" ]), true);
export const depTs36Resolved = _expectType<IPromise<number>>()(resolveLaterTs36(getCount()), true);
export const depTs36All = _expectType<IPromise<[number, string]>>()(allOfTs36([ getCount(), "value" ]), true);
export const depTs36AllIterable = _expectType<IPromise<number[]>>()(allOfIterableTs36(new Set([ getCount(), 1 ])), true);
export const depTs36Settled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(settleAllTs36([ getCount(), "value" ]), true);
export const depTs36HelpersAll = _expectType<IPromise<[number, string]>>()(helpersTs36.all([ getCount(), "value" ]), true);
export const depTs36HelpersPolyAllSettled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>>()(helpersTs36.polyAllSettled([ getCount(), "value" ]), true);

export const awaited = doAwait(getCount(), (value) => value + 1);
export const response = doAwaitResponse(getCount(), (result) => result.rejected ? 0 : result.value);
export const finished = doFinally(getCount(), () => {});
export const looped = arrForEachAsync([ 1, 2, 3 ], (value) => value * 2);
export const queued = createTaskScheduler(createPromise, "compat").queue(() => getCount());
