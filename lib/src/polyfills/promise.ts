/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { getKnownSymbol, objDefineProp, WellKnownSymbols } from "@nevware21/ts-utils";
import { createAsyncAllPromise, createAsyncAllSettledPromise, createAsyncAnyPromise, createAsyncPromise, createAsyncRacePromise, createAsyncRejectedPromise, createAsyncResolvedPromise } from "../promise/asyncPromise";
import { IPromise } from "../interfaces/IPromise";
import { AwaitedValue, PromiseExecutor } from "../interfaces/types";
import { PROMISE_WRAPPER } from "../internal/constants";

const toStringTagSymbol: symbol = getKnownSymbol(WellKnownSymbols.toStringTag) as typeof Symbol.toStringTag;

/**
 * The PolyPromiseConstructor interface represents the constructor for the polyfill Promise object.
 * @since 0.5.0
 * @group Polyfill
 */
export interface PolyPromiseConstructor {
    /**
     * Creates a new Promise.
     * @constructor
     * @param executor - A callback used to initialize the promise. This callback is passed two arguments:
     * a resolve callback used to resolve the promise with a value or the result of another promise,
     * and a reject callback used to reject the promise with a provided reason or error.
     */
    new <T>(executor: PromiseExecutor<T>): IPromise<T>;

    /**
     * Returns a single asynchronous Promise instance that resolves to an array of the results from the input promises,
     * this is the `createAsyncAllPromise` function, see it for the parameters and the result.
     * This returned promise will resolve and execute its pending chained operations __asynchronously__ using the optional
     * provided timeout value to schedule when the chained items will be executed, or if the input contains no promises.
     * It rejects immediately upon any of the input promises rejected or non-promises throwing an error,
     * and will reject with this first rejection message / error. An array literal (a tuple) resolves to a tuple of the
     * awaited type of each element, and any other array or iterable to an array of the awaited element type.
     * It is declared with the type of `createAsyncAllPromise`, so a declaration file that a project emits
     * refers to it as `typeof createAsyncAllPromise`: TypeScript 4.4 to 4.9 can emit a copy of the overloads of a method
     * that doesn't compile.
     * @group Polyfill
     */
    all: typeof createAsyncAllPromise;

    /**
     * The `PolyPromise.race` method takes an array of promises as input and returns a single Promise. This returned promise
     * settles with the eventual state of the first promise that settles.
     * @description The `PolyPromise.race` method is one of the promise concurrency methods. It's useful when you want the first
     * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
     * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
     * the first of these values found in the iterable.
     * @since 0.5.0
     * @group Polyfill
     * @param values - An array of promises and / or values.
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
     * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
     * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
     * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise is still
     * asynchronously settled.
     */
    race<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

    /**
     * The `PolyPromise.race` method takes an iterable of promises as input and returns a single Promise. This returned promise
     * settles with the eventual state of the first promise that settles.
     * @description The `PolyPromise.race` method is one of the promise concurrency methods. It's useful when you want the first
     * async task to complete, but do not care about its eventual state (i.e. it can either succeed or fail).
     * If the iterable contains one or more non-promise values and/or an already settled promise, then Promise.race() will settle to
     * the first of these values found in the iterable.
     * @since 0.5.0
     * @group Polyfill
     * @param values - An iterable of promises and / or values.
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
     * @returns A Promise that settles with the eventual state of the first promise in the iterable to settle. In other words, it fulfills if the
     * first promise to settle is fulfilled, and rejects if the first promise to settle is rejected. The returned promise remains pending forever
     * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises, the returned promise is still
     * asynchronously settled.
     */
    race<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

    /**
     * The `PolyPromise.any` method takes an array of promises as input and returns a single Promise.
     * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
     * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
     * AggregateError containing an array of rejection reasons.
     * @since 0.5.0
     * @group Polyfill
     * @param values - An array of promises and / or values.
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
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
    any<T extends readonly unknown[] | []>(values: T, timeout?: number): IPromise<AwaitedValue<T[number]>>;

    /**
     * The `PolyPromise.any` method takes an iterable of promises as input and returns a single Promise.
     * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment value.
     * It rejects when all of the input's promises reject (including when an empty iterable is passed), with an
     * AggregateError containing an array of rejection reasons.
     * @since 0.5.0
     * @group Polyfill
     * @param values - An iterable of promises and / or values.
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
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
    any<T>(values: Iterable<T | PromiseLike<T>>, timeout?: number): IPromise<AwaitedValue<T>>;

    /**
     * Returns a single asynchronous Promise instance that is already rejected with the given reason.
     * Any chained operations will execute __asynchronously__ using the optional timeout value to schedule
     * when the chained items will be executed. (eg. `catch()`; `finally()`).
     * @group Polyfill
     * @param reason - The rejection reason
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
     * @returns A rejected promise.
     */
    reject<T = never>(reason?: any, timeout?: number): IPromise<T>;

    /**
     * Returns a single asynchronous Promise instance that is already resolved with `undefined`. Any chained
     * operations will execute __asynchronously__ (eg. `then()`; `finally()`).
     * @group Polyfill
     * @returns A promise resolved with `undefined`.
     */
    resolve(): IPromise<void>;

