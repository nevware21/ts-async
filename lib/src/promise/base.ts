/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import {
    arrSlice, dumpObj, getKnownSymbol, hasSymbol, isFunction, isUndefined,
    throwTypeError, WellKnownSymbols, objToString, scheduleTimeout, ITimerHandler, getWindow, isNode,
    getGlobal, objDefine, objDefineProp, iterForOf, isIterable, isArray, isMap, isSet, createCachedValue,
    ICachedValue, safe, getInst, createCustomError, isObject, arrForEach, fnApply, fnCall, getProcess
} from "@nevware21/ts-utils";
import { _addDebugState, _promiseDebugEnabled } from "./debug";
import { IPromise } from "../interfaces/IPromise";
import { PromisePendingProcessor, syncItemProcessor } from "./itemProcessor";
import {
    AwaitedValue, FinallyPromiseHandler, PromiseCreatorFn, PromiseExecutor, RejectedPromiseHandler, ResolvedPromiseHandler
} from "../interfaces/types";
import { ePromiseState, STRING_STATES } from "../internal/state";
import { emitEvent } from "./event";
import { PROMISE_WRAPPER, REJECTED, STR_PROMISE } from "../internal/constants";
import { IPromiseResult } from "../interfaces/IPromiseResult";

//#ifdef DEBUG
import { _debugLog } from "./debug";
//#endif

const NODE_UNHANDLED_REJECTION = "unhandledRejection";
// Not NODE_UNHANDLED_REJECTION.toLowerCase(), as a bundler keeps a call in every bundle, also in one that doesn't use it
const UNHANDLED_REJECTION = "unhandledrejection";
const CYCLE_DETECTED = ": chaining cycle detected";

let _currentPromiseId: number[] = [];
let _uniquePromiseId = 0;
let _unhandledRejectionTimeout = 10;
let _aggregateError: any;

/**
 * [MDN Reference](https://developer.mozilla.org/docs/Web/API/PromiseRejectionEvent)
 */
interface _PromiseRejectionEvent extends Event {
    /**
     * [MDN Reference](https://developer.mozilla.org/docs/Web/API/PromiseRejectionEvent/promise)
     */
    readonly promise: IPromise<any>;

    /**
     * [MDN Reference](https://developer.mozilla.org/docs/Web/API/PromiseRejectionEvent/reason)
     */
    readonly reason: any;
}

let _hasPromiseRejectionEvent: ICachedValue<_PromiseRejectionEvent>;

function dumpFnObj(value: any) {
    if (isFunction(value)) {
        return value.toString();
    }

    return dumpObj(value);
}

//#ifdef DEBUG
function _getCaller(prefix: string, start: number) {
    let stack = new Error().stack;
    if (stack) {
        let lines = stack.split("\n");
        if (lines.length > start) {
            return prefix + ":" + arrSlice(lines, start, start + 5).join("\n") + "\n...";
        }
    }
    return null;
}
//#endif

/**
 * @ignore
 * @internal
 * A callback for an item of the all, allSettled, race or any helpers, called with the item's value (or reason) and
 * its index, which returns true when the item counts towards completing the helper's promise
 */
type ItemCallback = (value: any, idx: number) => boolean | void;

/**
 * @ignore
 * @internal
 * Returns the `then` function of a thenable, or false when the value isn't one: as for Promise.resolve(), a primitive
 * value is never a thenable, even when its prototype has a `then()` function. The `then` property is read once, which
 * may throw (e.g. a getter or a Proxy)
 * @param value - The value to check
 */
function _getThen(value: any): any {
    let thenFn = (isObject(value) || isFunction(value)) && value.then;

    return isFunction(thenFn) && thenFn;
}

/**
 * @ignore
 * @internal
 * Returns a function that wraps the callbacks to pass to the `then` function of a thenable, so that only the first call of
 * any of them is used and all of the other calls are ignored (Promises/A+ 2.3.3.3.3)
 */
function _createOnce(): (callback: (value: any) => void) => (value: any) => void {
    let called: boolean;

    return (callback) => (value) => {
        if (!called) {
            called = true;
            callback(value);
        }
    };
}

/**
 * @ignore
 * @internal
 * Follows a thenable, which the executor settles with (or calls the `then` function of). The `then()` of the result,
 * which is called once, calls the handler for its eventual state synchronously, once it is settled (or later, at the
 * maximum depth, see setMaxSyncPromiseChainDepth), and returns the promise of the result of that handler. This is a
 * type, as the promise depends on the build (see _createFollower and _createPromiseFollower). A handler can follow
 * another thenable that is already settled, and so on, so a function that is on the call stack while a handler runs
 * uses stack for each of them
 */
export type _FollowerFn = (executor: PromiseExecutor<any>) => { then: (onFulfilled?: any, onRejected?: any) => any };

/**
 * @ignore
 * @internal
 * Creates a sync promise to follow a thenable with (see _FollowerFn), so the callbacks of the promise that its `then()`
 * returns are also called synchronously. It is never the helper's implementation, as that may call the callbacks later
 * (e.g. once its timeout has passed, or the runtime is idle), after those of an item that settles later
 * @param executor - The executor of the promise
 */
export function _createFollower<T>(executor: PromiseExecutor<T>): IPromise<T> {
    return _createPromise(_createFollower, syncItemProcessor, executor);
}

