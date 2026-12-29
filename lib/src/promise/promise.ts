/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { createCachedValue, fnCall, ICachedValue } from "@nevware21/ts-utils";
import { _createAllPromise, _createAllSettledPromise, _createAnyPromise, _createRacePromise, _createRejectedPromise, _createResolvedPromise } from "./base";
import { IPromise } from "../interfaces/IPromise";
import { createNativePromise } from "./nativePromise";
import { AwaitedValue, PromiseExecutor } from "../interfaces/types";
import { IPromiseResult } from "../interfaces/IPromiseResult";

let _promiseCreator: ICachedValue<<T>(executor: PromiseExecutor<T>, timeout?: number) => IPromise<T>>;
let _allSettledCreator: ICachedValue<<T extends readonly unknown[] | []>(input: T, timeout?: number) => IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>>;
let _raceCreator: ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>>;
let _anyCreator: ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>>;

/**
 * Set the default promise implementation to use when calling `createPromise`; `createAllPromise`; `createResolvedPromise`
 * and `createRejectedPromise`. This is effective a global value and changing this will affect ALL callers of these
 * functions, as such these functions should only be used when switching implementations would have not unexpected
 * consequences like switching from a `createSyncPromise` to `createIdlePromise` where idle promises have a possibility
 * of never getting called during application shutdown or during an expected timeframe.
 * The default is {@link createNativePromise}, which throws a `TypeError` in the ES2015 build when the runtime has no
 * `Promise` class: set `createAsyncPromise` to use that build on such a runtime.
 * @group Alias
 * @group Promise
 * @param creator - The creator function to call when a new promise is required.
 */
export function setCreatePromiseImpl(
    creator: <T>(executor: PromiseExecutor<T>, timeout?: number) => IPromise<T>
) {
    _promiseCreator = creator ? createCachedValue(creator) : null;
}

/**
 * Creates a Promise instance using the current default promise creator that when resolved or rejected will execute
 * its pending chained operations. By default this is {@link createNativePromise}, which throws a `TypeError` in the
 * ES2015 build when the runtime has no `Promise` class (see {@link setCreatePromiseImpl}).
 * @group Alias
 * @group Promise
 * @param executor - The function to be executed during the creation of the promise. Any errors thrown in the executor will
 * cause the promise to be rejected. The return value of the executor is always ignored
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 */
export function createPromise<T>(executor: PromiseExecutor<T>, timeout?: number): IPromise<T>  {
    !_promiseCreator && (_promiseCreator = createCachedValue(createNativePromise));

    return fnCall(_promiseCreator.v, this, executor, timeout) as IPromise<T>;
}

/**
 * Returns a single Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations based on the current
 * promise implementation (see {@link setCreatePromiseImpl}), by default the {@link createNativePromise | native}
 * implementation, which executes them __asynchronously__.
 * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
 * and will reject with this first rejection message / error.
 *
 * @group Alias
 * @group Promise
 * @group All
 * @param input - The array of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns
 * <ul>
 * <li> An already resolved `Promise`, if the input passed is empty.
 * <li> A pending `Promise` in all other cases. This returned promise is then resolved/rejected __synchronously__
 * (as soon as no items are pending) when all the promises in the given input have resolved, or if any of the
 * promises reject.
 * </ul>
 */
export function createAllPromise<T extends readonly unknown[] | []>(input: T, timeout?: number): IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]>; }>;

/**
 * Returns a single Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations based on the current
 * promise implementation (see {@link setCreatePromiseImpl}), by default the {@link createNativePromise | native}
 * implementation, which executes them __asynchronously__.
 * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
 * and will reject with this first rejection message / error.
 *
 * @group Alias
 * @group Promise
 * @group All
 * @param input - The iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns
 * <ul>
 * <li> An already resolved `Promise`, if the input passed is empty.
 * <li> A pending `Promise` in all other cases. This returned promise is then resolved/rejected __synchronously__
 * (as soon as no items are pending) when all the promises in the given input have resolved, or if any of the
 * promises reject.
 * </ul>
 */
