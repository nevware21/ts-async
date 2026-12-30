/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { arrForEach, isNumber, isUndefined, scheduleMicrotask, scheduleTimeout } from "@nevware21/ts-utils";
import { IPromise } from "../interfaces/IPromise";
import { PromiseExecutor } from "../interfaces/types";
import { _normalizeTimeoutValue } from "../internal/timeout_helpers";

export type PromisePendingProcessor = (pending: PromisePendingFn[]) => void;
export type PromisePendingFn = () => void;
export type PromiseCreatorFn = <T, TResult2 = never>(newExecutor: PromiseExecutor<T>, ...extraArgs: any) => IPromise<T | TResult2>;

/**
 * @internal
 * @ignore
 * The default value used by {@link setMaxSyncPromiseChainDepth}, see {@link _maxSyncChainDepth}
 */
const DEFAULT_MAX_SYNC_CHAIN_DEPTH = 200;

/**
 * @internal
 * @ignore
 * The currently configured maximum number of consecutive promise reaction continuations that will be
 * executed synchronously (in the same call stack) before a microtask "hop" is forced, see
 * {@link setMaxSyncPromiseChainDepth}.
 */
let _maxSyncChainDepth = DEFAULT_MAX_SYNC_CHAIN_DEPTH;

/**
 * @internal
 * @ignore
 * Tracks how many promise reaction continuations have been executed consecutively within the current
 * synchronous call stack. This is incremented immediately before, and decremented immediately after,
 * invoking a pending continuation, so it behaves as a simple call-stack depth counter -- it is restored
 * back to its previous value once any nested (recursively chained) continuations have unwound, and it
 * is always back at zero by the time any genuine asynchronous callback (a timer, microtask or idle
 * callback) is invoked, as the JS call stack is guaranteed to be empty at that point.
 */
let _syncChainDepth = 0;

/**
 * Sets the maximum number of consecutive promise reaction continuations (chained `then`/`catch`/`finally`
 * handlers becoming ready to run) that will be executed synchronously, within the same JavaScript call
 * stack, before this library forces an async "hop" (a microtask; or a 0ms timeout when the detection of fake
 * timers is enabled and they are active, see {@link setDisableFakeTimersDetection}) to unwind the stack
 * before continuing. This is a safety-net against unbounded call-stack growth (and eventual
 * `RangeError: Maximum call stack size exceeded`) which could otherwise occur when synchronously resolving
 * very deep or recursively chained promises, or a "hostile" thenable whose `then()` implementation resolves
 * itself recursively and synchronously.
 * The depth is only ever consumed while continuations are being run synchronously (eg. via
 * {@link createSyncPromise}, or once an asynchronous processor's own timer / microtask / idle callback
 * has already fired). When the limit is exceeded, the current continuation is deferred so the stack can
 * unwind; this means very deep / recursive "sync" chains may yield asynchronously. The depth is
 * automatically restored (effectively "reset") once execution returns to, or is resumed from, a genuine
 * asynchronous boundary.
 *
 * The limit also applies to the callbacks that `doAwait`, `doAwaitResponse`, `doFinally`, `iterForOfAsync`,
 * `doWhileAsync` and `arrForEachAsync` call for a thenable that isn't a promise. In the ES2015 build of this package that
 * hop is a promise that `createPromise` creates (by default a native promise, so a microtask, also when the detection of
 * fake timers is enabled), so with `setCreatePromiseImpl(createIdlePromise)` each hop waits for the runtime to be idle.
 * @since 0.7.0
 * @group Promise
 * @param maxDepth - The maximum number of consecutive synchronous continuations to allow before forcing
 * an asynchronous (microtask) hop. Defaults to 200 when omitted / non-numeric. Passing zero or a negative
 * value disables the guard so that continuations are always executed synchronously (the previous,
 * unbounded, behavior) -- this is not recommended other than for compatibility purposes.
 * @example
 * ```ts
 * // Reduce the depth for more constrained environments
 * setMaxSyncPromiseChainDepth(50);
 *
 * // Disable the guard (not recommended)
 * setMaxSyncPromiseChainDepth(0);
 *
 * // Restore the default
 * setMaxSyncPromiseChainDepth(200);
 * ```
 */
export function setMaxSyncPromiseChainDepth(maxDepth?: number): void {
    _maxSyncChainDepth = isNumber(maxDepth) ? maxDepth : DEFAULT_MAX_SYNC_CHAIN_DEPTH;
}

/**
 * @internal
 * @ignore
 * When `true`, {@link _scheduleCallback} checks for a patched `setTimeout.clock`, see
 * {@link setDisableFakeTimersDetection}.
 */
let _detectFakeTimers: boolean;