/**
 * @ignore
 * @internal
 * Runs the executor of a promise without creating the promise: calls one of the callbacks, once and synchronously, when
 * the promise would settle. When that is while the executor runs, the callback is called once the executor has returned,
 * as by the `then()` of a sync promise. So it isn't called from within the `then()` of a thenable that the executor
 * resolves with, which may still have to finish its own work, and neither that `then()` nor the executor is on the call
 * stack while the callback runs.
 * As for _createPromise, only the first call of the resolve or reject function is used, an error that is thrown before
 * that rejects, and a thenable that it resolves with is followed (Promises/A+ 2.3) until it is rejected, or fulfilled
 * with a value that isn't a thenable. A thenable that it is already following is a cycle, which rejects.
 * Only the ES2015 build uses it, where a bundle that waits for a value would otherwise include _createPromise.
 * @param executor - The executor to run
 * @param onFulfilled - Called with the value once it is fulfilled, it must not throw
 * @param onRejected - Called with the reason once it is rejected, it must not throw
 * @param thePromise - The promise that the callbacks settle, if there is one. A thenable that resolves with it is also a
 * cycle, as the promise would then wait for itself
 */
export function _runExecutor(executor: PromiseExecutor<any>, onFulfilled: (value: any) => void, onRejected: (reason: any) => void, thePromise?: any): void {
    // The thenables that have been followed, to detect a cycle. As a thenable may keep the functions that it is called
    // with, they are released once it is settled
    let following: _IFollowing;
    let hasReturned: boolean;
    let settled: (() => void) | null;

    function _settle(callback: (arg: any) => void, arg: any) {
        following = null as any;
        if (hasReturned) {
            callback(arg);
        } else {
            settled = () => callback(arg);
        }
    }

    function _reject(reason: any) {
        _settle(onRejected, reason);
    }

    function _resolve(theValue: any) {
        let thenFn: any;

        try {
            thenFn = _getThen(theValue);
            if (thenFn) {
                if (theValue === thePromise || (following && following.has(theValue))) {
                    throwTypeError(STR_PROMISE + CYCLE_DETECTED);
                }

                if (following) {
                    following.add(theValue);
                } else {
                    following = _createFollowing(theValue);
                }
            }
        } catch (e) {
            return _reject(e);
        }

        if (thenFn) {
            _call(thenFn, theValue);
        } else {
            _settle(onFulfilled, theValue);
        }
    }

    // Calls the executor, or the then() of a thenable, which take the same functions
    function _call(theFn: any, thisArg?: any) {
        let once = _createOnce();
        let rejectFn = once(_reject);

        try {
            fnApply(theFn, thisArg, [ once(_resolve), rejectFn ]);
        } catch (e) {
            rejectFn(e);
        }
    }

    _call(executor);
    hasReturned = true;

    settled && settled();

    // Released, as a thenable may keep the functions that it is called with
    settled = null;
}

/**
 * @ignore
 * @internal
 * Follows a thenable that the thenable of an item resolves with, and calls one of the callbacks synchronously once it is
 * settled, whichever implementation creates the helper's promise. The ES5 build uses a sync promise, as its bundles
 * include _createPromise anyway, and the ES2015 build doesn't need a promise
 * @param executor - Calls the `then` function of the thenable
 * @param onFulfilled - Called with the value
 * @param onRejected - Called with the reason
 */
function _followItem(executor: PromiseExecutor<any>, onFulfilled: (value: any) => void, onRejected: (reason: any) => void): void {
    //#if ES_VERSION < 2015
    return _createFollower(executor).then(onFulfilled, onRejected) as any;
    //#else
    // Source that isn't pre-processed has both blocks, and only uses the one above
    // eslint-disable-next-line no-unreachable
    _runExecutor(executor, onFulfilled, onRejected);
    //#endif
}

/**
 * @ignore
 * @internal
 * Reads each item of the input, in order, as `Promise.all()` and the other combinators do (a hole in a sparse array is
 * read as `undefined`), and waits for it:
 * - The `then` of a thenable is read once and called directly, as the item is read, so its result is used as soon as it
 *   settles, whichever implementation creates the helper's promise.
 * - Only the first call of either callback is used for an item, as the `then()` of a thenable may call them more
 *   than once.
 * - An error thrown when reading or calling the `then` of an item rejects that item, not the helper's promise, unless
 *   the item is a native promise, whose `then` the native helpers call directly.
 * - When an item resolves with another thenable, that one is followed (see _followItem), which also detects a cycle. As
 *   only the first call is used, the item is settled by the thenable that it resolved with, even when its `then()` then
 *   calls a callback again or throws. The value of a native promise is used as it is, as by the native helpers: it is
 *   only a thenable when it became one after the promise was fulfilled.
 * - Any other value, including a primitive value whose prototype has a `then()` function, is fulfilled.
 * The callbacks of the items that settle while the input is being read (e.g. a value, or a settled promise of the
 * sync implementation) are called once all of it has been read, so an error while reading it (e.g. a generator that
 * throws after yielding a value, or a native promise whose `then` throws) rejects the helper's promise first, as the
 * native helpers call them in a later microtask. The error is caught here, as a creator passed to
 * setCreatePromiseImpl may not catch an error of its executor, which would otherwise be thrown to the caller.
 * An input that isn't an array or an iterable also rejects the helper's promise, with a TypeError. A `Map` or `Set` is
 * also accepted on a runtime without `Symbol.iterator` when it has the `[object Map]` or `[object Set]` tag that
 * ts-utils' isMap and isSet check, where `iterForOf` reads its entries. The `Map` and `Set` of IE 11 don't have these
 * tags, so there they are rejected like any other value that isn't iterable.
 * @param input - The array or iterable of items (promises and / or values)
 * @param reject - Rejects the helper's promise with an error while reading the input
 * @param onFulfilled - Called with the value and index of an item that is fulfilled
 * @param onRejected - Called with the reason and index of an item that is rejected
 * @param onDone - Called once the callback of every item has returned true, or when there are no items
 */
