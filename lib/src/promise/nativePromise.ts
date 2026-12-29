/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { createAsyncPromise } from "./asyncPromise";
import { _createAllPromise, _createAllSettledPromise, _createAnyPromise, _createRacePromise, _createRejectedPromise, _createResolvedPromise } from "./base";
import { IPromise } from "../interfaces/IPromise";
import { ePromiseState, STRING_STATES } from "../internal/state";
import { AwaitedValue, PromiseExecutor } from "../interfaces/types";
import { isFunction, objDefineProp, objHasOwnProperty, throwTypeError, getInst, ICachedValue, createCachedValue, safe, fnCall } from "@nevware21/ts-utils";
import { STR_PROMISE } from "../internal/constants";
import { IPromiseResult } from "../interfaces/IPromiseResult";

/**
 * @internal
 * @ignore
 * Flag to determine if the native Promise class should be used if available, used for testing purposes.
 */
let _useNative: boolean = true;

/**
 * @internal
 * @ignore
 * Cached value for the native Promise class
 */
let _promiseCls: ICachedValue<PromiseConstructor>;

/**
 * @internal
 * @ignore
 * Cached value for the `Promise.all` method
 */
let _allCreator: ICachedValue<(input: any, ...additionalArgs: any[]) => IPromise<any>>;

/**
 * @internal
 * @ignore
 * Cached value for the `Promise.allSettled` method
 */
let _allNativeSettledCreator: ICachedValue<<T extends readonly unknown[] | []>(input: T, timeout?: number) => IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>>;

/**
 * @internal
 * @ignore
 * Cached value for the `Promise.race` method
 */
let _raceNativeCreator: ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>>;

/**
 * @internal
 * @ignore
 * Cached value for the `Promise.any` method
 */
let _anyNativeCreator: ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>>;

/**
 * @internal
 * @ignore
 * Test Hook function to clear the cached values and set whether to use the native Promise class, it only has an
 * effect in the test build (and when the tests are run against the source), in other builds it does nothing.
 * @param useNative - Flag to determine if the native Promise class should be used if available
 */
export function _clearPromiseCache(useNative: boolean) {
//#ifdef TEST
    _useNative = !!useNative;
    _promiseCls = null as any;
    _allCreator = null as any;
    _allNativeSettledCreator = null as any;
    _raceNativeCreator = null as any;
    _anyNativeCreator = null as any;
//#endif
}

/**
 * @internal
 * @ignore
 * Returns the runtime's native Promise class, or null when there is none (or the global Promise is not a function,
 * which can't be used as a class) or the test hook disabled it.
 * The ES2015 build throws a TypeError instead of returning null, as it has no fallback to use without the class. It
 * throws here, before the caller (or this function) caches anything, so a class that is added after the first call (e.g.
 * by a polyfill) is used as if it was there from the start. It also reads the class by its name, as a runtime without a
 * global object (no globalThis, self, window or global) still has it (see also _isNativePromise() in base.ts).
 */
function _getPromiseCls(): PromiseConstructor {
    if (!_promiseCls) {
        let PrmCls = _useNative && safe(getInst<PromiseConstructor>, [STR_PROMISE]).v;

        //#if ES_VERSION < 2015
        _promiseCls = createCachedValue<PromiseConstructor>(isFunction(PrmCls) ? PrmCls : null as any);
        //#else
        // Source that isn't pre-processed has both blocks, where the one above has already set the class
        if (!_promiseCls) {
            PrmCls = PrmCls || (_useNative && safe(() => Promise).v);
            if (!isFunction(PrmCls)) {
                throwTypeError(STR_PROMISE + ": not supported by this runtime");
            }
            _promiseCls = createCachedValue<PromiseConstructor>(PrmCls as PromiseConstructor);
        }
        //#endif
    }

    return _promiseCls.v;
}

