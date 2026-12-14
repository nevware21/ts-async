/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// Compiled by lib/test/types-compat-check.js, strict and not strict, with each TypeScript version it lists from 4.1:
// TypeScript before 4.1 is given dist/types-ts4.0, in which AwaitedValue unwraps only one level of promise, so this
// project doesn't compile there (see the README). It checks that TypeScript 4.1 to 4.4, which are given
// dist/types-ts4.4, unwrap every level of promise as later versions do, so generic code that declares its results with
// AwaitedValue compiles.

import {
    AwaitedValue, IPromise, IPromiseResult, PolyPromise, createAllPromise, createAllSettledPromise, createAsyncResolvedPromise,
    createIdleResolvedPromise, createNativeResolvedPromise, createResolvedPromise, createSyncResolvedPromise
} from "@nevware21/ts-async";

/**
 * Resolves to true only when A and B are the identical type
 */
type _IsExact<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;

/**
 * Returns a function that returns its value, and only compiles when the value's type is exactly E
 */
declare function _expectType<E>(): <A>(value: A, exact: _IsExact<A, E>) => A;

declare function getCount(): IPromise<number>;

// A promise of a promise is unwrapped to the type of its value
declare const nested: IPromise<IPromise<number>>;
declare const nestedName: AwaitedValue<IPromise<IPromise<string>>>;
export const awaitedNested = _expectType<string>()(nestedName, true);
export const resolvedNested = _expectType<IPromise<number>>()(createResolvedPromise(nested), true);
export const syncResolvedNested = _expectType<IPromise<number>>()(createSyncResolvedPromise(nested), true);
export const asyncResolvedNested = _expectType<IPromise<number>>()(createAsyncResolvedPromise(nested), true);
export const idleResolvedNested = _expectType<IPromise<number>>()(createIdleResolvedPromise(nested), true);
export const nativeResolvedNested = _expectType<IPromise<number>>()(createNativeResolvedPromise(nested), true);
export const polyResolvedNested = _expectType<IPromise<number>>()(PolyPromise.resolve(nested), true);
export const allNested = _expectType<IPromise<[number, number]>>()(createAllPromise([ nested, getCount() ]), true);
export const allSettledNested = _expectType<IPromise<[IPromiseResult<number>]>>()(createAllSettledPromise([ nested ]), true);

// Generic code that declares the result for a promise of T as an IPromise<AwaitedValue<T>>
export function resolvePromiseAsAwaited<T>(value: IPromise<T>): IPromise<AwaitedValue<T>> {
    return createResolvedPromise(value);
}

export function polyResolvePromiseAsAwaited<T>(value: IPromise<T>): IPromise<AwaitedValue<T>> {
    return PolyPromise.resolve(value);
}

export function resolveEitherAsAwaited<T>(value: T | PromiseLike<T>): IPromise<AwaitedValue<T>> {
    return createResolvedPromise(value);
}

export function allPromisesAsAwaited<T>(values: IPromise<T>[]): IPromise<AwaitedValue<T>[]> {
    return createAllPromise(values);
}
