/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { fnCall, isFunction } from "@nevware21/ts-utils";
import { AwaitResponse } from "../interfaces/await-response";
import { IPromise } from "../interfaces/IPromise";
import { FinallyPromiseHandler, RejectedPromiseHandler, ResolvedPromiseHandler } from "../interfaces/types";
import { REJECTED } from "../internal/constants";
import { _getAwaitPromise } from "./follow";

/**
 * Helper to coallesce the promise resolved / reject into a single callback to simplify error handling.
 *
 * The value is waited for as {@link doAwait} waits for it: as with `await`, its `then` property is read once, a primitive
 * value is never a thenable, and any other thenable (e.g. an object with only a `then()` function) is waited for too,
 * using only the first call of its callbacks. An error from reading the `then` property, or that the `then()` of a
 * thenable that isn't a promise throws before calling a callback, is passed to the callback as a rejection.
 * @group Await Helper
 * @param value - The value or promise like value to wait
 * @param cb - The callback function to call with the resulting value, if the value is not a
 * promise like value then the callback is called synchronously, if the value is a promise then
 * the callback will be called once the promise completes the resulting value will be passed as an
 * IAwaitResponse instance, it will be called whether any promise resolves or rejects.
 * @returns The value returned by the `cb` callback function, if the value is a promise then the return value
 * of the callback will be returned as a promise whether the callback returns a promise or not.
 * @example
 * ```ts
 * let promise = createPromise<number>((resolve, reject) => {
 *     resolve(42);
 * });
 *
 * // Handle via doAwaitResponse
 * doAwaitResponse(promise, (value) => {
 *     if (!value.rejected) {
 *          // Do something with the value
 *     } else {
 *         // Do something with the reason
 *     }
 * });
 *
 * // It can also handle the raw value, so you could process the result of either a
 * // synchrounous return of the value or a Promise
 * doAwaitResponse(42, (value) => {
 *     if (!value.rejected) {
 *         // Do something with the value
 *     } else {
 *        // This will never be true as the value is not a promise
 *     }
 * });
 * ```
 */
export function doAwaitResponse<T, TResult1 = T, TResult2 = never>(value: T | IPromise<T> | PromiseLike<T>, cb: (response: AwaitResponse<T | TResult1>) => T | TResult1 | TResult2 | IPromise<T | TResult1 | TResult2> | PromiseLike<T | TResult1 | TResult2>): T | TResult1 | TResult2 | IPromise<T | TResult1 | TResult2>;

/**
 * Helper to coallesce the promise resolved / reject into a single callback to simplify error handling.
 *
 * The value is waited for as {@link doAwait} waits for it: as with `await`, its `then` property is read once, a primitive
 * value is never a thenable, and any other thenable (e.g. an object with only a `then()` function) is waited for too,
 * using only the first call of its callbacks. An error from reading the `then` property, or that the `then()` of a
 * thenable that isn't a promise throws before calling a callback, is passed to the callback as a rejection.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param cb - The callback function to call with the resulting value, if the value is not a
 * promise like value then the callback is called synchronously, if the value is a promise then
 * the callback will be called once the promise completes the resulting value will be passed as an
 * IAwaitResponse instance, it will be called whether any promise resolves or rejects.
 * @returns The value returned by the `cb` callback function, if the value is a promise then the return value
 * of the callback will be returned as a promise whether the callback returns a promise or not.
 * @example
 * ```ts
 * let promise = createPromise<number>((resolve, reject) => {
 *     resolve(42);
 * });
 *
 * // Handle via doAwaitResponse
 * doAwaitResponse(promise, (value) => {
 *     if (!value.rejected) {
 *          // Do something with the value
 *     } else {
 *         // Do something with the reason
 *     }
 * });
 *
 * // It can also handle the raw value, so you could process the result of either a
 * // synchrounous return of the value or a Promise
 * doAwaitResponse(42, (value) => {
 *     if (!value.rejected) {
 *         // Do something with the value
 *     } else {
 *        // This will never be true as the value is not a promise
 *     }
 * });
 * ```
 */
export function doAwaitResponse<T, TResult1 = T, TResult2 = never>(value: T | PromiseLike<T>, cb: (response: AwaitResponse<T | TResult1>) => T | TResult1 | TResult2 | PromiseLike<T | TResult1 | TResult2>): T | TResult1 | TResult2 | PromiseLike<T | TResult1 | TResult2>;