/**
 * @internal
 * @ignore
 * Returns the native helper that calls the function of the native Promise class with this name (e.g. `Promise.race`),
 * or the helper that `func` creates when there is no such function.
 * The native function creates its promise with the constructor that it is called with, so it is called with one that
 * returns a promise from createNativePromise, which the native function then settles: as for the native function, the
 * `then` property of the value is read once. Following the native function's promise with another promise would read
 * it again (and use what that read returns, e.g. from a getter), and settle the helper's promise in a later microtask.
 * Only an executor that takes the resolve and reject functions (as the one that the native function passes does) is
 * given a promise from createNativePromise, as only those functions set its `state`: a Promise class from a library
 * (e.g. es6-promise's `Promise.all`) can create its promise with an executor that takes neither, and settle it itself.
 * When the function doesn't create its promise with that constructor (e.g. the functions of the PolyPromise class that
 * the polyfills install as the global Promise, or such a library's function), or throws, its promise (or error) is
 * followed by a new promise.
 * The constructor's `resolve` calls the class's `resolve` function, which is read once before the function is called
 * (as the native function reads it once), so each element is resolved by the class as when the function is called on
 * the class; a `resolve` that isn't a function is passed on, so the native function rejects as it would. Its `reject`
 * calls the class's `reject` function, which a library's function can call (e.g. lie's `Promise.all` rejects an input
 * that isn't an array with it).
 * @param name - The name of the function of the native Promise class
 * @param func - Creates the helper to use when the native Promise class doesn't have the function
 */
/*#__NO_SIDE_EFFECTS__*/
export function _createNativePromiseHelper<F>(name: string, func: () => ICachedValue<F>): ICachedValue<F> {
    let PrmCls = _getPromiseCls();
    if (PrmCls && isFunction((PrmCls as any)[name])) {
        return createCachedValue(function<T extends readonly unknown[] | []>(input: T, timeout?: number) {
            let thePromise: IPromise<any>;

            // Reading the class's functions may also throw (e.g. a getter), which rejects the helper's promise
            let result = safe(() => {
                let resolveFn = PrmCls.resolve;
                let PromiseCtor: any = function (executor: PromiseExecutor<any>) {
                    return executor.length > 1 ? (thePromise = createNativePromise(executor)) : new PrmCls(executor);
                };

                PromiseCtor.resolve = isFunction(resolveFn) ? (value: any) => fnCall(resolveFn, PrmCls, value) : resolveFn;
                PromiseCtor.reject = (reason: any) => PrmCls.reject(reason);

                return fnCall((PrmCls as any)[name], PromiseCtor, input);
            });

            if (thePromise && result.v === thePromise) {
                return thePromise;
            }

            return createNativePromise((resolve, reject) => {
                // The function may also throw a falsy value (e.g. undefined), which is still its error
                "e" in result ? reject(result.e) : result.v.then(resolve, reject);
            });
        } as F);
    }

    return func();
}

/**
 * Creates a Promise instance that when resolved or rejected will execute its pending chained operations using the
 * available native Promise implementation.
 * If runtime does not support native `Promise` class (or no polyfill is available) this function will fallback to using
 * `createAsyncPromise` which will resolve them __asynchronously__ using the optional provided timeout value to
 * schedule when the chained items will be executed. The ES2015 build of this package (which the `es2015`, `es2020`,
 * `es2022` and `esnext` conditions select) doesn't include this fallback, as every ES2015 runtime has a `Promise`
 * class, so a bundle that only creates native promises is smaller: without a `Promise` class it throws a `TypeError`.
 * When the native implementation is used, the `state` of the promise is "resolved" as soon as it is resolved, and it
 * stays "resolved" when the native promise then rejects: when it is resolved with a promise or other thenable that it
 * follows (where the other implementations report "resolving" until the thenable settles) and that rejects, with a
 * value whose `then` property throws when read, or with the promise itself. When the global `Promise` class already
 * reports the state of its promises (e.g. the `PolyPromise` class that the polyfills install on a runtime without a
 * native `Promise`), the promise reports that state instead.
 * @group Alias
 * @group Promise
 * @group Native
 * @param executor - The function to be executed during the creation of the promise. An error thrown by the executor
 * rejects the promise, unless the executor has already resolved or rejected it. The return value of the executor is always ignored
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available.
 */
