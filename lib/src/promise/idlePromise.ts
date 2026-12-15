/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { ICachedValue, isNumber, scheduleIdleCallback } from "@nevware21/ts-utils";
import { _createAllPromise, _createAllSettledPromise, _createAnyPromise, _createPromise, _createRacePromise, _createRejectedPromise, _createResolvedPromise } from "./base";
import { IPromise } from "../interfaces/IPromise";
import { AwaitedValue, PromiseExecutor } from "../interfaces/types";
import { IPromiseResult } from "../interfaces/IPromiseResult";
import { _pureAssign } from "../internal/treeshake_helpers";
import { _normalizeTimeoutValue } from "../internal/timeout_helpers";
import { PromisePendingFn, syncItemProcessor } from "./itemProcessor";

let _defaultIdleTimeout: number | undefined;

let _allIdleSettledCreator: ICachedValue<<T extends readonly unknown[] | []>(input: T, timeout?: number) => IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>>;
let _raceIdleCreator: ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>>;
let _anyIdleCreator: ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>>;

/**
 * Sets the global default idle timeout / deadline to use when no timeout is passed during promise creation.
 * @param idleDeadline - Specifies the time in milliseconds to use as the idle timeout / deadline by when any
 * outstanding chained items should be executed.
 * @group Idle
 */
export function setDefaultIdlePromiseTimeout(idleDeadline?: number | undefined) {
    _defaultIdleTimeout = idleDeadline;
}

/**
 * @deprecated Use `setDefaultIdlePromiseTimeout` instead
 * Sets the global default idle timeout / deadline to use when no timeout is passed during promise creation.
 * @param idleDeadline - Specifies the time in milliseconds to use as the idle timeout / deadline by when any
 * outstanding chained items should be executed.
 *
 * @function
 * @group Idle
 */
export const setDefaultIdleTimeout = (/*#__PURE__*/_pureAssign(setDefaultIdlePromiseTimeout));

/**
 * Creates an idle Promise instance that when resolved or rejected will execute its pending chained operations
 * __asynchronously__ using the `requestIdleCallback` API (if available) with the optional provided timeout value to
 * schedule when the chained items will be executed. When `requestIdleCallback` is not available this becomes the same as
 * `createAsyncPromise` which uses `setTimeout` to schedule executions.
 * @group Idle
 * @group Promise
 * @param executor - The function to be executed during the creation of the promise. Any errors thrown in the executor will
 * cause the promise to be rejected. The return value of the executor is always ignored
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 */
export function createIdlePromise<T>(executor: PromiseExecutor<T>, timeout?: number): IPromise<T>  {
    let options: any;
    let theTimeout = _normalizeTimeoutValue(timeout, _defaultIdleTimeout);
    if (isNumber(theTimeout) && theTimeout >= 0) {
        options = {
            timeout: theTimeout
        };
    }

    let processor = (pending: PromisePendingFn[]) => {
        scheduleIdleCallback((deadline: IdleDeadline) => {
            syncItemProcessor(pending);
        }, options);
    };

    return _createPromise(createIdlePromise, processor, executor, theTimeout);
}

/**
 * Returns an idle Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations __asynchronously__
 * using the `requestIdleCallback` API (if available) with the optional provided timeout value to
 * schedule when the chained items will be executed.
 * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
 * and will reject with this first rejection message / error.
 * When resolved or rejected any additional chained operations will execute __asynchronously__ using
 * the `requestIdleCallback` API (if available) with the optional provided timeout value to schedule
 * when the chained items will be executed. (eg. `then()`; `catch()`; `finally()`).
 *
 * @group Idle
 * @group Promise
 * @group All
 * @param input - The array of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 * @returns
 * <ul>
 * <li> An already resolved `Promise`, if the input passed is empty.
 * <li> A pending `Promise` in all other cases. This returned promise is then resolved/rejected __synchronously__
 * (as soon as no items are pending) when all the promises in the given input have resolved, or if any of the
 * promises reject.
 * </ul>
 */