function _awaitItems(input: any, reject: (reason: any) => void, onFulfilled: ItemCallback, onRejected: ItemCallback, onDone?: () => void) {
    // The callbacks to call once the input has been read
    let whileReading: Array<() => void> = [];
    let pending = 0;

    try {
        if (!isArray(input) && !isIterable(input) && !isMap(input) && !isSet(input)) {
            throwTypeError("Input is not an iterable");
        }

        iterForOf(input, (item: any, idx: number) => {
            let once = _createOnce();
            let settleWith = (callback: ItemCallback) => (value: any) => {
                let settle = () => {
                    if (callback(value, idx) && --pending === 0 && onDone) {
                        onDone();
                    }
                };

                if (whileReading) {
                    whileReading.push(settle);
                } else {
                    settle();
                }
            };
            let resolveFn = settleWith(onFulfilled);
            let rejectFn = settleWith(onRejected);
            let rejectOnce = once(rejectFn);

            pending++;
            try {
                let thenFn = _getThen(item);
                if (thenFn) {
                    fnApply(thenFn, item, [ once((value) => {
                        // The value of a native promise is used as it is, so its then property isn't read, as by the
                        // native helpers. An error from reading the then property of any other value rejects the item,
                        // it must not be thrown to the item's then(), which is calling this function
                        let valueThen = !safe(_isNativePromise, [ item ]).v && safe(_getThen, [ value ]);
                        if (!valueThen || valueThen.v === false) {
                            resolveFn(value);
                        } else {
                            _followItem((resolve, reject) => {
                                if (valueThen.v) {
                                    fnApply(valueThen.v, value, [ resolve, reject ]);
                                } else {
                                    reject(valueThen.e);
                                }
                            }, resolveFn, rejectFn);
                        }
                    }), rejectOnce ]);
                } else {
                    resolveFn(item);
                }
            } catch (e) {
                if (safe(_isNativePromise, [ item ]).v) {
                    // The native helpers call the then() of a native promise directly, so its error rejects the helper
                    throw e;
                }

                rejectOnce(e);
            }
        });

        let callbacks = whileReading;
        whileReading = null;
        if (!pending && onDone) {
            onDone();
        }

        arrForEach(callbacks, (settle) => {
            settle();
        });
    } catch (e) {
        reject(e);
    }
}

/*#__NO_SIDE_EFFECTS__*/
function _createAggregateError(values: any[]) {
    // The message of the native Promise.any() (in V8)
    let message = "All promises were rejected";

    // The runtime's AggregateError, when it creates the error, as a page may have a global of this name that isn't a
    // constructor (e.g. an element with this id in an older browser), and the promise would then never settle.
    // Otherwise an error class of the same name whose message is the one passed (as with the runtime's class), not
    // the reasons converted to a string, which throws for a reason without a toString (e.g. an object created with
    // Object.create(null))
    return safe(() => new (getInst<any>("AggregateError"))(values, message)).v ||
        new (_aggregateError = _aggregateError || createCustomError("AggregateError", (self, args) => {
            self.errors = args[0];
        }, null, (args) => [ args[1] ]))(values, message);
}

/**
 * @ignore
 * @internal
 * The functions of a Set that the cycle check of a promise uses, for the thenables that it follows
 */
interface _IFollowing {
    add(value: any): void;
    has(value: any): boolean;
}

/**
 * @ignore
 * @internal
 * Creates the Set of the thenables that a promise follows, holding the first one: the runtime's Set when it has a
 * working one, so that checking whether a thenable is in it doesn't take longer as it grows, otherwise a polyfill
 * with the add and has functions of a Set, which keeps the thenables in an array. The runtime's Set is only used when
 * the global Set is a function, so a runtime without one doesn't throw (and catch) an error for each promise, and when
 * creating it and adding the thenable doesn't throw and it then has the thenable but not another value, as a page may
 * have its own function named Set (e.g. one that needs an argument, or whose instances don't have the add and has
 * functions).
 * @param theValue - The first thenable that the promise follows
 */
/*#__NO_SIDE_EFFECTS__*/
function _createFollowing(theValue: any): _IFollowing {
    let SetCls: any = safe(getInst, [ "Set" ]).v;
    let following: _IFollowing = isFunction(SetCls) && safe(() => {
        let theSet = new SetCls();
        theSet.add(theValue);
        if (theSet.has(theValue) && !theSet.has(theSet)) {
            return theSet;
        }
    }).v;

    if (!following) {
        // The polyfill uses the array functions, not an add or has function that a page may add to arrays
        let values = [ theValue ];
        following = {
            add: (value: any) => {
                values.push(value);
            },
            has: (value: any) => values.indexOf(value) !== -1
        };
    }

    return following;
}

/**
 * @ignore
 * @internal
 *
 * Implementing a simple synchronous promise interface for support within any environment that
 * doesn't support the Promise API
 * @param newPromise - The delegate function used to create a new promise object
 * @param processor - The function to use to process the pending
 * @param executor - The resolve function
 * @param additionalArgs - [Optional] Additional arguments that will be passed to the PromiseCreatorFn
 */
export function _createPromise<T>(newPromise: PromiseCreatorFn, processor: PromisePendingProcessor, executor: PromiseExecutor<T>, ...additionalArgs: any): IPromise<T>;

/**
 * @ignore
 * @internal
 *
 * Implementing a simple synchronous promise interface for support within any environment that
 * doesn't support the Promise API
 * @param newPromise - The delegate function used to create a new promise object
 * @param processor - The function to use to process the pending
 * @param executor - The resolve function
 * @param additionalArgs - [Optional] Additional arguments that will be passed to the PromiseCreatorFn
 */