export function createNativePromise<T>(executor: PromiseExecutor<T>, timeout?: number): IPromise<T> {
    const PrmCls = _getPromiseCls();

    //#if ES_VERSION < 2015
    // Every ES2015 runtime has a Promise class, so the ES2015 build leaves out this fallback, which is most of the size
    // of a bundle that creates one promise: _getPromiseCls() throws there without the class
    if (!PrmCls) {
        // Pass the timeout on, so the chained operations are scheduled as documented
        return createAsyncPromise(executor, timeout);
    }
    //#endif

    // Check the executor here, so a bad one throws synchronously as `new Promise()` does: the native
    // constructor is passed the wrapper below, so it would only reject the promise. The message names
    // the type, as formatting the value would add dumpObj() to every bundle that creates a promise.
    if (!isFunction(executor)) {
        throwTypeError(STR_PROMISE + ": executor is not a function - " + typeof executor);
    }

    let _state = ePromiseState.Pending;

    function _strState() {
        return STRING_STATES[_state];
    }

    let thePromise = new PrmCls<T>((resolve, reject) => {
        function _settleFn(newState: ePromiseState, settle: (value: any) => void) {
            return (value: any) => {
                // Only the first call settles the native promise, so only it sets the state
                _state === ePromiseState.Pending && (_state = newState);
                settle(value);
            };
        }

        let _reject = _settleFn(ePromiseState.Rejected, reject);
        try {
            executor(_settleFn(ePromiseState.Resolved, resolve), _reject);
        } catch (e) {
            // The native constructor would reject the promise, reject it here so its state is set too
            _reject(e);
        }
    }) as IPromise<T>;

    // A Promise class that isn't native (e.g. the PolyPromise class that the polyfills install as the global Promise
    // on a runtime without one) can already report the state of each of its promises as its own property, which is
    // kept. A state property that the promise only inherits (e.g. from its prototype) is replaced
    if (!objHasOwnProperty(thePromise, "state")) {
        objDefineProp(thePromise, "state", {
            get: _strState
        });
    }

    return thePromise;
}

/**
 * Returns a single asynchronous Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations using the {@link createNativePromise | native}
 * environment promise implementation (and its `Promise.all`, when it has one), if the runtime does not provide a native
 * `Promise` then the optional provided timeout value will be used to schedule when the chained items will be executed
 * (only in the ES5 build; the ES2015 build throws a `TypeError`, see {@link createNativePromise}).
 * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
 * and will reject with this first rejection message / error.
 * @group Alias
 * @group Promise
 * @group All
 * @group Native
 * @param input - The array or iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 * @returns A `Promise` that is resolved with an array of the values (an empty array when the input passed is empty)
 * when all the promises in the given input have resolved, or rejected when any of them rejects. For an empty input it
 * is already resolved when it is returned, as the promise of `Promise.all` is, while its chained operations still execute
 * __asynchronously__.
 */
export function createNativeAllPromise<T extends readonly unknown[] | []>(input: T, timeout?: number): IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]>; }>;

/**
 * Returns a single asynchronous Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations using the {@link createNativePromise | native}
 * environment promise implementation (and its `Promise.all`, when it has one), if the runtime does not provide a native
 * `Promise` then the optional provided timeout value will be used to schedule when the chained items will be executed
 * (only in the ES5 build; the ES2015 build throws a `TypeError`, see {@link createNativePromise}).
 * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
 * and will reject with this first rejection message / error.
 * @group Alias
 * @group Promise
 * @group All
 * @group Native
 * @param input - The array or iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 * @returns A `Promise` that is resolved with an array of the values (an empty array when the input passed is empty)
 * when all the promises in the given input have resolved, or rejected when any of them rejects. For an empty input it
 * is already resolved when it is returned, as the promise of `Promise.all` is, while its chained operations still execute
 * __asynchronously__.
 */