export function createIdleAllPromise<T extends readonly unknown[] | []>(input: T, timeout?: number): IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]>; }>;

/**
 * Returns an idle Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations __asynchronously__
 * using the `requestIdleCallback` API (if available) with the optional provided timeout value to
 * schedule when the chained items will be executed.
 * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
 * and will reject with this first rejection message / error.
 * When resolved or rejected any additional chained operations will execute __asynchronously__ using
 * the `requestIdleCallback` API (if available) with the optional provided timeout value to schedule
 * when the chained items will be executed. (eg. `then()`; `catch()`; `finally()`).
 *
 * @group Idle
 * @group Promise
 * @group All
 * @param input - The iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 * @returns
 * <ul>
 * <li> An already resolved `Promise`, if the input passed is empty.
 * <li> A pending `Promise` in all other cases. This returned promise is then resolved/rejected __synchronously__
 * (as soon as no items are pending) when all the promises in the given input have resolved, or if any of the
 * promises reject.
 * </ul>
 */
export function createIdleAllPromise<T>(input: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>[]>;

export function createIdleAllPromise(input: any, timeout?: number): IPromise<any> {
    return _createAllPromise(createIdlePromise)(input, timeout);
}

/**
 * Returns a promise resolved with the given value: if the value is a promise (a native `Promise`, or an object or
 * function with `then()`, `catch()` and `finally()` functions) it is returned unchanged; if it is any other thenable a new idle
 * promise instance follows it, adopting its eventual state; otherwise a new idle promise instance is fulfilled
 * with the value.
 * If a new instance is returned then any chained operations will execute __asynchronously__ using the
 * `requestIdleCallback` API (if available) with the optional provided timeout value to schedule when
 * the chained items will be executed. (eg. `then()`; `finally()`).
 *
 * @function
 * @group Idle
 * @group Promise
 * @group Resolved
 * @param value - Optional, the value to be used by this `Promise`, which can also be a `Promise` or a thenable to resolve. When called without a value the promise is resolved with `undefined` (an `IPromise<void>`).
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 */
export const createIdleResolvedPromise: {
    (): IPromise<void>;
    <T>(value: T, timeout?: number): IPromise<AwaitedValue<T>>;
    <T>(value: T | PromiseLike<T>, timeout?: number): IPromise<AwaitedValue<T>>;
} = (/*#__PURE__*/_createResolvedPromise(createIdlePromise));

/**
 * Returns an idle Promise instance that is already rejected with the given reason.
 * Any chained operations will execute __asynchronously__ using the `requestIdleCallback` API
 * (if available) with the optional provided timeout value to schedule when the chained items will
 * be executed. (eg. `catch()`; `finally()`).
 *
 * @function
 * @group Idle
 * @group Promise
 * @group Rejected
 * @param reason - The rejection reason
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 */
export const createIdleRejectedPromise: <T = never>(reason: any, timeout?: number) => IPromise<T> = (/*#__PURE__*/_createRejectedPromise(createIdlePromise));

/**
 * Returns a single Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations based on the
 * {@link createIdlePromise | idle} promise implementation. Any chained operations will execute
 * __asynchronously__ when the environment is idle as the final operation pending promises have resolved,
 * or if the input contains no promises. It will resolve only after all of the input promises have either
 * resolved or rejected, and will resolve with an array of {@link IPromiseResult } objects that each describe
 * the outcome of each promise.
 * @since 0.5.0
 * @group Idle
 * @group Promise
 * @group AllSettled
 * @param input - An array of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 * @returns A pending `Promise` that will resolve to an array of {@link IPromiseResult } objects that each describe the outcome of each promise.
 *
 * @example
 * ```ts
 * const promises = [
 *   createIdleResolvedPromise(1),
 *   createIdleResolvedPromise(2),
 *   createIdleResolvedPromise(3),
 *   createIdleRejectedPromise("error"),
 * ];
 *
 * const results = await createIdleAllSettledPromise(promises);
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
export function createIdleAllSettledPromise<T extends readonly unknown[] | []>(input: T, timeout?: number): IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>;

/**
 * Returns a single Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations based on the
 * {@link createIdlePromise | idle} promise implementation. Any chained operations will execute
 * __asynchronously__ when the environment is idle as the final operation pending promises have resolved,
 * or if the input contains no promises. It will resolve only after all of the input promises have either
 * resolved or rejected, and will resolve with an array of {@link IPromiseResult } objects that each describe
 * the outcome of each promise.
 * @since 0.5.0
 * @group Idle
 * @group Promise
 * @group AllSettled
 * @param values - An iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 * @returns A pending `Promise` that will resolve to an array of {@link IPromiseResult } objects that each describe the outcome of each promise.
 *
 * @example
 * ```ts
 * const promises = [
 *   createIdleResolvedPromise(1),
 *   createIdleResolvedPromise(2),
 *   createIdleResolvedPromise(3),
 *   createIdleRejectedPromise("error"),
 * ];
 *
 * const results = await createIdleAllSettledPromise(promises);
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
export function createIdleAllSettledPromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<IPromiseResult<AwaitedValue<T>>[]>;

export function createIdleAllSettledPromise(input: any, timeout?: number): IPromise<any> {
    !_allIdleSettledCreator && (_allIdleSettledCreator = _createAllSettledPromise(createIdlePromise));
    return _allIdleSettledCreator.v(input, timeout);
}

/**
 * The `createIdleRacePromise` method takes an array of promises as input and returns a single Promise. This returned promise
 * settles with the eventual state of the first promise that settles.
 * @description The `createIdleRacePromise` method is one of the promise concurrency methods. It's useful when you want the first
 * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
 * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
 * the first of these values found in the iterable.
 * @since 0.5.0
 * @group Idle
 * @group Promise
 * @group Race
 * @param values - An array of promises and / or values.
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
 * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise will settle
 * asynchronously when the system detects that the runtime is idle.
 */
export function createIdleRacePromise<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

/**
 * The `createIdleRacePromise` method takes an iterable of promises as input and returns a single Promise. This returned promise
 * settles with the eventual state of the first promise that settles.
 * @description The `createIdleRacePromise` method is one of the promise concurrency methods. It's useful when you want the first
 * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
 * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
 * the first of these values found in the iterable.
 * @since 0.5.0
 * @group Idle
 * @group Promise
 * @group Race
 * @param values - An iterable of promises and / or values.
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
 * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
 * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise will settle
 * asynchronously when the system detects that the runtime is idle.
 */
export function createIdleRacePromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

export function createIdleRacePromise(values: any, timeout?: number): IPromise<any> {
    !_raceIdleCreator && (_raceIdleCreator = _createRacePromise(createIdlePromise));
    return _raceIdleCreator.v(values, timeout);
}

/**
 * The `createIdleAnyPromise` method takes an array of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
 * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
 * AggregateError containing an array of rejection reasons.
 * @since 0.5.0
 * @group Idle
 * @group Promise
 * @group Any
 * @param values - An array of promises and / or values.
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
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
export function createIdleAnyPromise<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

/**
 * The `createIdleAnyPromise` method takes an iterable of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
 * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
 * AggregateError containing an array of rejection reasons.
 * @since 0.5.0
 * @group Idle
 * @group Promise
 * @group Any
 * @param values - An iterable of promises and / or values.
 * @param timeout - Optional deadline timeout to wait before processing the items, defaults to the value set with
 * {@link setDefaultIdlePromiseTimeout} (no deadline when none is set). If the number of milliseconds represented by this
 * parameter has elapsed and the callback has not already been called, then a task to execute the callback is queued in the
 * event loop (even if doing so risks causing a negative performance impact). timeout must be zero or a positive value or
 * it is ignored.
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
export function createIdleAnyPromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

export function createIdleAnyPromise(values: any, timeout?: number): IPromise<any> {
    !_anyIdleCreator && (_anyIdleCreator = _createAnyPromise(createIdlePromise));
    return _anyIdleCreator.v(values, timeout);
}