export function _createPromise<T>(newPromise: PromiseCreatorFn, processor: PromisePendingProcessor, executor: PromiseExecutor<T>): IPromise<T> {
    let additionalArgs = arrSlice(arguments, 3);
    let _state = ePromiseState.Pending;
    let _hasResolved = false;
    let _settledValue: T;
    let _queue: (() => void)[] = [];
    let _id = _uniquePromiseId++;
    let _parentId = _currentPromiseId.length > 0 ? _currentPromiseId[_currentPromiseId.length - 1] : undefined;
    let _handled = false;
    let _unHandledRejectionHandler: ITimerHandler = null;
    let _thePromise: IPromise<T>;
    // The thenables that this promise has followed while resolving, to detect a cycle (created when the first one is
    // followed and released when the promise settles, see _createFollowing)
    let _following: _IFollowing;

    // https://tc39.es/ecma262/#sec-promise.prototype.then
    function _then<TResult1 = T, TResult2 = never>(onResolved?: ResolvedPromiseHandler<T, TResult1>, onRejected?: RejectedPromiseHandler<TResult2>): IPromise<TResult1 | TResult2> {
        try {
            _currentPromiseId.push(_id);
            _handled = true;
            _unHandledRejectionHandler && _unHandledRejectionHandler.cancel();
            _unHandledRejectionHandler = null;

            let thenPromise = newPromise<TResult1, TResult2>(function (resolve, reject) {
                //#ifdef DEBUG
                _debugLog(_toString(), _getCaller("_then", 7));
                //#endif

                // Queue the new promise returned to be resolved or rejected
                // when this promise settles.
                _queue.push(function () {
                    // https://tc39.es/ecma262/#sec-newpromisereactionjob
                    //let value: any;
                    try {
                        // First call the onFulfilled or onRejected handler, on the settled value
                        // of this promise. If the corresponding `handler` does not exist, simply
                        // pass through the settled value.
                        //#ifdef DEBUG
                        _debugLog(_toString(), "Handling settled value " + dumpFnObj(_settledValue));
                        //#endif
                        let handler = _state === ePromiseState.Resolved ? onResolved : onRejected;
                        // Promises/A+ 2.2.1: If onFulfilled/onRejected is not a function, it must be ignored
                        if (isFunction(handler)) {
                            let value = handler(_settledValue);
                            //#ifdef DEBUG
                            _debugLog(_toString(), "Handling Result " + dumpFnObj(value));
                            //#endif

                            // If we have a handler then chained promises are always "resolved" with the result returned,
                            // resolve() will adopt the state of any returned thenable (Promises/A+ 2.3)
                            resolve(value as any);
                        } else if (_state === ePromiseState.Rejected) {
                            // If this promise is rejected then the chained promise should be rejected with the
                            // settled value of this promise, even if that value is a thenable (Promises/A+ 2.2.7.4)
                            reject(_settledValue);
                        } else {
                            // If this promise is fulfilled, then the chained promise is also fulfilled
                            // with the settled value of this promise.
                            resolve(_settledValue as any);
                        }
                    } catch (e) {
                        reject(e);
                    }
                });
    
                //#ifdef DEBUG
                _debugLog(_toString(), "Added to Queue " + _queue.length);
                //#endif
    
                // If this promise is already settled, then immediately process the callback we
                // just added to the queue.
                if (_hasResolved) {
                    _processQueue();
                }
            }, additionalArgs);
    
            //#ifdef DEBUG
            _debugLog(_toString(), "Created -> " + thenPromise.toString());
            //#endif
    
            return thenPromise;
    
        } finally {
            _currentPromiseId.pop();
        }
    }

    // https://tc39.es/ecma262/#sec-promise.prototype.catch
    function _catch<TResult1 = T>(onRejected: RejectedPromiseHandler<TResult1>) {
        // Reuse then onRejected to support rejection
        return _then(undefined, onRejected);
    }

    // https://tc39.es/ecma262/#sec-promise.prototype.finally
    function _finally<TResult1 = T, TResult2 = never>(onFinally: FinallyPromiseHandler): IPromise<TResult1 | TResult2> {
        let thenFinally: any = onFinally;
        let catchFinally: any = onFinally;
        if (isFunction(onFinally)) {
            // As for the native finally(), the result of onFinally is waited for (see _getAwaitWith), and a rejection
            // or an error from it rejects the promise, before the value is passed on or the reason is thrown again
            let afterFinally = (onSettled: () => any) => {
                let thePromise = _getAwaitWith(onFinally(), _createFollower);
                return thePromise ? thePromise.t(onSettled) : onSettled();
            };

            thenFinally = function(value: TResult1 | TResult2) {
                return afterFinally(() => {
                    return value;
                });
            }

            catchFinally = function(reason: any) {
                return afterFinally(() => {
                    throw reason;
                });
            }
        }

        return _then<TResult1, TResult2>(thenFinally as any, catchFinally as any);
    }

    function _strState() {
        return STRING_STATES[_state];
    }

    function _processQueue() {
        if (_queue.length > 0) {
            // The onFulfilled and onRejected handlers must be called asynchronously. Thus,
            // we make a copy of the queue and work on it once the current call stack unwinds.
            let pending = _queue.slice();
            _queue = [];

            //#ifdef DEBUG
            _debugLog(_toString(), "Processing queue " + pending.length);
            //#endif

            _handled = true;
            _unHandledRejectionHandler && _unHandledRejectionHandler.cancel();
            _unHandledRejectionHandler = null;
            processor(pending);
            //#ifdef DEBUG
            _debugLog(_toString(), "Processing done");
            //#endif

        } else {
            //#ifdef DEBUG
            _debugLog(_toString(), "Empty Processing queue ");
            //#endif
        }
    }

    function _createSettleIfFn(newState: ePromiseState, allowState: ePromiseState) {
        return (value: T) => {
            if (_state === allowState) {
                let theState = newState;
                let theValue = value;

                // Promises/A+ 2.3: The Promise Resolution Procedure
                if (theState === ePromiseState.Resolved && (isObject(theValue) || isFunction(theValue))) {
                    let thenFn: any;

                    // Mark this promise as resolving before reading "then", so that any re-entrant calls to the resolve
                    // or reject functions (i.e. from a "then" getter) are ignored, as the promise is already resolved
                    _state = ePromiseState.Resolving;
                    try {
                        // Promises/A+ 2.3.1: A promise cannot be resolved with itself (or the object wrapping it),
                        // which is checked before reading "then" (Promises/A+ 2.3.3.1: only read once, as it may be a
                        // getter).
                        // A thenable that resolves this promise with a thenable it is already following (e.g. itself)
                        // is a cycle, which Promises/A+ (3.6) encourages rejecting with a TypeError, as following it
                        // again would recurse until the stack overflows, or never settle when it resolves later. This
                        // is only checked once "then" is read and is a function, so a value that is no longer a
                        // thenable is fulfilled. The check is by identity, so a thenable that would resolve differently
                        // when followed again (i.e. it keeps state between calls) is also rejected, where a native
                        // Promise follows it again.
                        if (theValue === _thePromise || theValue === (_thePromise as any)[PROMISE_WRAPPER] ||
                                (isFunction(thenFn = (theValue as any).then) && _following &&
                                _following.has(theValue))) {
                            throwTypeError(STR_PROMISE + CYCLE_DETECTED);
                        }
                    } catch (e) {
                        // Promises/A+ 2.3.3.2: If retrieving "then" throws, reject with the thrown error, a cycle is
                        // also rejected (and not followed)
                        thenFn = null;
                        theState = ePromiseState.Rejected;
                        theValue = e as any;
                    }

                    if (isFunction(thenFn)) {
                        // Promises/A+ 2.3.3.3: Adopt the state of the thenable, only the first call of either
                        // the resolve or reject function is used, all other calls are ignored
                        let once = _createOnce();
                        let rejectFn = once(_createSettleIfFn(ePromiseState.Rejected, ePromiseState.Resolving));

                        //#ifdef DEBUG
                        _debugLog(_toString(), "Resolving");
                        //#endif
                        try {
                            // Keep the thenable to detect a cycle. This is within the try, so when a page's own Set
                            // throws for a thenable the promise rejects, where it would otherwise never settle
                            if (!_following) {
                                _following = _createFollowing(theValue);
                            } else {
                                _following.add(theValue);
                            }

                            // fnApply uses the intrinsic call() and apply(), so a "then" function with a shadowed "call" or
                            // "apply" property is still invoked
                            fnApply(thenFn, theValue, [ once(_createSettleIfFn(ePromiseState.Resolved, ePromiseState.Resolving)), rejectFn ]);
                        } catch (e) {
                            // Promises/A+ 2.3.3.3.4: If calling "then" throws, reject with the thrown error
                            // unless the resolve or reject function has already been called
                            rejectFn(e);
                        }
                        return;
                    }
                }

                _state = theState;
                _hasResolved = true;
                _settledValue = theValue;
                // Release the thenables that were followed, the settled promise never resolves again
                _following = null as any;
                //#ifdef DEBUG
                _debugLog(_toString(), _strState());
                //#endif
                _processQueue();
                if (!_handled && theState === ePromiseState.Rejected && !_unHandledRejectionHandler) {
                    //#ifdef DEBUG
                    _debugLog(_toString(), "Setting up unhandled rejection");
                    //#endif
                    _unHandledRejectionHandler = scheduleTimeout(_notifyUnhandledRejection, _unhandledRejectionTimeout)
                }
            } else {
                //#ifdef DEBUG
                _debugLog(_toString(), "Already " + _strState());
                //#endif
            }
        };
    }

    function _notifyUnhandledRejection() {
        if (!_handled) {
            // Mark as handled so we don't keep notifying
            _handled = true;
            if (isNode()) {
                //#ifdef DEBUG
                _debugLog(_toString(), "Emitting " + NODE_UNHANDLED_REJECTION);
                //#endif
                // Not the global process by its name, as webpack 4 and Browserify add a shim to a bundle that uses it
                getProcess().emit(NODE_UNHANDLED_REJECTION, _settledValue, _thePromise);
            } else {
                let gbl = getWindow() || getGlobal();
    
                !_hasPromiseRejectionEvent && (_hasPromiseRejectionEvent = createCachedValue(safe(getInst<_PromiseRejectionEvent>, [STR_PROMISE + "RejectionEvent"]).v));

                //#ifdef DEBUG
                _debugLog(_toString(), "Emitting " + UNHANDLED_REJECTION);
                //#endif
                emitEvent(gbl, UNHANDLED_REJECTION, (theEvt: any) => {
                    objDefine(theEvt, "promise", { g: () => _thePromise });
                    theEvt.reason = _settledValue;
                    return theEvt;
                }, !!_hasPromiseRejectionEvent.v);
            }
        }
    }

    _thePromise = {
        then: _then,
        "catch": _catch,
        finally: _finally
    } as any;

    objDefineProp(_thePromise, "state", {
        get: _strState
    });

    if (_promiseDebugEnabled) {
        // eslint-disable-next-line brace-style
        _addDebugState(_thePromise, _strState, () => { return objToString(_settledValue); }, () => _handled);
    }

    if (hasSymbol()) {
        (_thePromise as any)[getKnownSymbol<symbol>(WellKnownSymbols.toStringTag)] = "IPromise";
    }

    let createStack: string;
    //#if DEBUG
    createStack = _getCaller("Created", 5);
    //#endif
    function _toString() {
        return "IPromise" + (_promiseDebugEnabled ? "[" + _id + (!isUndefined(_parentId) ? (":" + _parentId) : "") + "]" : "") + " " + _strState() + (_hasResolved ? (" - " + dumpFnObj(_settledValue)) : "") + (createStack ? " @ " + createStack : "");
    }

    _thePromise.toString = _toString;

    (function _initialize() {
        if (!isFunction(executor)) {
            throwTypeError(STR_PROMISE + ": executor is not a function - " + typeof executor);
        }

        const _rejectFn = _createSettleIfFn(ePromiseState.Rejected, ePromiseState.Pending);
        try {
            //#ifdef DEBUG
            _debugLog(_toString(), "Executing");
            //#endif
            // The executor is called without reading its call property, as a native Promise calls it
            fnCall(
                executor,
                _thePromise,
                _createSettleIfFn(ePromiseState.Resolved, ePromiseState.Pending),
                _rejectFn);
        } catch (e) {
            //#ifdef DEBUG
            _debugLog(_toString(), "Exception thrown: " + dumpFnObj(e));
            //#endif
            _rejectFn(e);
        }

        //#ifdef DEBUG
        _debugLog(_toString(), "~Executing");
        //#endif
    })();

    //#ifdef DEBUG
    _debugLog(_toString(), "Returning");
    //#endif
    return _thePromise;
}