/**
 * Helper to coallesce the promise resolved / reject into a single callback to simplify error handling.
 *
 * The value is waited for as {@link doAwait} waits for it: as with `await`, its `then` property is read once, a primitive
 * value is never a thenable, and any other thenable (e.g. an object with only a `then()` function) is waited for too,
 * using only the first call of its callbacks. An error from reading the `then` property, or that the `then()` of a
 * thenable that isn't a promise throws before calling a callback, is passed to the callback as a rejection.
 * @group Await Helper
 * @param value - The value or promise like value to wait to be resolved or rejected.
 * @param cb - The callback function to call with the resulting value, if the value is not a
 * promise like value then the callback is called synchronously, if the value is a promise then
 * the callback will be called once the promise completes the resulting value will be passed as an
 * IAwaitResponse instance, it will be called whether any promise resolves or rejects.
 * @returns The value returned by the `cb` callback function, if the value is a promise then the return value
 * of the callback will be returned as a promise whether the callback returns a promise or not.
 * @example
 * ```ts
 * let promise = createPromise<number>((resolve, reject) => {
 *     resolve(42);
 * });
 *
 * // Handle via doAwaitResponse
 * doAwaitResponse(promise, (value) => {
 *     if (!value.rejected) {
 *          // Do something with the value
 *     } else {
 *         // Do something with the reason
 *     }
 * });
 *
 * // It can also handle the raw value, so you could process the result of either a
 * // synchrounous return of the value or a Promise
 * doAwaitResponse(42, (value) => {
 *     if (!value.rejected) {
 *         // Do something with the value
 *     } else {
 *        // This will never be true as the value is not a promise
 *     }
 * });
 * ```
 */
export function doAwaitResponse<T, TResult1 = T, TResult2 = never>(value: T | IPromise<T>, cb: (response: AwaitResponse<T | TResult1>) => T | TResult1 | TResult2 | IPromise<T | TResult1 | TResult2>): T | TResult1 | TResult2 | IPromise<T | TResult1 | TResult2> {
    return doAwait(value as T, (value) => {
        return cb ? cb({
            status: "fulfilled",
            rejected: false,
            value: value
        }) : value;
    },
    (reason) => {
        return cb ? cb({
            status: REJECTED,
            rejected: true,
            reason: reason
        }) : reason;
    });
}

/**
 * Wait for the promise to resolve or reject, if resolved the callback function will be called with it's value and if
 * rejected the rejectFn will be called with the reason. If the passed value is not a promise or another thenable the
 * callback will be called synchronously with the value.
 *
 * As with `await`, the `then` property of the value is read once to check whether it is a thenable, and a primitive
 * value never is one, even when its prototype has a `then()` function. An error from reading it is passed to the
 * rejectFn, as for `await`. A promise (a native promise, or an object or function with `then()` and `catch()` functions,
 * such as the promise of another library) is waited for with its own `then()`, so the result is the promise that it
 * returns. Any other thenable (e.g. an object with only a `then()` function) is also waited for with its own `then()`:
 * only the first call of its callbacks is used, and an error that its `then()` throws before calling either is passed to
 * the rejectFn, as for `await`. The result is the promise that its `then()` returns, when that is a promise and it didn't
 * call a callback before returning, otherwise a new promise, which also waits for a promise that the thenable resolves
 * with, as `await` does.
 * The ES5 build of this package creates a sync promise for that, and the ES2015 build one with `createPromise`, so in the
 * ES2015 build the finallyFn and the callbacks added to it are called later (by default in a microtask), as after `await`.
 *
 * With a finallyFn, when the result is a promise or another thenable, the promise that {@link doFinally} returns for it is
 * returned. As for the `finally()` of a promise, it settles once the finallyFn has finished, including a promise that the
 * finallyFn returns, and it rejects when the finallyFn throws, or when the promise that the finallyFn returns rejects. A
 * result that isn't a promise or another thenable is returned as it is, after calling the finallyFn.
 * The promise that doAwait returns would never settle when the finallyFn waits for it, so the finallyFn must not do that,
 * not even through another promise (e.g. in a task of a task scheduler, by returning the promise of another task that it
 * queues on the same scheduler). For the same reason the resolveFn and rejectFn must not return the promise that doAwait
 * returns, and the finallyFn would then never be called.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param resolveFn - The callback to call on the promise successful resolving.
 * @param rejectFn - The callback to call when the promise rejects
 * @param finallyFn - The callback to call once the promise has resolved or rejected
 * @returns The passed value, if it is a promise and there is either a resolve or reject handler
 * then it will return a chained promise with the value from the resolve or reject handler (depending
 * whether it resolve or rejects): the promise that its `then()` returns, or for a thenable whose `then()`
 * doesn't return a promise (or calls a callback before returning), a new promise. With a finallyFn, when that result
 * (or the passed value, without a resolve and reject handler) is a promise or another thenable, it returns the promise
 * that {@link doFinally} returns for it.
 * @example
 * ```ts
 * let promise = createPromise<number>((resolve, reject) => {
 *     resolve(42);
 * });
 *
 * // Handle via a chained promise
 * let chainedPromise = promise.then((value) => {
 *     // Do something with the value
 * });
 *
 * // Handle via doAwait
 * doAwait(promise, (value) => {
 *     // Do something with the value
 * });
 *
 * // It can also handle the raw value, so you could process the result of either a
 * // synchrounous return of the value or a Promise
 * doAwait(42, (value) => {
 *     // Do something with the value
 * });
 * ```
 */