    /**
     * Returns a promise resolved with the given value: if the value is a promise (a native `Promise`, or an object or
     * function with `then()`, `catch()` and `finally()` functions) it is returned unchanged; if it is any other thenable a new asynchronous
     * promise instance follows it, adopting its eventual state; otherwise a new asynchronous promise instance is fulfilled
     * with the value.
     * If a new instance is returned then any chained operations will execute __asynchronously__ using the optional
     * timeout value to schedule when the chained items will be executed.(eg. `then()`; `finally()`).
     * @group Polyfill
     * @param value - The value to be used by this `Promise`. Can also be a `Promise` or a thenable to resolve.
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
     * @returns A resolved promise.
     */
    resolve<T>(value: T, timeout?: number): IPromise<AwaitedValue<T>>;

    /**
     * Returns a promise resolved with the given value: if the value is a promise (a native `Promise`, or an object or
     * function with `then()`, `catch()` and `finally()` functions) it is returned unchanged; if it is any other thenable a new asynchronous
     * promise instance follows it, adopting its eventual state; otherwise a new asynchronous promise instance is fulfilled
     * with the value.
     * If a new instance is returned then any chained operations will execute __asynchronously__ using the optional
     * timeout value to schedule when the chained items will be executed.(eg. `then()`; `finally()`).
     * @group Polyfill
     * @param value - The value to be used by this `Promise`. Can also be a `Promise` or a thenable to resolve.
     * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
     * @returns A resolved promise.
     */
    resolve<T>(value: T | PromiseLike<T>, timeout?: number): IPromise<AwaitedValue<T>>;

    /**
     * Returns a single Promise instance that resolves to an array of the results from the input promises,
     * this is the `createAsyncAllSettledPromise` function, see it for the parameters and the result.
     * This returned promise will resolve and execute its pending chained operations based on the
     * {@link createAsyncPromise | Asynchronous} promise implementation. Any chained operations will execute
     * __asynchronously__  when the final operation pending promises have resolved, or if the input contains
     * no promises. It will resolve only after all of the input promises have either resolved or rejected,
     * and will resolve with an array of {@link IPromiseResult } objects that each describe the outcome of
     * each promise. An array literal (a tuple) resolves to a tuple of results.
     * It is declared with the type of `createAsyncAllSettledPromise`, so a declaration file that a project emits
     * refers to it as `typeof createAsyncAllSettledPromise`: TypeScript 4.4 to 4.9 can emit a copy of the overloads of
     * a method that doesn't compile.
     * @since 0.5.0
     * @group Polyfill
     */
    allSettled: typeof createAsyncAllSettledPromise;
}

/**
 * A full polyfill for the Promise class.
 * Represents the completion of an asynchronous operation, and its resulting value.
 * @class PolyPromise
 * @description The `PolyPromise` class is a polyfill for the native Promise class. It provides a way to work with asynchronous operations in a more manageable way.
 * @since 0.5.0
 * @group Polyfill
 * @group Promise
 */
export let PolyPromise = (/*#__PURE__*/(function () {
    /**
     * Creates a new Promise.
     * @constructor
     * @param executor - A callback used to initialize the promise. This callback is passed two arguments:
     * a resolve callback used to resolve the promise with a value or the result of another promise,
     * and a reject callback used to reject the promise with a provided reason or error.
     */
    function PolyPromiseImpl<T>(executor: PromiseExecutor<T>) {
        this._$ = createAsyncPromise(executor);

        // Identify this instance as the wrapper of the wrapped promise, so that resolving the wrapped promise
        // with this instance (directly or via a thenable) is detected as a chaining cycle (Promises/A+ 2.3.1)
        objDefineProp(this._$, PROMISE_WRAPPER, {
            value: this
        });
        if (toStringTagSymbol) {
            this[toStringTagSymbol] = "Promise";
        }
        // Re-Expose the state of the underlying promise. It is configurable, as the createNativePromise of an older
        // version of this package (e.g. one that another library bundles) redefines the state of each promise it
        // creates with the global Promise class, which is this class once the polyfills install it
        objDefineProp(this, "state", {
            configurable: true,
            get: function() {
                return this._$.state;
            }
        });
    }

    /**
     */
    PolyPromiseImpl.all = createAsyncAllPromise;
    PolyPromiseImpl.race = createAsyncRacePromise;
    PolyPromiseImpl.any = createAsyncAnyPromise;
    PolyPromiseImpl.reject = createAsyncRejectedPromise;
    PolyPromiseImpl.resolve = createAsyncResolvedPromise;
    PolyPromiseImpl.allSettled = createAsyncAllSettledPromise;
    let theProto = PolyPromiseImpl.prototype;
    theProto.then = function (onResolved: any, onRejected: any) {
        return this._$.then(onResolved, onRejected);
    };
    theProto.catch = function (onRejected: any) {
        return this._$.catch(onRejected);
    };
    theProto.finally = function (onfinally: any) {
        return this._$.finally(onfinally);
    };
    return PolyPromiseImpl as unknown as PolyPromiseConstructor;
}()));