/**
 * @ignore
 * @internal
 * Returns a function which when called will return a new Promise object that resolves to an array of the
 * results from the input promises. The returned promise will resolve when all of the inputs' promises have
 * resolved, or if the input contains no promises. It rejects immediately upon any of the input promises
 * rejected or non-promises throwing an error, and will reject with this first rejection message / error.
 * @param newPromise - The delegate function used to create a new promise object the new promise instance.
 * @returns A function to create a promise that will be resolved when all arguments are resolved.
 */
/*#__NO_SIDE_EFFECTS__*/
export function _createAllPromise(newPromise: PromiseCreatorFn): (input: any, ...additionalArgs: any[]) => IPromise<any> {
    return function (input: any): IPromise<any> {
        let additionalArgs = arrSlice(arguments, 1);
        return newPromise<any>((resolve, reject) => {
            let values = [] as any;

            // Every item is waited for, whatever its value, so each result is placed at its input's index, and the
            // promise is resolved once every item is fulfilled
            _awaitItems(input, reject, (value, idx) => {
                values[idx] = value;
                return true;
            }, reject, () => {
                resolve(values);
            });
        }, additionalArgs);
    };
}

/**
 * @ignore
 * @internal
 * Identifies whether the value is an instance of the runtime's native Promise class
 * @param value - The value to check
 */