export function createNativeAllPromise<T>(input: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>[]>;
export function createNativeAllPromise(input: any, timeout?: number): IPromise<any> {
    !_allCreator && (_allCreator = _createNativePromiseHelper("all", () => createCachedValue(_createAllPromise(createNativePromise))));
    return _allCreator.v(input, timeout);
}

/**
 * Returns a promise resolved with the given value: if the value is a promise (a native `Promise`, or an object or
 * function with `then()`, `catch()` and `finally()` functions) it is returned unchanged; if it is any other thenable a new native
 * promise instance follows it, adopting its eventual state; otherwise a new native promise instance is fulfilled
 * with the value.
 * If a new instance is returned then any chained operations will execute __asynchronously__ (eg. `then()`; `finally()`),
 * if the runtime does not provide a native `Promise` the optional timeout value is used to schedule when they will be
 * executed (only in the ES5 build; the ES2015 build throws a `TypeError`, see {@link createNativePromise}).
 * A new native promise instance only has `finally()` when the runtime does (ES2018 and later).
 * The `state` of a new native promise instance that follows a thenable is "resolved" from the start, where the other
 * implementations report "resolving" until the thenable settles, so it stays "resolved" if that thenable rejects (or
 * reading its `then` property throws).
 *
 * @function
 * @group Alias
 * @group Promise
 * @group Resolved
 * @group Native
 * @param value - Optional, the value to be used by this `Promise`, which can also be a `Promise` or a thenable to resolve. When called without a value the promise is resolved with `undefined` (an `IPromise<void>`).
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 */
export const createNativeResolvedPromise: {
    (): IPromise<void>;
    <T>(value: T, timeout?: number): IPromise<AwaitedValue<T>>;
    <T>(value: T | PromiseLike<T>, timeout?: number): IPromise<AwaitedValue<T>>;
} = (/*#__PURE__*/_createResolvedPromise(createNativePromise));

/**
 * Returns a single asynchronous Promise instance that is already rejected with the given reason.
 * Any chained operations will execute __asynchronously__ (eg. `catch()`; `finally()`), if the runtime does not
 * provide a native `Promise` the optional timeout value is used to schedule when they will be executed
 * (only in the ES5 build; the ES2015 build throws a `TypeError`, see {@link createNativePromise}).
 *
 * @function
 * @group Alias
 * @group Promise
 * @group Rejected
 * @group Native
 * @param reason - The rejection reason
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 */
export const createNativeRejectedPromise: <T = never>(reason: any, timeout?: number) => IPromise<T> = (/*#__PURE__*/_createRejectedPromise(createNativePromise));

/**
 * Returns a single asynchronous Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations using {@link createNativePromise | native}
 * environment promise implementation, if the runtime does not provide any native then the optional provided
 * timeout value will be used to schedule when the chained items will be executed or if the input contains no promises
 * (only in the ES5 build; the ES2015 build throws a `TypeError`, see {@link createNativePromise}).
 * It will resolve only after all of the input promises have either resolved or rejected, and will resolve with an array
 * of {@link IPromiseResult } objects that each describe the outcome of each promise.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group AllSettled
 * @group Native
 * @param input - An array of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 * @returns A `Promise` that will resolve to an array of {@link IPromiseResult } objects that each describe the outcome of each promise.
 * For an empty input it is already resolved when it is returned, as the promise of `Promise.allSettled` is.
 *
 * @example
 * ```ts
 * const promises = [
 *   createNativeResolvedPromise(1),
 *   createNativeResolvedPromise(2),
 *   createNativeResolvedPromise(3),
 *   createNativeRejectedPromise("error"),
 * ];
 *
 * const results = await createNativeAllSettledPromise(promises);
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
export function createNativeAllSettledPromise<T extends readonly unknown[] | []>(input: T, timeout?: number): IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>;

/**
 * Returns a single asynchronous Promise instance that resolves to an array of the results from the input promises.
 * This returned promise will resolve and execute its pending chained operations using {@link createNativePromise | native}
 * environment promise implementation, if the runtime does not provide any native then the optional provided
 * timeout value will be used to schedule when the chained items will be executed or if the input contains no promises
 * (only in the ES5 build; the ES2015 build throws a `TypeError`, see {@link createNativePromise}).
 * It will resolve only after all of the input promises have either resolved or rejected, and will resolve with an array
 * of {@link IPromiseResult } objects that each describe the outcome of each promise.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group AllSettled
 * @group Native
 * @param values - An iterable of promises and / or values to wait to be resolved / rejected before resolving or rejecting the new promise
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 * @returns A `Promise` that will resolve to an array of {@link IPromiseResult } objects that each describe the outcome of each promise.
 * For an empty input it is already resolved when it is returned, as the promise of `Promise.allSettled` is.
 *
 * @example
 * ```ts
 * const promises = [
 *   createNativeResolvedPromise(1),
 *   createNativeResolvedPromise(2),
 *   createNativeResolvedPromise(3),
 *   createNativeRejectedPromise("error"),
 * ];
 *
 * const results = await createNativeAllSettledPromise(promises);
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
export function createNativeAllSettledPromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<IPromiseResult<AwaitedValue<T>>[]>;

export function createNativeAllSettledPromise(input: any, timeout?: number): IPromise<any> {
    !_allNativeSettledCreator && (_allNativeSettledCreator = _createNativePromiseHelper("allSettled", () => _createAllSettledPromise(createNativePromise)));
    return _allNativeSettledCreator.v(input, timeout);
}

/**
 * The `createNativeRacePromise` method takes an array of promises as input and returns a single Promise. This returned promise
 * settles with the eventual state of the first promise that settles.
 * @description The `createNativeRacePromise` method is one of the promise concurrency methods. It's useful when you want the first
 * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
 * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
 * the first of these values found in the iterable.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Race
 * @group Native
 * @param values - An array of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
 * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise will settle
 * asynchronously.
 */
export function createNativeRacePromise<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

/**
 * The `createNativeRacePromise` method takes an iterable of promises as input and returns a single Promise. This returned promise
 * settles with the eventual state of the first promise that settles.
 * @description The `createNativeRacePromise` method is one of the promise concurrency methods. It's useful when you want the first
 * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
 * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
 * the first of these values found in the iterable.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Race
 * @group Native
 * @param values - An iterable of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
 * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
 * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise will settle
 * asynchronously.
 */
export function createNativeRacePromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

export function createNativeRacePromise(values: any, timeout?: number): IPromise<any> {
    !_raceNativeCreator && (_raceNativeCreator = _createNativePromiseHelper("race", () => _createRacePromise(createNativePromise)));
    return _raceNativeCreator.v(values, timeout);
}

/**
 * The `createNativeAnyPromise` method takes an array of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
 * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
 * AggregateError containing an array of rejection reasons.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Any
 * @group Native
 * @param values - An array of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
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
export function createNativeAnyPromise<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

/**
 * The `createNativeAnyPromise` method takes an iterable of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
 * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
 * AggregateError containing an array of rejection reasons.
 * @since 0.5.0
 * @group Alias
 * @group Promise
 * @group Any
 * @group Native
 * @param values - An iterable of promises and / or values.
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero, only used by the ES5 build when Native promises are not available (see {@link createNativePromise}).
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
export function createNativeAnyPromise<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

export function createNativeAnyPromise(values: any, timeout?: number): IPromise<any> {
    !_anyNativeCreator && (_anyNativeCreator = _createNativePromiseHelper("any", () => _createAnyPromise(createNativePromise)));
    return _anyNativeCreator.v(values, timeout);
}
