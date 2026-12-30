/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { isFunction } from "@nevware21/ts-utils";
import { IPromise } from "../interfaces/IPromise";
import { PromiseExecutor } from "../interfaces/types";
import { _createFollower, _getAwaitWith, _IAwaitPromise, _runExecutor } from "./base";
import { _isMaxSyncDepth, _runSyncItem } from "./itemProcessor";
import { createPromise } from "./promise";

/**
 * @ignore
 * @internal
 * Creates a follower for a thenable (see _FollowerFn), whose `then()` returns a promise of the current implementation (see
 * createPromise), by default a native promise. The handler for the state of the thenable is called synchronously, as the
 * sync promise of _createFollower calls it, but only the implementation says when the callbacks of the promise that is
 * returned are called. Only the ES2015 build uses it, as a bundle of that build then doesn't include this package's own
 * promise implementation to wait for a value. The `then()` runs the executor, so it must only be called once.
 * @param executor - Settles with the thenable, or its value or reason
 */
export function _createPromiseFollower(executor: PromiseExecutor<any>): { then: (onFulfilled?: any, onRejected?: any) => IPromise<any> } {
    return {
        then: (onFulfilled, onRejected) => {
            let resolve: (value: any) => void;
            let reject: (reason: any) => void;

            // As for the then() of a promise, a handler that isn't a function is ignored, so the state is passed on
            const _handleWith = (handler: any, isReject?: boolean) => (value: any) => {
                const _runHandler = () => {
                    let result = value;
                    let isFailed = isReject;

                    if (isFunction(handler)) {
                        try {
                            result = handler(value);
                            isFailed = false;
                        } catch (e) {
                            result = e;
                            isFailed = true;
                        }
                    }

                    if (isFailed) {
                        reject(result);
                    } else {
                        // As for a sync promise, a thenable that the handler returns is followed at once, and rejects when
                        // it is a cycle, which a native promise would follow forever, or when it (or a thenable that it
                        // resolves with) is the promise itself
                        _runExecutor((res) => res(result), resolve, reject, thePromise);
                    }
                };

                // A thenable can call back synchronously from a handler of another one (e.g. in doWhileAsync), so the
                // number of handlers that run within each other is limited, as it is for a sync promise. The next one
                // then runs from a promise, once the call stack has unwound
                _isMaxSyncDepth() ? createPromise<void>((next) => {
                    next();
                }).then(() => _runSyncItem(_runHandler)) : _runSyncItem(_runHandler);
            };

            // The promise is created before the executor runs, so the functions that create it aren't on the call stack
            // while the handler runs. That leaves more of the stack for each level of the maximum depth (e.g. in a web
            // worker, which in Chrome has less than half of the stack of a page)
            const thePromise = createPromise<any>((res, rej) => {
                resolve = res;
                reject = rej;
            });

            _runExecutor(executor, _handleWith(onFulfilled), _handleWith(onRejected, true));

            return thePromise;
        }
    };
}

/**
 * @ignore
 * @internal
 * Returns the promise to wait for a value with, or null when the value isn't a thenable (see _getAwaitWith). When a new
 * promise is needed the ES5 build creates a sync promise, and the ES2015 build one with createPromise
 * @param value - The value to wait for
 */
export function _getAwaitPromise(value: any): _IAwaitPromise | null {
    //#if ES_VERSION < 2015
    return _getAwaitWith(value, _createFollower);
    //#else
    // Source that isn't pre-processed has both blocks, and only uses the one above
    // eslint-disable-next-line no-unreachable
    return _getAwaitWith(value, _createPromiseFollower);
    //#endif
}