function _isNativePromise(value: any): boolean {
    let PrmCls = getInst<PromiseConstructor>(STR_PROMISE);

    //#if ES_VERSION >= 2015
    // Also find the class without a global object, as _getPromiseCls() does, so its promises are recognized
    // Source that isn't pre-processed also has this block, so without a global object (only) it differs from the ES5 build
    PrmCls = PrmCls || (typeof Promise !== "undefined" ? Promise : null as any);
    //#endif

    return isFunction(PrmCls) && value instanceof PrmCls;
}

/**
 * @ignore
 * @internal
 * Identifies whether the value is a promise that the resolved helpers return unchanged: a native promise, which is
 * checked first so none of its properties are read (it may have no finally(), before ES2018, or shadow them), or an
 * object or function with then(), catch() and finally() functions. As for Promise.resolve(), a primitive value is
 * never a promise, even when its prototype has these functions. Each property is read at most once, reading them
 * may throw (e.g. a getter or a Proxy), so callers wrap this call with safe()
 * @param value - The value to check
 */
function _isPromise(value: any): boolean {
    return _isNativePromise(value) || (!!_getThen(value) && _hasCatch(value) && isFunction(value["finally"]));
}

/**
 * @ignore
 * @internal
 * Identifies whether the value has a catch() function, which with a then() function makes it a promise that is waited
 * for with its own then() (see _getAwaitWith), such as the promise of another library, which may have no finally()
 * (e.g. a jQuery Deferred, or a promise polyfill from before ES2018). Reading it may throw (e.g. a getter or a Proxy)
 * @param value - The value to check
 */
function _hasCatch(value: any): boolean {
    return isFunction(value["catch"]);
}

/**
 * @ignore
 * @internal
 * The promise that a value is waited for with (see _getAwaitWith)
 */
export interface _IAwaitPromise {
    /**
     * The value when it is a promise, which is used as it is, otherwise a falsy value
     */
    p: any;

    /**
     * Calls the `then` function of the value with the callbacks, and returns the promise of their result (see
     * _getAwaitWith)
     */
    t: (onFulfilled?: any, onRejected?: any) => any;
}

/**
 * @ignore
 * @internal
 * Identifies whether what the then() of a thenable returned is a promise (which _thenFollow returns when no callback
 * was called before then() returned or while its properties were read): a native promise, which is checked first so
 * its then property isn't read, or an object or function with then() and catch() functions. Reading its properties may
 * throw or call a callback (e.g. a getter). It is called through safe(), not from a closure, so the callbacks (which
 * the thenable may keep) don't keep that value alive
 * @param result - What then() returned
 */
function _isThenPromise(result: any): boolean {
    return _isNativePromise(result) || (_getThen(result) && _hasCatch(result));
}

/**
 * @ignore
 * @internal
 * Calls the `then` function of a thenable that isn't a promise (see _getAwaitWith) with the callbacks, and returns the
 * promise of their result, as `await` waits for it:
 * - Only the first call of either callback is used, as its then() may call them more than once, or call the other one
 *   while the first is running.
 * - When its then() returns a promise (a native promise, or an object or function with then() and catch() functions),
 *   and neither callback is called before it returns or while its properties are read, that promise is returned and no
 *   new promise is created: the callbacks call the handlers and return their result to it, or throw their error, as for
 *   the then() of a promise, so a promise that the thenable resolves with is passed to the handlers as it is.
 * - Otherwise a follower is created once its then() has returned (see _FollowerFn), which settles with the
 *   value or reason of the first call (kept until then, when it was made before then() returned), or when neither is
 *   called before its then() throws, rejects with that error, as for `await`, and the result is the new promise that it
 *   returns for the handlers, which is settled with their result. This is the case when its then() returns
 *   undefined, itself or another thenable without catch() (e.g. the promise of a jQuery Deferred before 3.0, which
 *   doesn't catch an error that a callback throws), or calls a callback before it returns (or while the properties of
 *   its result are read). So in this case an error is never thrown to the thenable, the result of a handler is waited
 *   for, and a then() that calls the callbacks synchronously doesn't grow the stack without bounds (e.g. in
 *   doWhileAsync).
 * @param value - The thenable
 * @param thenFn - Its `then` function, which was read once
 * @param onFulfilled - The handler to call with the value of the thenable
 * @param onRejected - The handler to call with the reason of the thenable
 * @param createFollower - Creates the follower, when a new promise is needed
 */