/**
 * Enables or disables this library's detection of Sinon-style fake timers (a patched `setTimeout` exposing
 * a `.clock` property), which is only for tests and is disabled by default (v0.7.0 enabled it by default).
 *
 * While it is enabled and fake timers are active, a deferred callback (eg. of `createAsyncPromise`) runs
 * from a `0ms` timeout instead of a microtask, so `clock.tick()` runs it. A test needs this when:
 * - It relies on `clock.tick()` to run the callbacks and its fake timers don't fake `queueMicrotask` (which Sinon
 * only does by default from v19, and never in a web worker).
 * - It expects each callback of a chain to wait for its own timeout.
 * - A callback runs the clock itself (eg. it calls `clock.tick()`), as Sinon then runs the faked microtasks that it
 * is already running again, including this callback.
 *
 * While it is disabled a deferred callback (eg. of `createAsyncPromise` without a timeout above zero) always runs
 * from a microtask, so a test with fake timers must call `setBypassLazyCache(true)` (from `@nevware21/ts-utils`)
 * for the current `queueMicrotask` to be used, as it is otherwise cached: `clock.tick()` then also runs the
 * callback when the fake timers include `queueMicrotask`. When more than about 1000 faked microtasks run without the
 * clock moving on (eg. a long chain), Sinon throws an error, unless the test raises its `loopLimit` option.
 * @since 0.7.0
 * @group Promise
 * @param disable - When `false` (or any other falsy value except `undefined`), enables the detection. When `true`
 * (or any other truthy value), disables it so a patched `setTimeout.clock` is ignored. When `undefined`, restores
 * the default (detection disabled).
 * @example
 * ```ts
 * // Enable the detection for a test, so clock.tick() runs the callbacks of createAsyncPromise
 * setDisableFakeTimersDetection(false);
 *
 * // Disable it -- a patched setTimeout.clock is ignored
 * setDisableFakeTimersDetection(true);
 *
 * // Restore the default (detection disabled)
 * setDisableFakeTimersDetection();
 * ```
 */
export function setDisableFakeTimersDetection(disable?: boolean): void {
    _detectFakeTimers = !isUndefined(disable) && !disable;
}

/**
 * @internal
 * @ignore
 * Schedules the callback to run in a microtask.
 * To support tests which enable it (see {@link setDisableFakeTimersDetection}), it uses a 0ms timeout instead when
 * Sinon fake timers are active (they expose their clock as `setTimeout.clock`), so ticking the fake clock runs the
 * callback also when `queueMicrotask` isn't faked.
 * @param callback - The function to call
 */
function _scheduleCallback(callback: () => void): void {
    if (_detectFakeTimers && (setTimeout as any).clock) {
        scheduleTimeout(callback, 0);
    } else {
        scheduleMicrotask(callback);
    }
}

/**
 * @internal
 * @ignore
 * Returns whether the configured maximum ({@link setMaxSyncPromiseChainDepth}) of consecutive synchronous
 * continuations has been reached, so the next one must be deferred to let the call stack unwind
 */
export function _isMaxSyncDepth(): boolean {
    return _maxSyncChainDepth > 0 && _syncChainDepth >= _maxSyncChainDepth;
}

/**
 * @internal
 * @ignore
 * Executes the given continuation, tracking how many consecutive synchronous continuations have been executed
 * (see {@link _isMaxSyncDepth})
 * @param fn - The continuation to execute
 */
export function _runSyncItem(fn: PromisePendingFn): void {
    _syncChainDepth++;
    try {
        fn();
    } catch (e) {
        // Don't let 1 failing handler break all others
        // TODO: Add some form of error reporting (i.e. Call any registered JS error handler so the error is reported)
    } finally {
        _syncChainDepth--;
    }
}

/**
 * @internal
 * @ignore
 * Defers the given pending continuation via a microtask (or a 0ms timeout when fake timers are detected, see
 * {@link _scheduleCallback}) so the call stack can unwind; the depth is naturally back at zero by the time that
 * deferred continuation actually runs.
 * @param fn - The pending continuation to defer
 */
function _deferItem(fn: PromisePendingFn): void {
    _scheduleCallback(() => {
        syncItemProcessor([ fn ]);
    });
}

/**
 * @internal
 * @ignore
 * An item processor that processes all of the pending items synchronously, unless the maximum depth has been reached (see
 * {@link _isMaxSyncDepth}), where each of them is deferred. This is checked once, as {@link _runSyncItem} restores the
 * depth after each item, so that check needs no additional function on the call stack while an item runs
 * @param pending - The pending continuations to execute
 */
export function syncItemProcessor(pending: PromisePendingFn[]): void {
    arrForEach(pending, _isMaxSyncDepth() ? _deferItem : _runSyncItem);
}

/**
 * @internal
 * @ignore
 * Return an item processor that processes all of the pending items asynchronously using the optional timeout.
 * @param timeout - Optional timeout to wait before processing the items, defaults to zero.
 * @return An item processor
 */
export function timeoutItemProcessor(timeout?: number): (pending: PromisePendingFn[]) => void {
    let timeoutValue = _normalizeTimeoutValue(timeout);
    let hasTimeout = isNumber(timeoutValue);
    let callbackTimeout = hasTimeout ? (timeoutValue as number) : 0;

    return (pending: PromisePendingFn[]) => {
        function _processPending() {
            syncItemProcessor(pending);
        }

        if (hasTimeout && callbackTimeout > 0) {
            scheduleTimeout(_processPending, callbackTimeout);
        } else {
            _scheduleCallback(_processPending);
        }
    }
}