export function doAwait<T, TResult1 = T, TResult2 = never>(value: T | IPromise<T> | PromiseLike<T>, resolveFn: ResolvedPromiseHandler<T, TResult1>, rejectFn?: RejectedPromiseHandler<TResult2>, finallyFn?: FinallyPromiseHandler): TResult1 | TResult2 | IPromise<TResult1 | TResult2>;

/**
 * Wait for the promise to resolve or reject, if resolved the callback function will be called with it's value and if
 * rejected the rejectFn will be called with the reason. If the passed value is not a promise or another thenable the
 * callback will be called synchronously with the value.
 *
 * As with `await`, the `then` property of the value is read once to check whether it is a thenable, and a primitive
 * value never is one, even when its prototype has a `then()` function. An error from reading it is passed to the
 * rejectFn, as for `await`. A promise (a native promise, or an object or function with `then()` and `catch()` functions,
 * such as the promise of another library) is waited for with its own `then()`, so the result is the promise that it
 * returns. Any other thenable (e.g. an object with only a `then()` function) is also waited for with its own `then()`:
 * only the first call of its callbacks is used, and an error that its `then()` throws before calling either is passed to
 * the rejectFn, as for `await`. The result is the promise that its `then()` returns, when that is a promise and it didn't
 * call a callback before returning, otherwise a new promise, which also waits for a promise that the thenable resolves
 * with, as `await` does.
 * The ES5 build of this package creates a sync promise for that, and the ES2015 build one with `createPromise`, so in the
 * ES2015 build the finallyFn and the callbacks added to it are called later (by default in a microtask), as after `await`.
 *
 * With a finallyFn, when the result is a promise or another thenable, the promise that {@link doFinally} returns for it is
 * returned. As for the `finally()` of a promise, it settles once the finallyFn has finished, including a promise that the
 * finallyFn returns, and it rejects when the finallyFn throws, or when the promise that the finallyFn returns rejects. A
 * result that isn't a promise or another thenable is returned as it is, after calling the finallyFn.
 * The promise that doAwait returns would never settle when the finallyFn waits for it, so the finallyFn must not do that,
 * not even through another promise (e.g. in a task of a task scheduler, by returning the promise of another task that it
 * queues on the same scheduler). For the same reason the resolveFn and rejectFn must not return the promise that doAwait
 * returns, and the finallyFn would then never be called.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param resolveFn - The callback to call on the promise successful resolving.
 * @param rejectFn - The callback to call when the promise rejects
 * @param finallyFn - The callback to call once the promise has resolved or rejected
 * @returns The passed value, if it is a promise and there is either a resolve or reject handler
 * then it will return a chained promise with the value from the resolve or reject handler (depending
 * whether it resolve or rejects): the promise that its `then()` returns, or for a thenable whose `then()`
 * doesn't return a promise (or calls a callback before returning), a new promise. With a finallyFn, when that result
 * (or the passed value, without a resolve and reject handler) is a promise or another thenable, it returns the promise
 * that {@link doFinally} returns for it.
 * @example
 * ```ts
 * let promise = createPromise<number>((resolve, reject) => {
 *     resolve(42);
 * });
 *
 * // Handle via a chained promise
 * let chainedPromise = promise.then((value) => {
 *     // Do something with the value
 * });
 *
 * // Handle via doAwait
 * doAwait(promise, (value) => {
 *     // Do something with the value
 * });
 *
 * // It can also handle the raw value, so you could process the result of either a
 * // synchrounous return of the value or a Promise
 * doAwait(42, (value) => {
 *     // Do something with the value
 * });
 * ```
 */
export function doAwait<T, TResult1 = T, TResult2 = never>(value: T | PromiseLike<T>, resolveFn: ResolvedPromiseHandler<T, TResult1>, rejectFn?: RejectedPromiseHandler<TResult2>, finallyFn?: FinallyPromiseHandler): TResult1 | TResult2 | PromiseLike<TResult1 | TResult2>;