function _thenFollow(value: any, thenFn: any, onFulfilled: any, onRejected: any, createFollower: _FollowerFn): any {
    // The first call, as [ rejected, arg ] (or true, when the promise that its then() returned is the result, so the
    // callbacks, which the thenable may keep, keep neither that promise nor the argument of the call), set before it is
    // handled, so that a call from a handler (or any later call) is ignored
    let called: any;
    // Whether the promise that its then() returned is the result, to which the callbacks return the handlers' results
    let isOwn: boolean;
    // Settles the new promise with the first call, once it is created (only when its then() doesn't return a
    // promise, or a callback is called before it returns or while the properties of its result are read)
    let settle: any;

    const _callback = (rejected?: boolean) => (arg: any) => {
        if (!called) {
            called = isOwn || [ rejected, arg ];
            if (isOwn) {
                // The handlers are called directly, so `this` is undefined, as for the then() of a native promise
                let handler = rejected ? onRejected : onFulfilled;
                if (!handler && rejected) {
                    throw arg;
                }

                return handler ? handler(arg) : arg;
            }

            settle && settle();
        }
    };

    let rejectCb = _callback(true);
    // Called (as is the check below) without a closure, so the callbacks, which the thenable may keep, don't keep the
    // thenable, its then() or what that returned alive
    let theResult = safe(fnCall, [ thenFn, value, _callback(), rejectCb ]);
    let result = theResult.v;

    // Whether a callback was called is checked after checking whether the result is a promise, as reading its
    // properties may call one (e.g. a getter). The result must also be truthy, as only a truthy result is returned (a
    // value that isn't an object is a native promise only for a global Promise whose Symbol.hasInstance says it is)
    isOwn = safe(_isThenPromise, [ result ]).v && !called && !!result;
    if (!isOwn && "e" in theResult) {
        // Its then() threw before calling either callback, which rejects, as for await (or after, which is ignored)
        rejectCb(theResult.e);
    }

    // Otherwise a new promise is created, which is settled with the first call, whether it was made already or is later
    return isOwn ? result : createFollower((resolve, reject) => {
        settle = () => (called[0] ? reject : resolve)(called[1]);
        called && settle();
    }).then(onFulfilled, onRejected);
}

/**
 * @ignore
 * @internal
 * Returns the promise to wait for a value with, as `await` waits for it, or null when the value isn't a thenable, so it
 * is used as it is: as for `await`, a primitive value is never a thenable, even when its prototype has a then() function.
 * The `then` property of the value is read once, as by `await`, and the `then` function that was read is called with the
 * callbacks:
 * - A promise (a native promise, or an object or function with then() and catch() functions, see _hasCatch) is used as
 *   it is, so its own implementation calls the callbacks and the result is the promise that its then() returns, of its
 *   own type.
 * - For any other thenable (e.g. an object with only a then() function) only the first call of either callback is used,
 *   and the result is the promise that its then() returns, or when it doesn't return one (or throws, or calls a callback
 *   before it returns or while the properties of its result are read) a new promise that the `then()` of a follower
 *   returns for the callbacks (see _thenFollow).
 * - An error from reading `then` (e.g. a getter or a Proxy that throws) is handled as one that a then() throws, so it is
 *   passed to onRejected, as it rejects `await`.
 * @param value - The value to wait for
 * @param createFollower - Creates the follower for a thenable whose then() doesn't return a promise
 */
export function _getAwaitWith(value: any, createFollower: _FollowerFn): _IAwaitPromise | null {
    let theThen = safe(_getThen, [ value ]);
    let thenFn = theThen.v;
    let isPromise = thenFn && safe(() => _isNativePromise(value) || _hasCatch(value)).v;

    return (thenFn || "e" in theThen) ? {
        p: isPromise && value,
        t: (onFulfilled?: any, onRejected?: any) => isPromise ?
            fnCall(thenFn, value, onFulfilled, onRejected) :
            _thenFollow(value, thenFn || (() => {
                throw theThen.e;
            }), onFulfilled, onRejected, createFollower)
    } : null;
}

/**
 * @ignore
 * @internal
 * The createResolvedPromise returns a PromiseLike object that is resolved with a given value. If the value is
 * already a promise (a native promise, or an object or function with "then", "catch" and "finally" methods) it is
 * returned unchanged; if it is any other thenable (e.g. it only has a "then" method), the returned promise will
 * "follow" that thenable, adopting its eventual state; otherwise the returned promise will be fulfilled with the
 * value. This function flattens nested layers of promise-like objects (e.g. a promise that resolves to a promise
 * that resolves to something) into a single layer.
 * The new promise that follows a thenable (which may not provide catch() or finally()) has catch() and finally() (a new
 * native promise only has finally() from ES2018). A native promise is always returned unchanged, as Promise.resolve()
 * does, so every helper behaves the same on a runtime without Promise.prototype.finally (before ES2018) as on later
 * runtimes, even though the promise returned there has no finally(). Following a thenable reads its "then" property
 * again, so "then" is read twice where Promise.resolve() reads it once. When reading the value's properties throws, the
 * value is resolved like any other value instead of this function throwing: the new promise rejects with the thrown
 * error when reading "then" again also throws (as it does for Promise.resolve()), and otherwise follows the thenable.
 * @param newPromise - The delegate function used to create a new promise object
 * @param value - Argument to be resolved by this Promise. Can also be a Promise or a thenable to resolve.
 * @param additionalArgs - Any additional arguments that should be passed to the delegate to assist with the creation of
 * the new promise instance.
 */