export function createAllPromise<T>(input: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>[]>;

export function createAllPromise(input: any, timeout?: number): IPromise<any> {
    return _createAllPromise(createPromise)(input, timeout);
}

/**
 * Returns a promise resolved with the given value: if the value is a promise (a native `Promise`, or an object or
 * function with `then()`, `catch()` and `finally()` functions) it is returned unchanged; if it is any other thenable a new
 * promise instance of the current promise implementation (see {@link setCreatePromiseImpl}) follows it, adopting its
 * eventual state; otherwise a new promise instance of the current implementation is fulfilled with the value.
 * If a new instance is returned then any chained operations will execute based on the current promise implementation
 * (eg. `then()`; `finally()`), by default the {@link createNativePromise | native} implementation, which executes them
 * __asynchronously__. While the native implementation is used, a new instance only has `finally()` when the runtime
 * does (ES2018 and later), and the `state` of a new instance that follows a thenable is "resolved" from the start, see
 * {@link createNativeResolvedPromise}.
 *
 * @function
 * @group Alias
 * @group Promise
 * @group Resolved
 * @param value - Optional, the value to be used by this `Promise`, which can also be a `Promise` or a thenable to resolve. When called without a value the promise is resolved with `undefined` (an `IPromise<void>`).
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 */
export const createResolvedPromise: {
    (): IPromise<void>;
    <T>(value: T, timeout?: number): IPromise<AwaitedValue<T>>;
    <T>(value: T | PromiseLike<T>, timeout?: number): IPromise<AwaitedValue<T>>;
} = (/*#__PURE__*/_createResolvedPromise(createPromise));

/**
 * Returns a single Promise instance of the current promise implementation (see {@link setCreatePromiseImpl}) that is
 * already rejected with the given reason.
 * Any chained operations will execute based on the current promise implementation (eg. `catch()`; `finally()`), by
 * default the {@link createNativePromise | native} implementation, which executes them __asynchronously__.
 *
 * @function
 * @group Alias
 * @group Promise
 * @group Rejected
 * @param reason - The rejection reason
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 */
export const createRejectedPromise: <T = never>(reason: any, timeout?: number) => IPromise<T> = (/*#__PURE__*/_createRejectedPromise(createPromise));

/**
 * Returns a single Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations based on the current
 * promise implementation. If the current implementation is synchronous then the chained operations will
 * execute __synchronously__ in the same execution cycle as the final operation pending promises have resolved,
 * or if the input contains no promises. If the current implementation is asynchronous then the chained
 * operations will execute __asynchronously__ using the optional provided timeout value to schedule when the
 * chained items will be executed or if the input contains no promises.
 * It will resolve only after all of the input promises have either resolved or rejected, and will resolve with an array
 * of {@link IPromiseResult } objects that each describe the outcome of each promise.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group AllSettled
 * @param input - An array of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns A pending `Promise` that will resolve to an array of {@link IPromiseResult } objects that each describe the outcome of each promise.
 *
 * @example
 * ```ts
 * const promises = [
 *   createResolvedPromise(1),
 *   createResolvedPromise(2),
 *   createResolvedPromise(3),
 *   createRejectedPromise("error"),
 * ];
 *
 * const results = await createAllSettledPromise(promises);
 *
 * // results is:
 * // [
 * //   { status: "fulfilled", value: 1 },
 * //   { status: "fulfilled", value: 2 },
 * //   { status: "fulfilled", value: 3 },
 * //   { status: "rejected", reason: "error" }
 * // ]
 * ```
 */
export function createAllSettledPromise<T extends readonly unknown[] | []>(input: T, timeout?: number): IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>;

/**
 * Returns a single Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations based on the current
 * promise implementation. If the current implementation is synchronous then the chained operations will
 * execute __synchronously__ in the same execution cycle as the final operation pending promises have resolved,
 * or if the input contains no promises. If the current implementation is asynchronous then the chained
 * operations will execute __asynchronously__ using the optional provided timeout value to schedule when the
 * chained items will be executed or if the input contains no promises.
 * It will resolve only after all of the input promises have either resolved or rejected, and will resolve with an array
 * of {@link IPromiseResult } objects that each describe the outcome of each promise.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group AllSettled
 * @param values - An iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns A pending `Promise` that will resolve to an array of {@link IPromiseResult } objects that each describe the outcome of each promise.
 *
 * @example
 * ```ts
 * const promises = [
 *   createResolvedPromise(1),
 *   createResolvedPromise(2),
 *   createResolvedPromise(3),
 *   createRejectedPromise("error"),
 * ];
 *
 * const results = await createAllSettledPromise(promises);
 *
 * // results is:
 * // [
 * //   { status: "fulfilled", value: 1 },
 * //   { status: "fulfilled", value: 2 },
 * //   { status: "fulfilled", value: 3 },
 * //   { status: "rejected", reason: "error" }
 * // ]
 * ```
 */
export function createAllSettledPromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<IPromiseResult<AwaitedValue<T>>[]>;

export function createAllSettledPromise(input: any, timeout?: number): IPromise<any> {
    !_allSettledCreator && (_allSettledCreator = _createAllSettledPromise(createPromise));
    return _allSettledCreator.v(input, timeout);
}

/**
 * The `createRacePromise` method takes an array of promises as input and returns a single Promise. This returned promise
 * settles with the eventual state of the first promise that settles.
 * @description The `createRacePromise` method is one of the promise concurrency methods. It's useful when you want the first
 * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
 * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
 * the first of these values found in the iterable.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Race
 * @param values - An array of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
 * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise will settle
 * based on the current promise implementation.
 */
export function createRacePromise<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

/**
 * The `createRacePromise` method takes an iterable of promises as input and returns a single Promise. This returned promise
 * settles with the eventual state of the first promise that settles.
 * @description The `createRacePromise` method is one of the promise concurrency methods. It's useful when you want the first
 * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
 * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
 * the first of these values found in the iterable.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Race
 * @param values - An iterable of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
 * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise will settle
 * based on the current promise implementation.
 */
export function createRacePromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

export function createRacePromise(values: any, timeout?: number): IPromise<any> {
    !_raceCreator && (_raceCreator = _createRacePromise(createPromise));
    return _raceCreator.v(values, timeout);
}

/**
 * The `createAnyPromise` method takes an array of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
 * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
 * AggregateError containing an array of rejection reasons.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Any
 * @param values - An array of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns A new Promise that is:
 * - Already rejected, if the iterable passed is empty.
 * - Asynchronously fulfilled, when any of the promises in the given iterable fulfills. The fulfillment value
 * is the fulfillment value of the first promise that was fulfilled.
 * - Asynchronously rejected, when all of the promises in the given iterable reject. The rejection reason is
 * an AggregateError containing an array of rejection reasons in its errors property. The errors are in the
 * order of the promises passed, regardless of completion order. If the iterable passed is non-empty but
 * contains no pending promises, the returned promise is still asynchronously (instead of synchronously)
 * rejected.
 */
export function createAnyPromise<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

/**
 * The `createAnyPromise` method takes an iterable of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
 * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
 * AggregateError containing an array of rejection reasons.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Any
 * @param values - An iterable of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, passed to the current promise implementation (see {@link setCreatePromiseImpl}), the default {@link createNativePromise | native} implementation only uses it in the ES5 build when Native promises are not available.
 * @returns A new Promise that is:
 * - Already rejected, if the iterable passed is empty.
 * - Asynchronously fulfilled, when any of the promises in the given iterable fulfills. The fulfillment value
 * is the fulfillment value of the first promise that was fulfilled.
 * - Asynchronously rejected, when all of the promises in the given iterable reject. The rejection reason is
 * an AggregateError containing an array of rejection reasons in its errors property. The errors are in the
 * order of the promises passed, regardless of completion order. If the iterable passed is non-empty but
 * contains no pending promises, the returned promise is still asynchronously (instead of synchronously)
 * rejected.
 */
export function createAnyPromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

export function createAnyPromise(values: any, timeout?: number): IPromise<any> {
    !_anyCreator && (_anyCreator = _createAnyPromise(createPromise));
    return _anyCreator.v(values, timeout);
}