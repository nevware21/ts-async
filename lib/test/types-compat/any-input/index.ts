/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// Compiled by lib/test/types-compat-check.js, strict and not strict, with each TypeScript version it lists from 4.5
// (ts44.ts is compiled with the earlier versions). It checks that an `any` input to each of the 12 tuple overloads of
// the all and allSettled helpers (PolyPromise.all and PolyPromise.allSettled have the types of the async helpers)
// resolves to exactly an array, which the types for TypeScript before 4.5 also make the tuple's mapped type.

import {
    IPromise, IPromiseResult, PolyPromise, createAllPromise, createAllSettledPromise, createAsyncAllPromise, createAsyncAllSettledPromise,
    createIdleAllPromise, createIdleAllSettledPromise, createNativeAllPromise, createNativeAllSettledPromise, createSyncAllPromise,
    createSyncAllSettledPromise
} from "@nevware21/ts-async";

/**
 * Resolves to true only when A and B are the identical type
 */
type _IsExact<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;

/**
 * Returns a function that returns its value, and only compiles when the value's type is exactly E
 */
declare function _expectType<E>(): <A>(value: A, exact: _IsExact<A, E>) => A;

declare const anyValues: any;

export const allAny = _expectType<IPromise<any[]>>()(createAllPromise(anyValues), true);
export const syncAllAny = _expectType<IPromise<any[]>>()(createSyncAllPromise(anyValues), true);
export const asyncAllAny = _expectType<IPromise<any[]>>()(createAsyncAllPromise(anyValues), true);
export const idleAllAny = _expectType<IPromise<any[]>>()(createIdleAllPromise(anyValues), true);
export const nativeAllAny = _expectType<IPromise<any[]>>()(createNativeAllPromise(anyValues), true);
export const polyAllAny = _expectType<IPromise<any[]>>()(PolyPromise.all(anyValues), true);
export const allSettledAny = _expectType<IPromise<IPromiseResult<any>[]>>()(createAllSettledPromise(anyValues), true);
export const syncAllSettledAny = _expectType<IPromise<IPromiseResult<any>[]>>()(createSyncAllSettledPromise(anyValues), true);
export const asyncAllSettledAny = _expectType<IPromise<IPromiseResult<any>[]>>()(createAsyncAllSettledPromise(anyValues), true);
export const idleAllSettledAny = _expectType<IPromise<IPromiseResult<any>[]>>()(createIdleAllSettledPromise(anyValues), true);
export const nativeAllSettledAny = _expectType<IPromise<IPromiseResult<any>[]>>()(createNativeAllSettledPromise(anyValues), true);
export const polyAllSettledAny = _expectType<IPromise<IPromiseResult<any>[]>>()(PolyPromise.allSettled(anyValues), true);