/**
 * Wait for the promise to resolve or reject, if resolved the callback function will be called with it's value and if
 * rejected the rejectFn will be called with the reason. If the passed value is not a promise or another thenable the
 * callback will be called synchronously with the value.
 *
 * As with `await`, the `then` property of the value is read once to check whether it is a thenable, and a primitive
 * value never is one, even when its prototype has a `then()` function. An error from reading it is passed to the
 * rejectFn, as for `await`. A promise (a native promise, or an object or function with `then()` and `catch()` functions,
 * such as the promise of another library) is waited for with its own `then()`, so the result is the promise that it
 * returns. Any other thenable (e.g. an object with only a `then()` function) is also waited for with its own `then()`:
 * only the first call of its callbacks is used, and an error that its `then()` throws before calling either is passed to
 * the rejectFn, as for `await`. The result is the promise that its `then()` returns, when that is a promise and it didn't
 * call a callback before returning, otherwise a new promise, which also waits for a promise that the thenable resolves
 * with, as `await` does.
 * The ES5 build of this package creates a sync promise for that, and the ES2015 build one with `createPromise`, so in the
 * ES2015 build the finallyFn and the callbacks added to it are called later (by default in a microtask), as after `await`.
 *
 * With a finallyFn, when the result is a promise or another thenable, the promise that {@link doFinally} returns for it is
 * returned. As for the `finally()` of a promise, it settles once the finallyFn has finished, including a promise that the
 * finallyFn returns, and it rejects when the finallyFn throws, or when the promise that the finallyFn returns rejects. A
 * result that isn't a promise or another thenable is returned as it is, after calling the finallyFn.
 * The promise that doAwait returns would never settle when the finallyFn waits for it, so the finallyFn must not do that,
 * not even through another promise (e.g. in a task of a task scheduler, by returning the promise of another task that it
 * queues on the same scheduler). For the same reason the resolveFn and rejectFn must not return the promise that doAwait
 * returns, and the finallyFn would then never be called.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param resolveFn - The callback to call on the promise successful resolving.
 * @param rejectFn - The callback to call when the promise rejects
 * @param finallyFn - The callback to call once the promise has resolved or rejected
 * @returns The passed value, if it is a promise and there is either a resolve or reject handler
 * then it will return a chained promise with the value from the resolve or reject handler (depending
 * whether it resolve or rejects): the promise that its `then()` returns, or for a thenable whose `then()`
 * doesn't return a promise (or calls a callback before returning), a new promise. With a finallyFn, when that result
 * (or the passed value, without a resolve and reject handler) is a promise or another thenable, it returns the promise
 * that {@link doFinally} returns for it.
 * @example
 * ```ts
 * let promise = createPromise<number>((resolve, reject) => {
 *     resolve(42);
 * });
 *
 * // Handle via a chained promise
 * let chainedPromise = promise.then((value) => {
 *     // Do something with the value
 * });
 *
 * // Handle via doAwait
 * doAwait(promise, (value) => {
 *     // Do something with the value
 * });
 *
 * // It can also handle the raw value, so you could process the result of either a
 * // synchrounous return of the value or a Promise
 * doAwait(42, (value) => {
 *     // Do something with the value
 * });
 * ```
 */
export function doAwait<T, TResult1 = T, TResult2 = never>(value: T | IPromise<T>, resolveFn: ResolvedPromiseHandler<T, TResult1>, rejectFn?: RejectedPromiseHandler<TResult2>, finallyFn?: FinallyPromiseHandler): TResult1 | TResult2 | IPromise<TResult1 | TResult2> {
    let result: T | TResult1 | TResult2 | IPromise<T | TResult1 | TResult2> | PromiseLike<TResult1 | TResult2> = value;

    try {
        // Without a resolveFn or rejectFn the value itself is the result, so it isn't checked here (when there is a
        // finallyFn, doFinally() checks it, once)
        let thePromise = (resolveFn || rejectFn) ? _getAwaitPromise(value) : null;
        if (thePromise) {
            result = thePromise.t(resolveFn, rejectFn);
        } else {
            try {
                if (resolveFn) {
                    result = resolveFn(value as T);
                }
            } catch (err) {
                if (rejectFn) {
                    result = rejectFn(err);
                } else {
                    throw err;
                }
            }
        }
    } finally {
        if (finallyFn) {
            // This promise also rejects when the result does, so it must be returned for the caller to be able to handle it
            result = doFinally(result as any, finallyFn);
        }
    }

    return result as any;
}