/*#__NO_SIDE_EFFECTS__*/
export function _createResolvedPromise(newPromise: PromiseCreatorFn): (value?: any, ...additionalArgs: any[]) => IPromise<any> {
    return function (value?: any): IPromise<any> {
        let additionalArgs = arrSlice(arguments, 1);

        return safe(_isPromise, [ value ]).v ? value : newPromise((resolve) => {
            //#ifdef DEBUG
            _debugLog(STR_PROMISE, "Resolving Promise");
            //#endif
            resolve(value);
        }, additionalArgs);
    };
}

/**
 * @ignore
 * @internal
 * Return a promise like object that is rejected with the given reason.
 * @param newPromise - The delegate function used to create a new promise object
 * @param reason - The rejection reason
 * @param additionalArgs - Any additional arguments that should be passed to the delegate to assist with the creation of
 * the new promise instance.
 */
/*#__NO_SIDE_EFFECTS__*/
export function _createRejectedPromise(newPromise: PromiseCreatorFn): <T>(reason: any, ...additionalArgs: any) => IPromise<T> {
    return function <T>(reason: any): IPromise<T> {
        let additionalArgs = arrSlice(arguments, 1);
        return newPromise((_resolve, reject) => {
            //#ifdef DEBUG
            _debugLog(String(this), "Rejecting Promise");
            //#endif
            reject(reason);
        }, additionalArgs);
    };
}

/**
 * @ignore
 * @internal
 * @since 0.5.0
 * Returns a function which when called will return a new Promise object that resolves to an array of
 * IPromiseResults from the input promises. The returned promise will resolve when all of the inputs'
 * promises have resolved or rejected, or if the input contains no promises. It will resolve only after
 * all input promises have been fulfilled (resolve or rejected).
 * @param newPromise - The delegate function used to create a new promise object the new promise instance.
 * @returns A function to create a promise that will be resolved when all arguments are resolved.
 */
/*#__NO_SIDE_EFFECTS__*/
export function _createAllSettledPromise(newPromise: PromiseCreatorFn): ICachedValue<<T extends readonly unknown[] | []>(input: T, timeout?: number) => IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>> {
    return createCachedValue(function <T>(input: T, ..._args: any[]): IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }> {
        let additionalArgs = arrSlice(arguments, 1);
        return newPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>((resolve, reject) => {
            let values: { -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; } = [] as any;

            // The promise is resolved once every item is settled
            _awaitItems(input, reject, (value, idx) => {
                (values as any)[idx] = {
                    status: "fulfilled",
                    value: value
                };
                return true;
            }, (reason, idx) => {
                (values as any)[idx] = {
                    status: REJECTED,
                    reason: reason
                };
                return true;
            }, () => {
                resolve(values);
            });
        }, additionalArgs);
    });
}

/**
 * @ignore
 * @internal
 * @since 0.5.0
 * Returns a function takes an iterable of promises as input and returns a single Promise.
 * This returned promise settles with the eventual state of the first promise that settles.
 * @description The returned promise is one of the promise concurrency methods. It's useful when you want
 * the first async task to complete, but do not care about its eventual state (i.e. it can either succeed
 * or fail).
 * @param newPromise - The delegate function used to create a new promise object the new promise instance.
 * @returns A function to create a promise that will resolve when the first promise to settle is fulfilled,
 * and rejects if the first promise to settle is rejected. The returned promise remains pending forever
 * if the iterable passed is empty. If the iterable passed is non-empty but contains no pending promises,
 * the returned promise is still settled.
 */
/*#__NO_SIDE_EFFECTS__*/
export function  _createRacePromise(newPromise: PromiseCreatorFn): ICachedValue<<T extends readonly unknown[] | []>(values: T, timeout?: number) => IPromise<AwaitedValue<T[number]>>> {
    return createCachedValue(function <T extends readonly unknown[] | []>(input: T, ..._args: any[]): IPromise<AwaitedValue<T[number]>> {
        let additionalArgs = arrSlice(arguments, 1);
        return newPromise<AwaitedValue<T[number]>>((resolve, reject) => {
            // The first item to settle settles the promise, which ignores any later call of resolve or reject (as
            // there is no onDone, what they return isn't used)
            _awaitItems(input, reject, resolve, reject);
        }, additionalArgs);
    });
}

/**
 * @internal
 * @ignore
 * @since 0.5.0
 * Returns a function takes an iterable of promises as input and returns a single Promise.
 * This returned promise fulfills when any of the input's promises fulfills, with this first fulfillment
 * value. It rejects when all of the input's promises reject (including when an empty iterable is passed),
 * with an AggregateError containing an array of rejection reasons.
 * @param newPromise - The delegate function used to create a new promise object the new promise instance.
 * @returns A function to create a promise that will resolve when the any of the input's promises fulfills,
 * with this first fulfillment value. It rejects when all of the input's promises reject (including when
 * an empty iterable is passed), with an AggregateError containing an array of rejection reasons.
 */
/*#__NO_SIDE_EFFECTS__*/
export function  _createAnyPromise(newPromise: PromiseCreatorFn): ICachedValue<<T extends readonly unknown[] | []>(values: T) => IPromise<AwaitedValue<T[number]>>> {
    return createCachedValue(function <T extends readonly unknown[] | []>(input: T, ..._args: any[]): IPromise<AwaitedValue<T[number]>> {
        let additionalArgs = arrSlice(arguments, 1);
        return newPromise<AwaitedValue<T[number]>>((resolve, reject) => {
            let theErrors: Array<any> = [];

            // The first item to be fulfilled resolves the promise, which is rejected once every item is rejected
            // (or when there are none)
            _awaitItems(input, reject, (value) => {
                resolve(value);
            }, (reason, idx) => {
                theErrors[idx] = reason;
                return true;
            }, () => {
                reject(_createAggregateError(theErrors));
            });
        }, additionalArgs);
    });
}