/**
 * Wait for the promise to resolve or reject and then call the finallyFn. If the passed value is not a promise or another thenable
 * the finallyFn will be called synchronously. If the passed promise doesn't implement finally then a finally implementation will be
 * simulated using then(..., ...).
 *
 * As with `await`, the `then` property of the value is read once to check whether it is a thenable, and a primitive value never
 * is one, even when its prototype has a `then()` function. A promise (a native promise, or an object or function with `then()`
 * and `catch()` functions, such as the promise of another library) is used as it is, with its own `finally()`, or when it has
 * none (e.g. a native promise before ES2018) with its own `then()`. Any other thenable (e.g. an object with only a `then()`
 * function) is also waited for with its own `then()`, as `await` waits for it, using only the first call of its callbacks,
 * and the result is the promise that it returns, when that is a promise and it didn't call a callback before returning,
 * otherwise a new promise (a sync promise in the ES5 build of this package, and one that `createPromise` creates in the
 * ES2015 build). An error from reading the `then` property, or that the `then()` of a thenable that isn't a promise throws
 * before calling a callback, rejects the result.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param finallyFn - The finally function to call once the promise has resolved or rejected
 */
export function doFinally<T>(value: T | IPromise<T> | PromiseLike<T>, finallyFn: FinallyPromiseHandler): T | IPromise<T>;

/**
 * Wait for the promise to resolve or reject and then call the finallyFn. If the passed value is not a promise or another thenable
 * the finallyFn will be called synchronously. If the passed promise doesn't implement finally then a finally implementation will be
 * simulated using then(..., ...).
 *
 * As with `await`, the `then` property of the value is read once to check whether it is a thenable, and a primitive value never
 * is one, even when its prototype has a `then()` function. A promise (a native promise, or an object or function with `then()`
 * and `catch()` functions, such as the promise of another library) is used as it is, with its own `finally()`, or when it has
 * none (e.g. a native promise before ES2018) with its own `then()`. Any other thenable (e.g. an object with only a `then()`
 * function) is also waited for with its own `then()`, as `await` waits for it, using only the first call of its callbacks,
 * and the result is the promise that it returns, when that is a promise and it didn't call a callback before returning,
 * otherwise a new promise (a sync promise in the ES5 build of this package, and one that `createPromise` creates in the
 * ES2015 build). An error from reading the `then` property, or that the `then()` of a thenable that isn't a promise throws
 * before calling a callback, rejects the result.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param finallyFn - The finally function to call once the promise has resolved or rejected
 */
export function doFinally<T>(value: T | PromiseLike<T>, finallyFn: FinallyPromiseHandler): T | PromiseLike<T>;

/**
 * Wait for the promise to resolve or reject and then call the finallyFn. If the passed value is not a promise or another thenable
 * the finallyFn will be called synchronously. If the passed promise doesn't implement finally then a finally implementation will be
 * simulated using then(..., ...).
 *
 * As with `await`, the `then` property of the value is read once to check whether it is a thenable, and a primitive value never
 * is one, even when its prototype has a `then()` function. A promise (a native promise, or an object or function with `then()`
 * and `catch()` functions, such as the promise of another library) is used as it is, with its own `finally()`, or when it has
 * none (e.g. a native promise before ES2018) with its own `then()`. Any other thenable (e.g. an object with only a `then()`
 * function) is also waited for with its own `then()`, as `await` waits for it, using only the first call of its callbacks,
 * and the result is the promise that it returns, when that is a promise and it didn't call a callback before returning,
 * otherwise a new promise (a sync promise in the ES5 build of this package, and one that `createPromise` creates in the
 * ES2015 build). An error from reading the `then` property, or that the `then()` of a thenable that isn't a promise throws
 * before calling a callback, rejects the result.
 * @group Await Helper
 * @param value - The value or promise like value to wait for
 * @param finallyFn - The finally function to call once the promise has resolved or rejected
 */
export function doFinally<T>(value: T | IPromise<T>, finallyFn: FinallyPromiseHandler): T | IPromise<T> {
    let result = value;
    if (finallyFn) {
        let thePromise = _getAwaitPromise(value);
        if (thePromise) {
            let theFinally = thePromise.p && thePromise.p.finally;
            if (isFunction(theFinally)) {
                result = fnCall(theFinally, thePromise.p, finallyFn);
            } else {
                // Simulate finally if not available (e.g. a native promise before ES2018, the promise of another library, or any
                // other thenable)
                result = thePromise.t(
                    function(value: T) {
                        return doAwait(finallyFn(), function() {
                            return value;
                        });
                    }, function(reason: any) {
                        return doAwait(finallyFn(), function() {
                            throw reason;
                        });
                    });
            }
        } else {
            finallyFn();
        }
    }

    return result;
}