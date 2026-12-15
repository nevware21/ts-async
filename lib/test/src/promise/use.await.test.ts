/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { getGlobal, objHasOwn, isWebWorker, isNode, scheduleTimeout, dumpObj, arrForEach, objForEachKey, setBypassLazyCache, CreateIteratorContext, isPromiseLike, setDefaultIdleTimeout } from "@nevware21/ts-utils";
import { PolyPromise } from "../../../src/polyfills/promise";
import { createAsyncAllPromise, createAsyncAllSettledPromise, createAsyncAnyPromise, createAsyncPromise, createAsyncRacePromise, createAsyncRejectedPromise, createAsyncResolvedPromise } from "../../../src/promise/asyncPromise";
import { setPromiseDebugState } from "../../../src/promise/debug";
import { createIdleAllPromise, createIdleAllSettledPromise, createIdleAnyPromise, createIdlePromise, createIdleRacePromise, createIdleRejectedPromise, createIdleResolvedPromise } from "../../../src/promise/idlePromise";
import { IPromise } from "../../../src/interfaces/IPromise";
import { _clearPromiseCache, createNativeAllPromise, createNativeAllSettledPromise, createNativeAnyPromise, createNativePromise, createNativeRacePromise, createNativeRejectedPromise, createNativeResolvedPromise } from "../../../src/promise/nativePromise";
import { createSyncAllPromise, createSyncAllSettledPromise, createSyncAnyPromise, createSyncPromise, createSyncRacePromise, createSyncRejectedPromise, createSyncResolvedPromise } from "../../../src/promise/syncPromise";
import { PromiseExecutor } from "../../../src/interfaces/types";
import { createAllPromise, createPromise, setCreatePromiseImpl, createAllSettledPromise, createResolvedPromise, createRejectedPromise, createRacePromise, createAnyPromise } from "../../../src/promise/promise";
import { createIterator } from "@nevware21/ts-utils";
import { createIterable } from "@nevware21/ts-utils";
import { IPromiseResult } from "../../../src/interfaces/IPromiseResult";
import { createTimeoutPromise } from "../../../src/promise/timeoutPromise";

function _expectException(cb: () => void, message: string) {
    try {
        cb();
        assert.ok(false, "expected an exception to be thrown with undefined");
    } catch(e) {
        assert.ok(e.message.indexOf(message) != -1, "Expected the exception message to include [" + message + "] as the reason for failure was [" + dumpObj(e) + "]");
    }
}

async function _expectTypeErrorRejection(promise: PromiseLike<any>, name: string) {
    let fulfilled = false;
    let rejection: any = null;
    try {
        await promise;
        fulfilled = true;
    } catch (e) {
        rejection = e;
    }

    assert.ok(!fulfilled, "Expected the promise for " + name + " to be rejected");
    assert.ok(rejection instanceof TypeError, "Expected the promise for " + name + " to be rejected with a TypeError, not [" + dumpObj(rejection) + "]");
}

let _unhandledEvents: any[] = [];
function _unhandledrejection(event: any) {
    let prefix = "";
    if (arguments.length > 1) {
        prefix = arguments[1].toString() + " :: ";
    }

    _unhandledEvents.push(prefix + dumpObj(event));
    //console.log("Unhandled Rejection received: " + prefix + dumpObj(event));
}

function _unhandledNodeRejection(reason: any, promise: any) {
    let found = false;
    // The combination of node and mocha seems to cause any process.emit events to get duplicated (emitted twice)
    arrForEach(_unhandledEvents, (evt) => {
        if (evt.promise === promise) {
            found = true;
            return -1;
        }
    });

    if (!found) {
        //let prefix = promise.toString() + " :: ";
        _unhandledEvents.push({
            reason,
            promise
        });
        //console.log("Unhandled Node Rejection received: " + prefix + dumpObj(reason));
    }
}

interface TestDefinition {
    creator: <T>(executor: PromiseExecutor<T>) => IPromise<T>;
    resolved: <T>(value: T | PromiseLike<T>) => IPromise<Awaited<T>>;
    rejected: <T>(reason: any) => IPromise<T>;
    creatorAllSettled: <T>(values: Iterable<T | PromiseLike<T>>, timeout?: number) => IPromise<IPromiseResult<Awaited<T>>[]>;
    creatorRace: <T>(values: Iterable<T | PromiseLike<T>>, timeout?: number) => IPromise<Awaited<T>>;
    creatorAny: <T>(values: Iterable<T | PromiseLike<T>>, timeout?: number) => IPromise<Awaited<T>>;
    creatorAll: <T>(input: Iterable<T | PromiseLike<T>>) => IPromise<Awaited<T>[]>;
    checkState: boolean;
    checkChainedState: boolean;
}

type TestImplementations = { [key: string]: TestDefinition };

let testImplementations: TestImplementations = {
    "system": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return new Promise<T>(executor);
        },
        resolved: Promise.resolve.bind(Promise),
        rejected: Promise.reject.bind(Promise),
        creatorAllSettled: Promise.allSettled.bind(Promise),
        creatorRace: Promise.race.bind(Promise),
        creatorAny: (Promise as any)["any"].bind(Promise),
        creatorAll: Promise.all.bind(Promise),
        checkState: false,
        checkChainedState: false
    },
    "native": {
        creator: createNativePromise,
        resolved: createNativeResolvedPromise,
        rejected: createNativeRejectedPromise,
        creatorAllSettled: createNativeAllSettledPromise,
        creatorRace: createNativeRacePromise,
        creatorAny: createNativeAnyPromise,
        creatorAll: createNativeAllPromise,
        checkState: true,
        checkChainedState: false
    },
    "no-native": {
        creator: createNativePromise,
        resolved: createNativeResolvedPromise,
        rejected: createNativeRejectedPromise,
        creatorAllSettled: createNativeAllSettledPromise,
        creatorRace: createNativeRacePromise,
        creatorAny: createNativeAnyPromise,
        creatorAll: createNativeAllPromise,
        checkState: true,
        checkChainedState: false
    },
    "async": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createAsyncPromise<T>(executor, 1);
        },
        resolved: createAsyncResolvedPromise,
        rejected: createAsyncRejectedPromise,
        creatorAllSettled: createAsyncAllSettledPromise,
        creatorRace: createAsyncRacePromise,
        creatorAny: createAsyncAnyPromise,
        creatorAll: createAsyncAllPromise,
        checkState: true,
        checkChainedState: true
    },
    "idle": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createIdlePromise<T>(executor, 10);
        },
        resolved: createIdleResolvedPromise,
        rejected: createIdleRejectedPromise,
        creatorAllSettled: createIdleAllSettledPromise,
        creatorRace: createIdleRacePromise,
        creatorAny: createIdleAnyPromise,
        creatorAll: createIdleAllPromise,
        checkState: true,
        checkChainedState: true
    },
    "idle-def": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createIdlePromise<T>(executor);
        },
        resolved: createIdleResolvedPromise,
        rejected: createIdleRejectedPromise,
        creatorAllSettled: createIdleAllSettledPromise,
        creatorRace: createIdleRacePromise,
        creatorAny: createIdleAnyPromise,
        creatorAll: createIdleAllPromise,
        checkState: true,
        checkChainedState: true
    },
    "sync": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createSyncPromise<T>(executor);
        },
        resolved: createSyncResolvedPromise,
        rejected: createSyncRejectedPromise,
        creatorAllSettled: createSyncAllSettledPromise,
        creatorRace: createSyncRacePromise,
        creatorAny: createSyncAnyPromise,
        creatorAll: createSyncAllPromise,
        checkState: true,
        checkChainedState: true
    },
    "polyfill": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return new PolyPromise(executor);
        },
        resolved: PolyPromise.resolve,
        rejected: PolyPromise.reject,
        creatorAllSettled: PolyPromise.allSettled,
        creatorRace: PolyPromise.race,
        creatorAny: PolyPromise.any,
        creatorAll: PolyPromise.all,
        checkState: true,
        checkChainedState: true
    },
    "default": {
        creator: createPromise,
        resolved: createResolvedPromise,
        rejected: createRejectedPromise,
        creatorAllSettled: createAllSettledPromise,
        creatorRace: createRacePromise,
        creatorAny: createAnyPromise,
        creatorAll: createAllPromise,
        checkState: false,
        checkChainedState: false
    }
}

function _log(message: string) {
    if (console && console.log) {
        //console.log(message);
    }
}

describe("Validate Promise Await Usage tests", async () => {
    objForEachKey(testImplementations, (testKey, definition) => {
        describe(`Testing [${testKey}] promise implementation`, function () {
            if (testKey === "idle") {
                // Extend the default timeout for idle tests as requestIdleCallback
                // without a deadline can be deferred in headless browsers
                this.timeout(30000);
            }
    
            batchTests(testKey, definition);
        });
    });
});

describe("Native promise helpers when the global Promise is the PolyPromise class", () => {
    afterEach(() => {
        _clearPromiseCache(true);
    });

    it("create PolyPromise instances that report their own state", async () => {
        let globalObj = getGlobal() as any;
        let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");
        let resolved: IPromise<number>;
        let rejected: IPromise<number>;
        let pending: IPromise<number>;

        // As the polyfills do on a runtime without a native Promise: a PolyPromise instance already has a state property
        _clearPromiseCache(true);
        Object.defineProperty(globalObj, "Promise", { value: PolyPromise, configurable: true, writable: true });
        try {
            resolved = createNativePromise<number>((resolve) => {
                resolve(42);
            });
            rejected = createNativePromise<number>((resolve, reject) => {
                reject(new Error("Rejected"));
            });
            pending = createNativePromise<number>(() => {
                // Never settles
            });
        } finally {
            if (promiseDesc) {
                Object.defineProperty(globalObj, "Promise", promiseDesc);
            } else {
                delete globalObj["Promise"];
            }
        }

        assert.ok(resolved instanceof PolyPromise, "Expected the global PolyPromise class to be used");
        assert.equal(await resolved, 42);
        assert.equal(resolved.state, "resolved");
        assert.equal(await rejected.catch((e) => e.message), "Rejected");
        assert.equal(rejected.state, "rejected");
        assert.equal(pending.state, "pending");
    });

    it("create PolyPromise instances whose state an older version of createNativePromise can redefine", async () => {
        // An older version of this package (e.g. one that another library bundles) defines the state of each promise
        // that its createNativePromise creates with the global Promise class, which is the PolyPromise class once the
        // polyfills install it on a runtime without a native Promise
        let thePromise: any = new PolyPromise<number>((resolve) => {
            resolve(42);
        });
        let olderState = "pending";
        Object.defineProperty(thePromise, "state", {
            get: () => olderState
        });

        assert.equal(thePromise.state, "pending");
        assert.equal(await thePromise, 42);
    });

    it("define the state of a promise that only inherits a state property", async () => {
        let globalObj = getGlobal() as any;
        let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");
        let NativePromise = Promise;
        // A Promise class whose promises inherit a state property that isn't their state
        let protoWithState = Object.create(NativePromise.prototype, {
            state: { value: "inherited", configurable: true }
        });
        let TestPromise: any = function (executor: any) {
            let thePromise = new NativePromise(executor);
            Object.setPrototypeOf(thePromise, protoWithState);
            return thePromise;
        };
        TestPromise.prototype = protoWithState;
        let resolved: IPromise<number>;
        let pending: IPromise<number>;

        _clearPromiseCache(true);
        Object.defineProperty(globalObj, "Promise", { value: TestPromise, configurable: true, writable: true });
        try {
            resolved = createNativePromise<number>((resolve) => {
                resolve(42);
            });
            pending = createNativePromise<number>(() => {
                // Never settles
            });
        } finally {
            if (promiseDesc) {
                Object.defineProperty(globalObj, "Promise", promiseDesc);
            } else {
                delete globalObj["Promise"];
            }
        }

        assert.ok(resolved instanceof TestPromise, "Expected the global Promise class to be used");
        assert.equal(await resolved, 42);
        assert.equal(resolved.state, "resolved");
        assert.equal(pending.state, "pending");
    });

    it("keep the state of a promise that has its own state property", async () => {
        let globalObj = getGlobal() as any;
        let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");
        let NativePromise = Promise;
        // A Promise class whose promises have their own state property, which can't be redefined, as the promises of
        // the PolyPromise class of v0.7.0
        let TestPromise: any = function (executor: any) {
            let thePromise = new NativePromise(executor);
            Object.defineProperty(thePromise, "state", {
                get: () => "own"
            });
            return thePromise;
        };
        TestPromise.prototype = NativePromise.prototype;
        let resolved: IPromise<number>;

        _clearPromiseCache(true);
        Object.defineProperty(globalObj, "Promise", { value: TestPromise, configurable: true, writable: true });
        try {
            resolved = createNativePromise<number>((resolve) => {
                resolve(42);
            });
        } finally {
            if (promiseDesc) {
                Object.defineProperty(globalObj, "Promise", promiseDesc);
            } else {
                delete globalObj["Promise"];
            }
        }

        assert.equal(resolved.state, "own", "Expected the promise to keep its own state");
        assert.equal(await resolved, 42);
    });
});

describe("Any helpers on a runtime without AggregateError", () => {
    let globalObj = getGlobal() as any;
    let aggregateDesc: PropertyDescriptor;

    beforeEach(() => {
        aggregateDesc = Object.getOwnPropertyDescriptor(globalObj, "AggregateError");
    });

    afterEach(() => {
        _restoreAggregateError();
    });

    function _restoreAggregateError() {
        if (aggregateDesc) {
            Object.defineProperty(globalObj, "AggregateError", aggregateDesc);
        } else {
            delete globalObj["AggregateError"];
        }
    }

    /**
     * Waits for the promise to settle, for at most the time given, and returns its rejection reason (or a message
     * when it is fulfilled or doesn't settle), so a promise that never settles fails the test, which then restores
     * the global AggregateError
     */
    function _getRejectionWithin(promise: PromiseLike<any>, timeout: number): PromiseLike<any> {
        return new Promise<any>((resolve) => {
            let timer = scheduleTimeout(() => {
                resolve("The promise didn't settle within " + timeout + " ms");
            }, timeout);
            promise.then(() => {
                timer.cancel();
                resolve("The promise was fulfilled");
            }, (reason) => {
                timer.cancel();
                resolve(reason);
            });
        });
    }

    function _checkPackageError(rejection: any, reasons: any[], name: string) {
        assert.ok(rejection instanceof Error, "Expected the promise to be rejected with an Error for " + name + " - " + dumpObj(rejection));
        assert.equal(rejection.name, "AggregateError");
        assert.equal(rejection.message, "All promises were rejected");
        assert.equal(rejection.errors.length, reasons.length);
        for (let lp = 0; lp < reasons.length; lp++) {
            assert.ok(rejection.errors[lp] === reasons[lp], "Expected reason " + lp + " for " + name);
        }

        if (aggregateDesc && aggregateDesc.value) {
            assert.ok(!(rejection instanceof aggregateDesc.value), "Expected the package's own error class for " + name);
        }
    }

    it("reject with an error named AggregateError that holds the reasons", async () => {
        // A reason that can't be converted to a string
        let noToString = Object.create(null);

        // The sync helper rejects within the call, so the global is restored before waiting
        Object.defineProperty(globalObj, "AggregateError", { value: undefined, configurable: true, writable: true });
        let thePromise = createSyncAnyPromise([ createSyncRejectedPromise("rejected1"), createSyncRejectedPromise(noToString) ]);
        _restoreAggregateError();

        _checkPackageError(await _getRejectionWithin(thePromise, 1000), [ "rejected1", noToString ], "the sync helper");
    });

    it("reject with an error named AggregateError when the global AggregateError isn't a constructor", async () => {
        // e.g. an element with this id in an older browser, or a page's own function that throws
        let notAConstructor: any[] = [
            {},
            "AggregateError",
            function () {
                throw new Error("Not a constructor");
            }
        ];

        for (let lp = 0; lp < notAConstructor.length; lp++) {
            Object.defineProperty(globalObj, "AggregateError", { value: notAConstructor[lp], configurable: true, writable: true });
            let syncPromise = createSyncAnyPromise([ createSyncRejectedPromise("rejected1") ]);
            let emptyPromise = createSyncAnyPromise([]);
            // The async helper creates the error once the rejection is processed, so the global stays replaced until
            // it settles (or the time runs out)
            let asyncRejection = await _getRejectionWithin(createAsyncAnyPromise([ createAsyncRejectedPromise("rejected2") ]), 1000);
            _restoreAggregateError();

            _checkPackageError(await _getRejectionWithin(syncPromise, 1000), [ "rejected1" ], "the sync helper with value " + lp);
            _checkPackageError(await _getRejectionWithin(emptyPromise, 1000), [], "an empty input with value " + lp);
            _checkPackageError(asyncRejection, [ "rejected2" ], "the async helper with value " + lp);
        }
    });
});

function batchTests(testKey: string, definition: TestDefinition) {

    let createNewPromise = definition.creator;
    let createRejectedPromise = definition.rejected;
    let createAllSettledPromise = definition.creatorAllSettled;
    let createResolvedPromise = definition.resolved;
    let createRacePromise = definition.creatorRace;
    let createAnyPromise = definition.creatorAny;
    let createAllPromise = definition.creatorAll;
    let checkState = definition.checkState;
    let checkChainedState = definition.checkChainedState;

    beforeEach(() => {
        createNewPromise = definition.creator;
        createRejectedPromise = definition.rejected;
        createAllSettledPromise = definition.creatorAllSettled;
        createResolvedPromise = definition.resolved;
        createAnyPromise = definition.creatorAny;
        createAllPromise = definition.creatorAll;
        checkState = definition.checkState;
        checkChainedState = definition.checkChainedState;

        _unhandledEvents = [];
        function _debug(id: string, message: string) {
            //console && console.log && console.log("Debug[" + id + "]:" + message);
        }

        if (testKey === "default") {
            setCreatePromiseImpl(null as any);
        } else {
            setCreatePromiseImpl(definition.creator);
        }

        // Use test hook to clear the promise caches
        _clearPromiseCache(testKey !== "no-native");

        setPromiseDebugState(true, _debug);
        
        // Disable lazy caching
        setBypassLazyCache(true);
        setDefaultIdleTimeout(100);

        if (!isNode()) {
            let gbl = getGlobal();
            if (gbl && (objHasOwn(gbl, "onunhandledrejection") || isWebWorker())) {
                gbl.addEventListener("unhandledrejection", _unhandledrejection);
            }
        } else {
            //EventEmitter.captureRejections = false;
            //console.log("Adding Node Rejection Listener");
            process.on("unhandledRejection", _unhandledNodeRejection);
        }
    });

    afterEach(() => {
        setPromiseDebugState(false);
        if (!isNode()) {
            let gbl = getGlobal();
            if (gbl && (objHasOwn(gbl, "onunhandledrejection") || isWebWorker())) {
                gbl.removeEventListener("unhandledrejection", _unhandledrejection);
            }
        } else {
            //console.log("Removing Node Rejection Listener");
            process.off("unhandledRejection", _unhandledNodeRejection);
        }
        
        // Re-Ensable lazy caching
        setBypassLazyCache(false);
    });

    it("Test promise with missing resolver", () => {
        _expectException(() => {
            createNewPromise(undefined as any);
        }, " is not a function");

        _expectException(() => {
            createNewPromise(null as any);
        }, " is not a function");
        
        _expectException(() => {
            createNewPromise(undefined as any);
        }, " is not a function");
    });

    it("Test promise with invalid resolver", () => {
        _expectException(() => {
            createNewPromise("Hello World" as any);
        }, " is not a function");

        _expectException(() => {
            createNewPromise(false as any);
        }, " is not a function");

        _expectException(() => {
            createNewPromise(true as any);
        }, " is not a function");
    });

    it("Test promise with an invalid resolver throws a TypeError synchronously", () => {
        arrForEach([ undefined, null, "Hello World", false, 42, {} ], (executor) => {
            let thrown: any = null;
            try {
                createNewPromise(executor as any);
            } catch (e) {
                thrown = e;
            }

            assert.ok(thrown instanceof TypeError, "Expected a TypeError to be thrown for a [" + typeof executor + "] executor, not [" + dumpObj(thrown) + "]");
            if (testKey !== "system") {
                // The message names the type of the value, without formatting the value itself (#586)
                assert.ok(thrown.message.indexOf("executor is not a function - " + typeof executor) !== -1,
                    "Expected the message to name the type [" + typeof executor + "], not [" + thrown.message + "]");
            }
        });
    });

    it("Test clearing the default promise creator", async () => {
        setCreatePromiseImpl(null as any);
        let promise = createPromise((resolve) => {
            resolve(12);
        });
    
        if (testKey !== "no-native") {
            assert.ok(promise instanceof Promise, "Check that it was a native Promise");
        } else {
            assert.ok(!(promise instanceof Promise), "Check that the async implementation was used when the native Promise is disabled");
        }
        
        assert.ok(isPromiseLike(promise), "Check that it was a native Promise");
        assert.equal(await promise, 12);
    });

    it("Test resolving promise asynchronously using then/catch with timeout", async () => {
        let resolvedValue: any = null;
        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;
        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            setTimeout(() => {
                executorResolved = true;
                resolve(42);
            }, 10);
        });

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have called the resolve");
        
        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
            return value;
        }, (value) => {
            rejectedValue = value;
        });

        assert.notEqual(chainedPromise as any, promise, "Expect that the chained promise is not the same as the original promise");

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise chain to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected yet");

        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "The State should still be pending");
        }

        if (checkChainedState) {
            // The chained promise should be pending
            assert.equal(chainedPromise.state, "pending", "The chained promises are also async promises and have a state");
        }

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have called the resolve");
        
        let result = await chainedPromise;

        if (checkState) {
            // The asynchronous promise should be resolved
            assert.equal(promise.state, "resolved", dumpObj(promise));
        }

        if (checkChainedState) {
            // The chained promise should be resolved
            assert.equal(chainedPromise.state, "resolved", "The chained promises are also async promises and have a state");
        }

        assert.equal(resolvedValue, 42, "Expected the promise chain to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected");
        assert.equal(result, resolvedValue, "Expected the promise to await with the resolved value");
    });

    it("Test resolving promise asynchronously using then/catch with timeout with finally", async () => {
        let resolvedValue: any = null;
        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;
        let finallyCalled = false;
        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            setTimeout(() => {
                executorResolved = true;
                resolve(42);
            }, 10);
        });

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have called the resolve");

        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
            return value;
        }, (value) => {
            rejectedValue = value;
        }).finally(() => {
            finallyCalled = true;
        });

        assert.notEqual(chainedPromise as any, promise, "Expect that the chained promise is not the same as the original promise");

        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "Check promise state");
        }

        if (checkChainedState) {
            // The asynchronous promise should be pending
            assert.equal(chainedPromise.state, "pending", "Check chained promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise chain to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected yet");
        assert.equal(finallyCalled, false, "finally should not have been called yet");

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have called the resolve");
        
        let result = await chainedPromise;

        assert.equal(resolvedValue, 42, "Expected the promise chain to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected");
        assert.equal(result, resolvedValue, "Expected the promise to await with the resolved value");
        assert.equal(finallyCalled, true, "finally should have been executed");

        if (checkState) {
            // The asynchronous promise should be resolved
            assert.equal(promise.state, "resolved", "Check promise state");
        }

        if (checkChainedState) {
            // The asynchronous promise should be resolved
            assert.equal(chainedPromise.state, "resolved", "Check chained promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
    });

    it("Test resolving promise asynchronously using then/catch with synchronous executor", async () => {
        let resolvedValue: any = null;
        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            resolve(42);
            executorResolved = true;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should not have called the resolve");
        assert.equal(resolvedValue, null, "Expected the promise chain to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected yet");

        if (checkState) {
            // The asynchronous promise should be resolved
            assert.equal(promise.state, "resolved", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
            return value;
        }).catch((value) => {
            rejectedValue = value;
        });

        assert.notEqual(chainedPromise as any, promise, "Expect that the chained promise is not the same as the original promise");

        if (testKey !== "sync") {
            // Should not be resolved or rejected yet as this should happen asynchronously
            assert.equal(resolvedValue, null, "Expected the promise chain to not yet be resolved");
            assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected");

            if (checkChainedState) {
                // The asynchronous promise should be pending
                assert.equal(chainedPromise.state, "pending", "Check promise state");
            }
    
            assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
                
        } else {
            // Should be resolved or rejected as this should happen synchronously
            assert.equal(resolvedValue, 42, "Expected the promise chain to be resolved already");
            assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected");

            if (checkChainedState) {
                // The asynchronous promise should be resolved
                assert.equal(chainedPromise.state, "resolved", "Check promise state");
            }
    
            assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
        }

        let result = await chainedPromise;

        assert.equal(resolvedValue, 42, "Expected the promise chain to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise chain to not be rejected");
        assert.equal(result, resolvedValue, "Expected the promise to await with the resolved value");

        if (checkChainedState) {
            // The asynchronous promise should be resolved
            assert.equal(chainedPromise.state, "resolved", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
    });

    it("Test rejecting asynchronous promise using timeout ", async () => {
        let resolvedValue: any = null;
        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            setTimeout(() => {
                executorResolved = true;
                reject(-42);
            }, 10);
        });

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have called the resolve");

        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
        
        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
            return value;
        }, (value) => {
            _log("Chained Promise catch " + dumpObj(value));
            rejectedValue = value;
            return value;
        }) as any;

        assert.notEqual(chainedPromise, promise, "Expect that the chained promise is not the same as the original promise");

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "Check promise state");
        }

        if (checkChainedState) {
            // The asynchronous promise should be pending
            assert.equal(chainedPromise.state, "pending", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let result = await chainedPromise;

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved");
        assert.equal(rejectedValue, -42, "Expected the promise to be rejected");
        assert.equal(result, rejectedValue, "Expected the promise to await with the rejected value");

        if (checkState) {
            // The asynchronous promise should be rejected
            assert.equal(promise.state, "rejected", "Check promise state");
        }

        if (checkChainedState) {
            // The asynchronous promise should be resolved
            assert.equal(chainedPromise.state, "resolved", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections - " + JSON.stringify(_unhandledEvents));
    });
       
    it("Test rejecting promise immediately ", async () => {

        let resolvedValue: any = null;
        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            reject(-42);
            executorResolved = true;
        });
        
        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should not have called the resolve");

        if (checkState) {
            // The asynchronous promise should be rejected
            assert.equal(promise.state, "rejected", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
            return value;
        }).catch((value) => {
            rejectedValue = value;
            return value;
        });

        assert.notEqual(chainedPromise, promise, "Expect that the chained promise is not the same as the original promise");

        if (testKey !== "sync") {
            // Should not be resolved or rejected yet as this should happen asynchronously
            assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
            assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

            if (checkChainedState) {
                // The asynchronous promise should be pending
                assert.equal(chainedPromise.state, "pending", "Check promise state");
            }
        } else {
            // Should already be resolved or rejected as this should happen synchronously
            assert.equal(resolvedValue, null, "Expected the promise to be resolved");
            assert.equal(rejectedValue, -42, "Expected the promise to be rejected already");
            if (checkChainedState) {
                // The asynchronous promise should be resolved
                assert.equal(chainedPromise.state, "resolved", "Check promise state");
            }
        }

        let result = await chainedPromise;

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved");
        assert.equal(rejectedValue, -42, "Expected the promise to be rejected");
        assert.equal(result, rejectedValue, "Expected the promise to await with the rejected value");

        if (checkState) {
            // The asynchronous promise should be rejected
            assert.equal(promise.state, "rejected", "Check promise state");
        }

        if (checkChainedState) {
            // The asynchronous promise should be resolved
            assert.equal(chainedPromise.state, "resolved", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
    });

    it("Test rejecting promise immediately without a reject handler ", async () => {

        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            reject(-42);
            executorResolved = true;
        });

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should not have called the resolve");

        if (checkState) {
            // The asynchronous promise should be rejected
            assert.equal(promise.state, "rejected", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let chainedPromise = promise.then((value) => {
            assert.fail("Should never get called!");
        });

        assert.notEqual(chainedPromise, promise, "Expect that the chained promise is not the same as the original promise");

        if (testKey !== "sync") {
            if (checkChainedState) {
                // The asynchronous promise should be pending
                assert.equal(chainedPromise.state, "pending", "Check promise state");
            }
        } else {
            if (checkChainedState) {
                // The asynchronous promise should be rejected
                assert.equal(chainedPromise.state, "rejected", "Check promise state");
            }
        }

        try {
            await chainedPromise;
        } catch (e) {
            assert.equal(e, -42, "Validate rejected value - " + dumpObj(e));
        }

        if (checkChainedState) {
            // The asynchronous promise should be rejected
            assert.equal(chainedPromise.state, "rejected", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
    });

    it("Test rejecting asynchronous promise using timeout with only catch and returning a value", async () => {
        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            setTimeout(() => {
                executorResolved = true;
                reject(-42);
            }, 10);
        });

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have called the resolve");

        if (checkState) {
            // The asynchronous promise should be pending
            assert.equal(promise.state, "pending", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
        
        let chainedPromise = promise.catch((value) => {
            rejectedValue = value;
            return value;
        }) as any;

        assert.notEqual(chainedPromise, promise, "Expect that the chained promise is not the same as the original promise");

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        if (checkChainedState) {
            // The asynchronous promise should be pending
            assert.equal(chainedPromise.state, "pending", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");

        let result = await chainedPromise;

        assert.equal(rejectedValue, -42, "Expected the promise to be rejected");
        assert.equal(result, rejectedValue, "Expected the promise to await with the rejected value");

        if (checkState) {
            // The asynchronous promise should be rejected
            assert.equal(promise.state, "rejected", "Check promise state");
        }

        if (checkChainedState) {
            // The asynchronous promise should be resolved
            assert.equal(chainedPromise.state, "resolved", "Check promise state");
        }

        assert.equal(_unhandledEvents.length, 0, "No unhandled rejections");
    });
       
    it("Test rejecting promise immediately with only catch", async () => {

        let rejectedValue: any = null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            reject(-42);
            executorResolved = true;
        });
        
        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should not have called the resolve");

        let chainedPromise = promise.catch((value) => {
            rejectedValue = value;
            return value;
        });

        assert.notEqual(chainedPromise, promise, "Expect that the chained promise is not the same as the original promise");

        if (testKey !== "sync") {
            // Should not be resolved or rejected yet as this should happen asynchronously
            assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        } else {
            // Should already be resolved or rejected yet as this should happen synchronously
            assert.equal(rejectedValue, -42, "Expected the promise to be rejected already");
        }

        let result = await chainedPromise;

        assert.equal(rejectedValue, -42, "Expected the promise to be rejected");
        assert.equal(result, rejectedValue, "Expected the promise to await with the rejected value");
    });

    it("Test rejecting promise by throwing immediately", async () => {
        let resolvedValue: any = null;
        let rejectedValue: Error | null = null;
        let executorRun = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            throw new Error("Simulated failure!");
        });
        
        assert.equal(executorRun, true, "Expecting the executor should have been run already");

        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
            return value;
        }, (value) => {
            rejectedValue = value;
            return value;
        });

        assert.notEqual(chainedPromise as any, promise, "Expect that the chained promise is not the same as the original promise");

        if (testKey !== "sync") {
            // Should not be resolved or rejected yet as this should happen asynchronously
            assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
            assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        } else {
            // Should already be resolved or rejected as this should happen synchronously
            assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
            assert.notEqual(rejectedValue, null, "Expected the promise to be rejected already");
            assert.ok(rejectedValue && rejectedValue.message.indexOf("Simulated failure!") != -1, "Expected the promise to be rejected with the contained exception");
        }

        let result: any = await chainedPromise;

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved");
        assert.ok(rejectedValue != null, "Expected the promise to be rejected with a value");
        assert.ok(rejectedValue && rejectedValue.message.indexOf("Simulated failure!") != -1, "Expected the promise to be rejected with the contained exception");
        assert.equal(result, rejectedValue, "Expected the promise to await with the rejected value");

    });

    it("Test rejecting promise by throwing with timeout", async () => {

        let resolvedValue: any = null;
        let rejectedValue: Error | null = null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<number>((resolve, reject) => {
            executorRun = true;
            setTimeout(() => {
                executorResolved = true;
                try {
                    throw new Error("Simulated failure!");
                } catch (e) {
                    reject(e);
                }
            }, 10);
        }).then((value) => {
            resolvedValue = value;
        });
        
        assert.equal(executorRun, true, "Expecting the executor should have been run already");

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should have been run already");

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        let terminalError = null;
        // Will actually never get executed
        let result = await promise.then((value) => {
            assert.ok(false, "Terminal then occurred -- it should not");
        },
        (reason) => {
            // Try catching unhandled
            terminalError = reason;
        });

        assert.ok(terminalError !== null, "Terminal error thrown and caught");

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should have been run already");

        // The promise was still never processed
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result as any, rejectedValue, "Expected the promise to await with the rejected value");
    });

    it("Test resolving promise with a returned value with timeout", async () => {
        let resolvedValue: any= null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<any>((resolve, reject) => {
            executorRun = true;
            setTimeout(() => {
                executorResolved = true;
                resolve(42);
            }, 10);
        });
        
        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have been run already");

        let chainedPromise = promise.then((value) => {
            return 53;
        }).then((value) => {
            resolvedValue = value;
            return value;
        });

        assert.notEqual(chainedPromise as any, promise, "Expect that the chained promise is not the same as the original promise");

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, false, "Expecting the executor should not have been run already");

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");

        let result = await chainedPromise;

        assert.equal(resolvedValue, 53, "Expected the promise to be resolved with the returned value not the initial resolved value");
        assert.equal(result, resolvedValue, "Expected the promise to await with the resolved value");

    });

    it("Test resolving promise with a returned value immediately", async () => {

        let resolvedValue: any= null;
        let executorRun = false;
        let executorResolved = false;

        let promise = createNewPromise<any>((resolve, reject) => {
            executorRun = true;
            resolve(42);
            executorResolved = true;
        });

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should also have been run already");

        let finalResolve = false;
        let chainedPromise2 = promise.then((value) => {
            //console.log("Intervening:" + value);
            // Don't return anything
        }).then((value) => {
            //console.log("Final:" + value);
            resolvedValue = value;
            finalResolve = true;
        });

        assert.notEqual(chainedPromise2 as any, promise, "Expect that the chained promise is not the same as the original promise");

        assert.equal(executorRun, true, "Expecting the executor should have been run already");
        assert.equal(executorResolved, true, "Expecting the executor should not have been run already");

        if (testKey !== "sync") {
            // Should not be resolved or rejected yet as this should happen asynchronously
            assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
            assert.equal(finalResolve, false, "Expected the final promise to not be resolved yet");
        } else {
            // Should be resolved or rejected yet as this should happen synchronously
            assert.equal(resolvedValue, undefined, "Expected the promise to be resolved already with undefined result");
            assert.equal(finalResolve, true, "Expected the final promise to be resolved already");
        }

        let result = await chainedPromise2;

        assert.equal(finalResolve, true, "Expected the final promise to not be resolved yet");
        assert.equal(resolvedValue, undefined, "Expected the promise to be resolved with undefined from the Promise returned by the initial then");
        assert.equal(result, resolvedValue, "Expected the promise to await with the resolved value");
    });

    it("Test resolving promise with an asynchronously pre-resolved promise", async () => {
        let preResolved = Promise.resolve(53);

        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;
        let promise = createNewPromise<any>((resolve, reject) => {
            setTimeout(() => {
                resolve(42);
            }, 10);
        });
        
        let chainedPromise = promise.then((value) => {
            return preResolved;
        }).then((value) => {
            resolvedValue = value;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        let result: any = await chainedPromise;

        assert.equal(resolvedValue, 53, "Expected the promise to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result, undefined, "Expected the promise to await with the resolved value");

    });

    it("Test resolving a promise multiple times", async () => {
        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;
        let promise = createNewPromise<any>((resolve, reject) => {
            setTimeout(() => {
                resolve(42);
                resolve(53);
            }, 10);
        });
        
        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        let result: any = await chainedPromise;

        assert.equal(resolvedValue, 42, "Expected the promise to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result, undefined, "Expected the promise to await with the resolved value");
    });

    it("Test rejecting a promise after resolving it", async () => {
        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;
        let promise = createNewPromise<any>((resolve, reject) => {
            setTimeout(() => {
                resolve(42);
                reject(53);
            }, 10);
        });
        
        let chainedPromise = promise.then((value) => {
            resolvedValue = value;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        let result: any = await chainedPromise;

        assert.equal(resolvedValue, 42, "Expected the promise to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result, undefined, "Expected the promise to await with the resolved value");
    });

    it("Test resolving promise with an asynchronous value and then a pre-rejected promise", async () => {
        let preRejected = createRejectedPromise(new Error("Simulated Pre Rejected Promise"));

        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;
        let promise = createNewPromise<any>((resolve, reject) => {
            setTimeout(() => {
                resolve(42);
            }, 10);
        });
        
        promise.then((value) => {
            return value + 1;
        }).then((value) => {
            assert.equal(value, 43, "Expected this value to be 43");
        });

        let chainedPromise = promise.then((value) => {
            assert.equal(value, 42, "Expected the value to be 42");
            return preRejected;
        }).then((value) => {
            resolvedValue = value as any;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        let result = await chainedPromise;

        assert.equal(resolvedValue, null, "Expected the promise to be resolved");
        assert.ok(rejectedValue != null, "Expected the promise to be rejected with a value");
        assert.ok(rejectedValue && rejectedValue.message.indexOf("Simulated Pre Rejected Promise") != -1, "Expected the promise to be rejected with the contained exception");
        assert.equal(result as any, resolvedValue, "Expected the promise to await with the resolved value");

        // Wait for unhandled rejection event
        await createNewPromise((resolve) => {
            let attempt = 0;
            let waiting = scheduleTimeout(() => {
                if (_unhandledEvents.length > 0) {
                    resolve(true);
                } else if (attempt < 10) {
                    attempt++;
                    waiting.refresh();
                } else {
                    throw "Failed to trigger and handle the unhandledRejection";
                }
            }, 150);
        });
    });

    it("Test resolving promise with an asynchronously with an un-resolved promise", async () => {

        let executorResolved = false;
        let unresolvedPromise = createNewPromise((resolve, reject) => {
            setTimeout(() => {
                executorResolved = true;
                resolve(68);
            }, 1000);
        });

        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;
        let promise = createNewPromise<number>((resolve, reject) => {
            setTimeout(() => {
                resolve(42);
            }, 10);
        });
        
        let chainedPromise2 = promise.then((value) => {
            return unresolvedPromise;
        }).then((value) => {
            resolvedValue = value as any;
            return value;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(executorResolved, false, "The executor has not yet resolved");

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        assert.equal(executorResolved, false, "The executor has not yet resolved");

        // We need to call await to let the "real" new JS execution cycle to occur
        let result = await chainedPromise2;

        // The asynchronous promise should be resolved
        assert.equal(executorResolved, true, "The executor has not yet resolved");

        assert.equal(resolvedValue, 68, "Expected the promise to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result, resolvedValue, "Expected the promise to await with the resolved value");
    });

    it ("check initial resolve with another promise", async () => {
        let executorResolved = false;
        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;

        let promise = createNewPromise<number>((resolve, reject) => {
            resolve(createNewPromise((resolve2) => {
                setTimeout(() => {
                    executorResolved = true;
                    resolve2(42);
                }, 10);
            }));
        });

        let chainedPromise2 = promise.then((value) => {
            resolvedValue = value as any;
            return value * 2;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(executorResolved, false, "The executor has not yet resolved");

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        assert.equal(executorResolved, false, "The executor has not yet resolved");

        // We need to call await to let the "real" new JS execution cycle to occur
        let result = await chainedPromise2;

        // The asynchronous promise should be resolved
        assert.equal(executorResolved, true, "The executor has not yet resolved");

        assert.equal(resolvedValue, 42, "Expected the promise to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result, 84, "Expected the promise to await with the resolved value");
    });

    it ("check initial resolve with another promise that is resolved with another promise", async () => {
        let executorResolved = false;
        let resolvedValue : number | null= null;
        let rejectedValue: Error | null = null;

        let promise = createNewPromise<number>((resolve, reject) => {
            resolve(createNewPromise((resolve2) => {
                setTimeout(() => {
                    executorResolved = true;
                    resolve2(createNewPromise((resolve2) => {
                        setTimeout(() => {
                            executorResolved = true;
                            resolve2(42);
                        }, 10);
                    }));
                }, 10);
            }));
        });

        let chainedPromise2 = promise.then((value) => {
            resolvedValue = value as any;
            return value * 2;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(executorResolved, false, "The executor has not yet resolved");

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        assert.equal(executorResolved, false, "The executor has not yet resolved");

        // We need to call await to let the "real" new JS execution cycle to occur
        let result = await chainedPromise2;

        // The asynchronous promise should be resolved
        assert.equal(executorResolved, true, "The executor has not yet resolved");

        assert.equal(resolvedValue, 42, "Expected the promise to be resolved");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");
        assert.equal(result, 84, "Expected the promise to await with the resolved value");
    });

    it ("check initial resolve with another promise that gets rejected", async () => {
        let executorResolved = false;
        let resolvedValue : number | null= null;
        let rejectedValue: any = null;
        let finallyCalled = false;
        let catchCalled = false;
        let rejectError = new Error("Delay rejected!");

        let promise = createNewPromise<number>((resolve) => {
            resolve(createNewPromise((resolve, reject) => {
                setTimeout(() => {
                    executorResolved = true;
                    reject(rejectError);
                }, 10);
            }));
        });
        
        promise.catch((f1) => {
            //console.log("failed 1: " + dumpObj(f1));
            catchCalled = true;
        }).finally(() => {
            finallyCalled = true;
        });

        let chainedPromise2 = promise.then((value) => {
            resolvedValue = value as any;
            return value;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(executorResolved, false, "The executor has not yet resolved");
        assert.equal(catchCalled, false, "catch was not called");
        assert.equal(finallyCalled, false, "finally was not called");

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        assert.equal(executorResolved, false, "The executor has not yet resolved");

        let result;
        try {
            // We need to call await to let the "real" new JS execution cycle to occur
            result = await chainedPromise2;
        } catch (e) {
            assert.ok(true, dumpObj(e));
        }

        // The asynchronous promise should be resolved
        assert.equal(executorResolved, true, "The executor has been resolved");
        assert.equal(catchCalled, true, "catch called");
        assert.equal(finallyCalled, true, "finally was called");

        assert.equal(resolvedValue, null, "Expected the resolved value to not be set");
        assert.equal(rejectedValue, rejectError, "Expected the promise to be rejected with an error");
        assert.equal(result, undefined, "Expected the promise to await with undefined");
    });

    it ("check initial resolve with another promise that is resolved with another promise that gets rejected", async () => {
        let executorResolved = 0;
        let resolvedValue : number | null= null;
        let rejectedValue: any = null;
        let finallyCalled = false;
        let catchCalled = false;
        let rejectError = new Error("Delay rejected!");

        let promise = createNewPromise<number>((resolve) => {
            resolve(createNewPromise((resolve, reject) => {
                setTimeout(() => {
                    executorResolved = 1;
                    resolve(createNewPromise((resolve, reject) => {
                        setTimeout(() => {
                            executorResolved++;
                            reject(rejectError);
                        }, 10);
                    }));
                }, 10);
            }));
        });
        
        promise.catch((f1) => {
            //console.log("failed 1: " + dumpObj(f1));
            catchCalled = true;
        }).finally(() => {
            finallyCalled = true;
        });

        let chainedPromise2 = promise.then((value) => {
            resolvedValue = value as any;
            return value;
        },
        (value) => {
            rejectedValue = value;
        });

        // Should not be resolved or rejected yet as this should happen asynchronously
        assert.equal(executorResolved, 0, "The executor has not yet resolved");
        assert.equal(catchCalled, false, "catch was not called");
        assert.equal(finallyCalled, false, "finally was not called");

        assert.equal(resolvedValue, null, "Expected the promise to not be resolved yet");
        assert.equal(rejectedValue, null, "Expected the promise to not be rejected yet");

        assert.equal(executorResolved, 0, "The executor has not yet resolved");

        let result;
        try {
            // We need to call await to let the "real" new JS execution cycle to occur
            result = await chainedPromise2;
        } catch (e) {
            assert.ok(true, dumpObj(e));
        }

        // The asynchronous promise should be resolved
        assert.equal(executorResolved, 2, "The executor has been resolved");
        assert.equal(catchCalled, true, "catch called");
        assert.equal(finallyCalled, true, "finally was called");

        assert.equal(resolvedValue, null, "Expected the resolved value to not be set");
        assert.equal(rejectedValue, rejectError, "Expected the promise to be rejected with an error");
        assert.equal(result, undefined, "Expected the promise to await with undefined");
    });

    it("check finally handling", async () => {

        assert.equal(await createNewPromise((resolve, reject) => {
            resolve(2);
        }).then(()=> 77), 77, "Expect the result to be 77");

        assert.equal(await createNewPromise((resolve, reject) => {
            resolve(2);
        }).finally(()=> 77), 2, "Expect the result to be 2");
    });

    it("check finally waits for returned promise on resolve", async () => {
        let finallyInvoked = false;
        let finallyCompleted = false;
        let promise = createNewPromise((resolve, reject) => {
            resolve(2);
        }).finally(() => {
            return createNewPromise<void>((resolve) => {
                finallyInvoked = true;
                scheduleTimeout(() => {
                    finallyCompleted = true;
                    resolve();
                }, 10);
            });
        });

        assert.equal(finallyCompleted, false, "finally promise should not complete synchronously");
        if (testKey !== "sync") {
            // Sync promises process handlers synchronously on already-settled promises,
            // so the finally callback (and its executor) will have already been invoked
            assert.equal(finallyInvoked, false, "finally should not be invoked synchronously");
        } else {
            assert.equal(finallyInvoked, true, "finally should already have been invoked synchronously");
        }

        let result = await promise;
        assert.equal(result, 2, "Expect the result to be 2");
        assert.equal(finallyInvoked, true, "finally should be invoked before resolve");
        assert.equal(finallyCompleted, true, "finally promise should complete before resolve");
    });

    it("check finally waits for returned promise on reject", async () => {
        let finallyCalled = false;
        let finallyRejectReason = new Error("finally-reject");
        try {
            await createRejectedPromise<number>(new Error("main-reject")).finally(() => {
                return createNewPromise<void>((resolve, reject) => {
                    scheduleTimeout(() => {
                        finallyCalled = true;
                        reject(finallyRejectReason);
                    }, 10);
                });
            });
            assert.ok(false, "Expected the promise to reject");
        } catch (e) {
            assert.equal(e, finallyRejectReason, "Expected the finally rejection reason");
            assert.equal(finallyCalled, true, "finally promise should complete before reject");
        }
    });

    it("check finally preserves original rejection when returned promise resolves", async () => {
        let finallyCalled = false;
        let mainRejectReason = new Error("main-reject");
        try {
            await createRejectedPromise<number>(mainRejectReason).finally(() => {
                return createNewPromise<void>((resolve) => {
                    scheduleTimeout(() => {
                        finallyCalled = true;
                        resolve();
                    }, 10);
                });
            });
            assert.ok(false, "Expected the promise to reject");
        } catch (e) {
            assert.equal(e, mainRejectReason, "Expected the original rejection reason");
            assert.equal(finallyCalled, true, "finally promise should complete before reject");
        }
    });

    it("check creating a resolved promise with another promise", async () => {

        let otherPromise = createNewPromise((resolve, reject) => {
            scheduleTimeout(() => {
                resolve(21);
            }, 0);
        });
        
        let promise = createResolvedPromise(otherPromise);
        assert.ok(otherPromise === promise);

        let result = await promise;
        assert.equal(result, 21);
    });

    describe("Promises/A+ 2.3 promise resolution procedure", () => {
        function _getSettled(promise: PromiseLike<any>): PromiseLike<{ rejected: boolean, value: any }> {
            return promise.then((value) => {
                return { rejected: false, value: value };
            }, (reason) => {
                return { rejected: true, value: reason };
            });
        }

        it("2.3.1: resolving a promise with itself rejects with a TypeError", async () => {
            let resolveFn: (value: any) => void = null as any;
            let promise = createNewPromise<any>((resolve) => {
                resolveFn = resolve;
            });

            let settled = _getSettled(promise);
            resolveFn(promise);

            let result = await settled;
            assert.equal(result.rejected, true, "Expected the promise to be rejected");
            assert.ok(result.value instanceof TypeError, "Expected a TypeError - " + dumpObj(result.value));
            // The native wrapper reports "resolved" once resolve() is called, so only check our implementations
            if (checkChainedState) {
                assert.equal(promise.state, "rejected");
            }
        });

        it("2.3.1: returning the chained promise from its own handler rejects with a TypeError", async () => {
            let resolveFn: (value: number) => void = null as any;
            let source = createNewPromise<number>((resolve) => {
                resolveFn = resolve;
            });

            let chained: IPromise<any> = source.then(() => {
                return chained;
            });

            let settled = _getSettled(chained);
            resolveFn(1);

            let result = await settled;
            assert.equal(result.rejected, true, "Expected the chained promise to be rejected");
            assert.ok(result.value instanceof TypeError, "Expected a TypeError - " + dumpObj(result.value));
        });

        it("2.3.1: resolving with a thenable that resolves with the promise itself rejects with a TypeError", async () => {
            let resolveFn: (value: any) => void = null as any;
            let promise = createNewPromise<any>((resolve) => {
                resolveFn = resolve;
            });

            let settled = _getSettled(promise);
            resolveFn({
                then: (resolve: (value: any) => void) => {
                    resolve(promise);
                }
            });

            let result = await settled;
            assert.equal(result.rejected, true, "Expected the promise to be rejected - " + dumpObj(result.value));
            assert.ok(result.value instanceof TypeError, "Expected a TypeError - " + dumpObj(result.value));
            if (checkChainedState) {
                assert.equal(promise.state, "rejected");
            }
        });

        function _createCountingThenable(value: any) {
            let counter = { reads: 0, thenable: {} as any };
            // Non-enumerable getter variant, the #577 regression tests below cover a plain object literal getter
            Object.defineProperty(counter.thenable, "then", {
                get: () => {
                    counter.reads++;
                    return (resolve: (value: any) => void) => {
                        resolve(value);
                    };
                },
                enumerable: false
            });

            return counter;
        }

        it("2.3.3.1: the then property of a thenable is only read once when resolved from the executor", async () => {
            let counter = _createCountingThenable(42);

            let value = await createNewPromise<number>((resolve) => {
                resolve(counter.thenable);
            });

            assert.equal(value, 42);
            assert.equal(counter.reads, 1, "Expected the then property to only be read once");
        });

        it("2.3.3.1: the then property of a thenable is only read once when returned from a handler", async () => {
            let counter = _createCountingThenable(42);

            let value = await createNewPromise<number>((resolve) => {
                resolve(1);
            }).then(() => {
                return counter.thenable;
            });

            assert.equal(value, 42);
            assert.equal(counter.reads, 1, "Expected the then property to only be read once");
        });

        it("2.3.3.2: rejects when reading the then property throws from the executor", async () => {
            let error = new Error("then getter failed");
            let thenable = {
                get then(): any {
                    throw error;
                }
            };

            let result = await _getSettled(createNewPromise((resolve) => {
                resolve(thenable as any);
            }));

            assert.equal(result.rejected, true, "Expected the promise to be rejected");
            assert.equal(result.value, error);
        });

        it("2.3.3.2: rejects when reading the then property throws from a deferred resolve, without throwing to the caller", async () => {
            let error = new Error("then getter failed");
            let thenable = {
                get then(): any {
                    throw error;
                }
            };

            let resolveFn: (value: any) => void = null as any;
            let promise = createNewPromise<any>((resolve) => {
                resolveFn = resolve;
            });

            let settled = _getSettled(promise);
            let thrown: any = null;
            try {
                resolveFn(thenable);
            } catch (e) {
                thrown = e;
            }

            assert.equal(thrown, null, "resolve() should not throw - " + dumpObj(thrown));
            let result = await settled;
            assert.equal(result.rejected, true, "Expected the promise to be rejected");
            assert.equal(result.value, error);
        });

        it("2.3.3.2: ignores a re-entrant reject from a then getter, and rejects with the error the getter throws", async () => {
            let resolveFn: (value: any) => void = null as any;
            let rejectFn: (reason: any) => void = null as any;
            let promise = createNewPromise<any>((resolve, reject) => {
                resolveFn = resolve;
                rejectFn = reject;
            });

            // Attach a handler before resolving (which is called synchronously by a sync promise)
            let earlyResult = _getSettled(promise);
            let stateInGetter: string | undefined;
            resolveFn({
                get then(): any {
                    // The promise has already been resolved (with this thenable), so this must be ignored
                    rejectFn("first");
                    stateInGetter = promise.state;
                    throw "second";
                }
            });

            if (checkChainedState) {
                assert.equal(stateInGetter, "resolving", "Expected the re-entrant reject to be ignored");
            }

            let lateResult = await _getSettled(promise);
            let early = await earlyResult;
            assert.equal(early.rejected, true, "Expected the early handler to see the rejection");
            assert.equal(early.value, "second", "Expected the early handler to see the error thrown by the getter");
            assert.equal(lateResult.rejected, true, "Expected the late handler to see the rejection");
            assert.equal(lateResult.value, "second", "Expected the late handler to see the error thrown by the getter");
        });

        it("2.3.3.1: ignores a re-entrant resolve from a then getter, and adopts the state of the thenable", async () => {
            let resolveFn: (value: any) => void = null as any;
            let promise = createNewPromise<any>((resolve) => {
                resolveFn = resolve;
            });

            // Attach a handler before resolving (which is called synchronously by a sync promise)
            let earlyResult = _getSettled(promise);
            let stateInGetter: string | undefined;
            resolveFn({
                get then(): any {
                    // The promise has already been resolved (with this thenable), so this must be ignored
                    resolveFn("first");
                    stateInGetter = promise.state;
                    return (resolve: (value: string) => void) => {
                        resolve("second");
                    };
                }
            });

            if (checkChainedState) {
                assert.equal(stateInGetter, "resolving", "Expected the re-entrant resolve to be ignored");
            }

            let lateResult = await _getSettled(promise);
            let early = await earlyResult;
            assert.equal(early.rejected, false, "Expected the early handler to see the resolved value - " + dumpObj(early.value));
            assert.equal(early.value, "second", "Expected the early handler to see the value from the thenable");
            assert.equal(lateResult.rejected, false, "Expected the late handler to see the resolved value - " + dumpObj(lateResult.value));
            assert.equal(lateResult.value, "second", "Expected the late handler to see the value from the thenable");
        });

        it("2.3.3.3.2: rejects when the thenable's then() throws from the executor", async () => {
            let error = new Error("bad thenable");
            let promise = createNewPromise((resolve) => {
                resolve({
                    then: () => {
                        throw error;
                    }
                } as any);
            });

            let result = await _getSettled(promise);
            assert.equal(result.rejected, true, "Expected the promise to be rejected");
            assert.equal(result.value, error);
            // The native wrapper reports "resolved" once resolve() is called, so only check our implementations
            if (checkChainedState) {
                assert.equal(promise.state, "rejected");
            }
        });

        it("2.3.3.3.2: rejects when the thenable's then() throws from a deferred resolve, without throwing to the caller", async () => {
            let error = new Error("bad thenable");
            let resolveFn: (value: any) => void = null as any;
            let promise = createNewPromise<any>((resolve) => {
                resolveFn = resolve;
            });

            let settled = _getSettled(promise);
            let thrown: any = null;
            try {
                resolveFn({
                    then: () => {
                        throw error;
                    }
                });
            } catch (e) {
                thrown = e;
            }

            assert.equal(thrown, null, "resolve() should not throw - " + dumpObj(thrown));
            let result = await settled;
            assert.equal(result.rejected, true, "Expected the promise to be rejected");
            assert.equal(result.value, error);
        });

        it("2.3.3.3.2: rejects when a thenable whose then() throws is returned from a handler", async () => {
            let error = new Error("bad thenable");
            let result = await _getSettled(createNewPromise((resolve) => {
                resolve(1);
            }).then(() => {
                return {
                    then: () => {
                        throw error;
                    }
                } as any;
            }));

            assert.equal(result.rejected, true, "Expected the promise to be rejected");
            assert.equal(result.value, error);
        });

        it("2.3.3.3.3: only the first call of the thenable's resolve or reject is used", async () => {
            let slowThenable = {
                then: (resolve: (value: string) => void) => {
                    scheduleTimeout(() => {
                        resolve("first");
                    }, 10);
                }
            };

            let result = await _getSettled(createNewPromise((resolve) => {
                resolve({
                    then: (resolve: (value: any) => void, reject: (reason: any) => void) => {
                        resolve(slowThenable);
                        resolve("second");
                        reject(new Error("third"));
                    }
                } as any);
            }));

            assert.equal(result.rejected, false, "Expected the promise to be resolved - " + dumpObj(result.value));
            assert.equal(result.value, "first");
        });

        function _createShadowedCallThenable(value: any) {
            let thenable: any = {};
            let thenFn: any = function (this: any, resolve: (value: any) => void) {
                // Promises/A+ 2.3.3.3: then() must be called with the thenable as "this"
                resolve(this === thenable ? value : "unexpected this");
            };

            // Shadow the inherited Function.prototype.call
            thenFn.call = null;
            thenable.then = thenFn;

            return thenable;
        }

        it("2.3.3.3: calls then() with the thenable as this when its call property is shadowed, resolved from the executor", async () => {
            let result = await _getSettled(createNewPromise((resolve) => {
                resolve(_createShadowedCallThenable(42));
            }));

            assert.equal(result.rejected, false, "Expected the promise to be resolved - " + dumpObj(result.value));
            assert.equal(result.value, 42);
        });

        it("2.3.3.3: calls then() with the thenable as this when its call property is shadowed, returned from a handler", async () => {
            let result = await _getSettled(createNewPromise((resolve) => {
                resolve(1);
            }).then(() => {
                return _createShadowedCallThenable(42);
            }));

            assert.equal(result.rejected, false, "Expected the chained promise to be resolved - " + dumpObj(result.value));
            assert.equal(result.value, 42);
        });

        it("2.3.3.3.4: ignores an exception thrown by then() after it has called resolve", async () => {
            let result = await _getSettled(createNewPromise((resolve) => {
                resolve({
                    then: (resolve: (value: number) => void) => {
                        resolve(42);
                        throw new Error("ignored");
                    }
                } as any);
            }));

            assert.equal(result.rejected, false, "Expected the promise to be resolved - " + dumpObj(result.value));
            assert.equal(result.value, 42);
        });

        // Creates a promise which is following another (still pending) promise via the executor's resolve() and
        // another via a then() handler that returns it, so that both are in the "resolving" state.
        async function _createFollowers() {
            let followed: { promise: IPromise<number>, resolve: (value: number) => void, reject: (reason: any) => void } = {
                promise: null as any,
                resolve: null as any,
                reject: null as any
            };
            followed.promise = createNewPromise<number>((resolve, reject) => {
                followed.resolve = resolve;
                followed.reject = reject;
            });

            let fromExecutor = createNewPromise<number>((resolve) => {
                resolve(followed.promise as any);
            });

            let handlerRan: () => void = null as any;
            let handlerCalled = new Promise<void>((resolve) => {
                handlerRan = resolve;
            });

            let fromHandler = createResolvedPromise(1).then(() => {
                handlerRan();
                return followed.promise;
            });

            // Wait for the handler to have run (and returned the followed promise) for the async implementations
            await handlerCalled;
            if (checkChainedState) {
                assert.equal(followed.promise.state, "pending", "Expecting the followed promise to be waiting (pending)");
                assert.equal(fromExecutor.state, "resolving", "Expecting the promise to be resolving while following another promise");
                assert.equal(fromHandler.state, "resolving", "Expecting the chained promise to be resolving while following another promise");
            }

            return { followed, fromExecutor, fromHandler };
        }

        it("2.3.2: a promise following another pending promise moves from resolving to resolved", async () => {
            let { followed, fromExecutor, fromHandler } = await _createFollowers();

            followed.resolve(42);
            assert.equal(await fromExecutor, 42);
            assert.equal(await fromHandler, 42);
            if (checkChainedState) {
                assert.equal(fromExecutor.state, "resolved");
                assert.equal(fromHandler.state, "resolved");
            }
        });

        it("2.3.2: a promise following another pending promise moves from resolving to rejected", async () => {
            let { followed, fromExecutor, fromHandler } = await _createFollowers();
            let error = new Error("followed rejected");

            followed.reject(error);
            let executorResult = await _getSettled(fromExecutor);
            let handlerResult = await _getSettled(fromHandler);
            assert.equal(executorResult.rejected, true, "Expected the promise to be rejected");
            assert.equal(executorResult.value, error);
            assert.equal(handlerResult.rejected, true, "Expected the chained promise to be rejected");
            assert.equal(handlerResult.value, error);
            if (checkChainedState) {
                assert.equal(fromExecutor.state, "rejected");
                assert.equal(fromHandler.state, "rejected");
            }
        });

        it("2.2.7.4: a thenable rejection reason is passed through unchanged when there is no rejection handler", async () => {
            let reason = {
                then: (resolve: (value: string) => void) => {
                    resolve("adopted");
                }
            };

            let result = await _getSettled(createRejectedPromise<any>(reason).then((value) => {
                return value;
            }));

            assert.equal(result.rejected, true, "Expected the chained promise to be rejected - " + dumpObj(result.value));
            assert.ok(result.value === reason, "Expected the original thenable as the rejection reason");
        });
    });

    // Regression tests mirroring the reproduction steps from https://github.com/nevware21/ts-async/issues/577
    describe("#577 regression - thenable resolution", () => {
        it("a thenable whose then() throws rejects with the thrown error (expected 'rejected: bad thenable')", async () => {
            const bad = {
                then() {
                    throw new Error("bad thenable");
                }
            };

            let result = await createNewPromise((resolve) => resolve(bad as any)).then(
                () => "fulfilled",
                (e) => "rejected: " + e.message);

            assert.equal(result, "rejected: bad thenable");
        });

        // A synchronous promise runs the then() handler immediately (before "p" is assigned), so the handler returns
        // undefined rather than "p" and no chaining cycle is created, the 2.3.1 tests cover sync self resolution.
        if (testKey !== "sync") {
            it("a promise resolved with itself rejects with a TypeError (expected 'self: rejected TypeError')", async () => {
                let p: IPromise<any> = null as any;
                p = createResolvedPromise(1).then(() => p);

                let result = await p.then(
                    () => "self: fulfilled",
                    (e) => "self: rejected " + e.constructor.name);

                assert.equal(result, "self: rejected TypeError");
            });
        }

        it("the then getter of a returned thenable is only read once (expected 'then getter reads: 1')", async () => {
            let reads = 0;
            const counting = {
                get then() {
                    reads++;
                    return (resolve: (value: string) => void) => {
                        resolve("ok");
                    };
                }
            };

            let result = await createResolvedPromise(1).then(() => counting as any).then(
                (value) => "then getter reads: " + reads + " - " + value);

            if (_isDebugCodeActive()) {
                // The DEBUG only "Handling Result" log serializes the returned thenable (dumpObj -> JSON.stringify), which
                // reads the (enumerable) getter one additional time, this code is removed from release builds
                assert.oneOf(result, ["then getter reads: 1 - ok", "then getter reads: 2 - ok"]);
            } else {
                assert.equal(result, "then getter reads: 1 - ok");
            }
        });
    });

    /**
     * Identifies whether the DEBUG only code (`//#ifdef DEBUG`) is active, which is the case when the tests
     * are run directly against the source (i.e. via the IDE) without first running the "test" preprocessing
     */
    function _isDebugCodeActive(): boolean {
        let logged = false;
        setPromiseDebugState(true, () => {
            logged = true;
        });

        // Any promise creation logs its execution when the DEBUG code is active
        createSyncPromise((resolve) => {
            resolve(1);
        });

        // Restore the debug state (without a logger) used by the tests
        setPromiseDebugState(true);

        return logged;
    }

    describe("createAllPromise", () => {
        it("check create all with nothing", async () => {
            let promise = createAllPromise([]);

            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 0, "No elements should have been returned");

            let values2 = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 0, "No elements should have been returned");

            assert.ok(values === values2);
        });

        it("check create all with values resolved in the reverse order", async () => {
            let promise = createAllPromise([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 5)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(42);
                    }, 0)
                })
            ]);

            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 2, "Two elements should have been returned");
            assert.equal(values[0], 21);
            assert.equal(values[1], 42);

            let values2 = await promise;
            assert.ok(values2, "A values object should have been returned");
            assert.equal(values2.length, 2, "Two elements should have been returned");

            assert.ok(values === values2);
        });

        it("check create all with values resolved in the order", async () => {
            let promise = createAllPromise([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 0)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(42);
                    }, 5)
                })
            ]);

            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 2, "Two elements should have been returned");
            assert.equal(values[0], 21);
            assert.equal(values[1], 42);

            let values2 = await promise;
            assert.ok(values2, "A values object should have been returned");
            assert.equal(values2.length, 2, "Two elements should have been returned");
    
            assert.ok(values === values2);
        });
    
        it("check create all with values resolved in the order with a rejected promise", async () => {
            let promise = createAllPromise([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 0)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        reject(new Error("Simulated failure"));
                    }, 5)
                })
            ]);
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e.message, "Simulated failure");
            }
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e.message, "Simulated failure");
            }
        });
    
        it("check create all with values resolved in the order with a rejected promise and a finally", async () => {
            let promise = createAllPromise([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 0)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        reject(new Error("Simulated failure"));
                    }, 5)
                })
            ]).finally(() => {
                //console.log("Finally called");
            });
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e.message, "Simulated failure");
            }
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e.message, "Simulated failure");
            }
        });
    
        it("check create all with values resolved in the order with a rejected promise and a finally and a catch", async function () {
            this.timeout(20000);
            let catchCalled = false;
            let finallyCalled = false;
            let promise = createAllPromise([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 0)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        reject(new Error("Simulated failure"));
                    }, 5)
                })
            ]).finally(() => {
                finallyCalled = true;
            }).catch((e) => {
                catchCalled = true;
            });
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e.message, "Simulated failure");
            }
    
            assert.equal(catchCalled, true, "Catch was called");
            assert.equal(finallyCalled, true, "Finally was called");
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e.message, "Simulated failure");
            }
        });
    
        it("check create all where a resolve function throws", async () => {
            let promise = createAllPromise([
                createRejectedPromise("Rejected"),
                createResolvedPromise(42)
            ]).finally(() => {
                //console.log("Finally called");
            });
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e, "Rejected");
            }
    
            try {
                await promise;
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
                assert.equal(e, "Rejected");
            }
        });

        it("should resolve falsy values that are not promises in their place (#588)", async () => {
            let values = await createAllPromise([ createResolvedPromise(1), 0, false, "", null, undefined, 7 ] as any);

            assert.equal(values.length, 7, "Every input element should have a result");
            assert.deepEqual(Object.keys(values), [ "0", "1", "2", "3", "4", "5", "6" ], "No result should be a hole");
            assert.deepEqual(values, [ 1, 0, false, "", null, undefined, 7 ] as any[]);
        });

        it("should keep a falsy value at the end of the input (#588)", async () => {
            let values = await createAllPromise([ createResolvedPromise(1), 0 ] as any);

            assert.equal(values.length, 2, "The falsy value at the end should have a result");
            assert.deepEqual(values, [ 1, 0 ] as any[]);
        });

        it("should resolve an input with no promises", async () => {
            let values = await createAllPromise([ 0, false, 42 ] as any);

            assert.deepEqual(values, [ 0, false, 42 ] as any[]);
        });

        it("should resolve a hole in a sparse array as undefined", async () => {
            let input: any[] = [ createResolvedPromise(1) ];
            input[2] = 3;

            let values = await createAllPromise(input);

            assert.equal(values.length, 3, "Every input element should have a result");
            assert.deepEqual(Object.keys(values), [ "0", "1", "2" ], "The hole should have a result");
            assert.deepEqual(values, [ 1, undefined, 3 ] as any[]);
        });

        it("should resolve the items of a Set in their order", async () => {
            let values = await createAllPromise(new Set<any>([ createResolvedPromise(1), 0, "two" ]));

            assert.deepEqual(values, [ 1, 0, "two" ] as any[]);
        });
    });
    
    describe("createAllSettledPromise with Array", () => {
        it("check create all settled with nothing", async () => {
            let promise = createAllSettledPromise([]);
    
            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 0, "No elements should have been returned");
    
            let values2 = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 0, "No elements should have been returned");
    
            assert.ok(values === values2);
        });

        it("check create all settled with values resolved in the reverse order", async () => {
            let promise = createAllSettledPromise([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 5)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(42);
                    }, 0)
                })
            ]);
    
            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 2, "Two elements should have been returned");
            assert.equal(values[0].status, "fulfilled");
            assert.equal(values[0].value, 21);
            assert.equal(values[1].status, "fulfilled");
            assert.equal(values[1].value, 42);
    
            let values2 = await promise;
            assert.ok(values2, "A values object should have been returned");
            assert.equal(values2.length, 2, "Two elements should have been returned");
    
            assert.ok(values === values2);

            Promise.allSettled([
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(21);
                    }, 5)
                }),
                createNewPromise((resolve, reject) => {
                    scheduleTimeout(() => {
                        resolve(42);
                    }, 0)
                })
            ]);
        });

        it("should settle a hole in a sparse array as fulfilled with undefined", async () => {
            let input: any[] = [ createResolvedPromise(1) ];
            input[2] = 3;

            let values = await createAllSettledPromise(input);

            assert.equal(values.length, 3, "Every input element should have a result");
            assert.deepEqual(Object.keys(values), [ "0", "1", "2" ], "The hole should have a result");
            assert.deepEqual(values, [
                { status: "fulfilled", value: 1 },
                { status: "fulfilled", value: undefined },
                { status: "fulfilled", value: 3 }
            ] as any[]);
        });
    });

    describe("createAllSettledPromise with Iterator", () => {
        it("check create all settled with nothing", async () => {
            let theValues: any[] = [ ];
            let idx = -1
            
            function getNextFn() {
                idx++;
                let isDone = idx >= theValues.length;
                if (!isDone) {
                    // this is passed as the current iterator
                    // so you can directly assign the next "value" that will be returned
                    this.v = theValues[idx];
                }
            
                return isDone;
            }
            
            let theIterator = createIterator<number>({ n: getNextFn });
            try {
                createAllSettledPromise(theIterator as any);
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
            }
        });

        it("check create all settled with some values", async () => {
            let theValues = [ 1, 2, 3, 5, 8, 13, 21, 34, 55, 89 ];
            let idx = -1
            
            function getNextFn() {
                idx++;
                let isDone = idx >= theValues.length;
                if (!isDone) {
                    // this is passed as the current iterator
                    // so you can directly assign the next "value" that will be returned
                    this.v = theValues[idx];
                }
            
                return isDone;
            }
            
            let theIterator = createIterator<number>({ n: getNextFn });
            try {
                createAllSettledPromise(theIterator as any);
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
            }
        });
    });

    describe("createAllSettledPromise with Iterable", () => {
        it("check create all settled with nothing", async () => {
            let fibCtx: CreateIteratorContext<number> = {
                n: function() {
                    // Return done
                    return true;
                }
            };
            
            let theIterator = createIterable<number>(fibCtx);
            let promise = createAllSettledPromise(theIterator);
    
            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 0, "No elements should have been returned");
    
            let values2 = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 0, "No elements should have been returned");
    
            assert.ok(values === values2);
        });

        it("check create all settled with some values", async () => {
            let current = 0;
            let next = 1;
            let fibCtx: CreateIteratorContext<number> = {
                n: function() {
                    fibCtx.v = current;
                    current = next;
                    next = fibCtx.v + next;
            
                    // Stop once the value is > 32
                    return next > 32;
                },
                r: function(value) {
                    return value;
                }
            };
            
            let theIterator = createIterable<number>(fibCtx);
            let promise = createAllSettledPromise(theIterator);
    
            let values = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 7, "No elements should have been returned");
            assert.deepEqual(values.map((v) => v.status), [ "fulfilled", "fulfilled", "fulfilled", "fulfilled", "fulfilled", "fulfilled", "fulfilled" ]);
            assert.deepEqual(values.map((v) => v.value), [ 0, 1, 1, 2, 3, 5, 8 ]);

            let values2 = await promise;
            assert.ok(values, "A values object should have been returned");
            assert.equal(values.length, 7, "No elements should have been returned");
            assert.deepEqual(values.map((v) => v.status), [ "fulfilled", "fulfilled", "fulfilled", "fulfilled", "fulfilled", "fulfilled", "fulfilled" ]);
            assert.deepEqual(values.map((v) => v.value), [ 0, 1, 1, 2, 3, 5, 8 ]);

            assert.ok(values === values2);
            assert.equal(values, values2);
        });
    });

    describe("createAllSettledPromise with rejected", () => {
        it("should handle a mixture of fulfilled and rejected promise values", async () => {
            const promises = [
                createResolvedPromise("resolved1"),
                createRejectedPromise("rejected1"),
                createResolvedPromise("resolved2"),
                createRejectedPromise("rejected2")
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createAllSettledPromise(theIterator);

            const values = await promise;

            assert.deepEqual(values, [
                { status: "fulfilled", value: "resolved1" },
                { status: "rejected", reason: "rejected1" },
                { status: "fulfilled", value: "resolved2" },
                { status: "rejected", reason: "rejected2" }
            ]);
        });
    });

    describe("createRacePromise with Array", () => {

        it("should resolve with the value of the first resolved promise", async () => {
            const promises = [
                createNewPromise((resolve) => setTimeout(() => resolve("slow"), 300)),
                createNewPromise((resolve) => setTimeout(() => resolve("fast"), 150)),
                createNewPromise((resolve) => setTimeout(() => resolve("slowest"), 450))
            ];

            const promise = createRacePromise(promises);

            const value = await promise;

            assert.equal(value, "fast");
        });

        it("should reject with the reason of the first rejected promise", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("slow"), 300)),
                createNewPromise((_, reject) => setTimeout(() => reject("fast"), 150)),
                createNewPromise((_, reject) => setTimeout(() => reject("slowest"), 450))
            ];

            const promise = createRacePromise(promises);

            try {
                await promise;
            } catch (e) {
                assert.equal(e, "fast");
            }
        });

        it("should resolve with the value of the first resolved promise - sync first", async () => {
            const promises = [
                createResolvedPromise("sync"),
                createNewPromise((resolve) => setTimeout(() => resolve("fast"), 150)),
                createNewPromise((resolve) => setTimeout(() => resolve("slowest"), 300))
            ];

            const promise = createRacePromise(promises);

            const value = await promise;

            assert.equal(value, "sync");

            // Wait for the slowest promise to resolve so that it doesn't cause an unhandled rejection later
            await createTimeoutPromise(200, true);
        });

        it("should reject with the reason of the first rejected promise - sync first", async () => {
            const promises = [
                createRejectedPromise("sync"),
                createNewPromise((_, reject) => setTimeout(() => reject("fast"), 150)),
                createNewPromise((_, reject) => setTimeout(() => reject("slowest"), 300))
            ];

            const promise = createRacePromise(promises);

            try {
                await promise;
            } catch (e) {
                assert.equal(e, "sync");
            }

            // Wait for the slowest promise to resolve so that it doesn't cause an unhandled rejection later
            await createTimeoutPromise(200, true);
        });

        it("should settle with undefined when a hole in a sparse array comes first", async () => {
            let input: any[] = [];
            input[1] = createResolvedPromise(2);

            let value = await createRacePromise(input);

            assert.equal(value, undefined, "The hole is read as undefined, which settles first");
        });
    });

    describe("createRacePromise with Iterable", () => {
        it("should resolve with the value of the first resolved promise", async () => {
            const promises = [
                createNewPromise((resolve) => setTimeout(() => resolve("slow"), 300)),
                createNewPromise((resolve) => setTimeout(() => resolve("fast"), 150)),
                createNewPromise((resolve) => setTimeout(() => resolve("slowest"), 450))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createRacePromise(theIterator);

            const value = await promise;

            assert.equal(value, "fast");
        });

        it("should reject with the reason of the first rejected promise", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("slow"), 300)),
                createNewPromise((_, reject) => setTimeout(() => reject("fast"), 10)),
                createNewPromise((_, reject) => setTimeout(() => reject("slowest"), 450))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createRacePromise(theIterator);

            try {
                await promise;
            } catch (e) {
                assert.equal(e, "fast");
            }
        });

        it("should resolve with the value of the first resolved promise - sync second", async () => {
            const promises = [
                createNewPromise((resolve) => setTimeout(() => resolve("slow"), 150)),
                createResolvedPromise("sync"),
                createNewPromise((resolve) => setTimeout(() => resolve("slowest"), 300))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createRacePromise(theIterator);

            const value = await promise;

            assert.equal(value, "sync");

            // Wait for the slowest promise to resolve so that it doesn't cause an unhandled rejection later
            await createTimeoutPromise(200, true);
        });

        it("should reject with the reason of the first rejected promise - sync second", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("slow"), 150)),
                createRejectedPromise("sync"),
                createNewPromise((_, reject) => setTimeout(() => reject("slowest"), 300))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createRacePromise(theIterator);

            try {
                await promise;
            } catch (e) {
                assert.equal(e, "sync");
            }

            // Wait for the slowest promise to resolve so that it doesn't cause an unhandled rejection later
            await createTimeoutPromise(200, true);
        });
    });

    describe("createRacePromise with Iterator", () => {
        it("check create all settled with nothing", async () => {
            let theValues: any[] = [ ];
            let idx = -1
            
            function getNextFn() {
                idx++;
                let isDone = idx >= theValues.length;
                if (!isDone) {
                    // this is passed as the current iterator
                    // so you can directly assign the next "value" that will be returned
                    this.v = theValues[idx];
                }
            
                return isDone;
            }
            
            let theIterator = createIterator<number>({ n: getNextFn });
            try {
                createRacePromise(theIterator as any);
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
            }
        });

        it("check create all settled with some values", async () => {
            let theValues = [ 1, 2, 3, 5, 8, 13, 21, 34, 55, 89 ];
            let idx = -1
            
            function getNextFn() {
                idx++;
                let isDone = idx >= theValues.length;
                if (!isDone) {
                    // this is passed as the current iterator
                    // so you can directly assign the next "value" that will be returned
                    this.v = theValues[idx];
                }
            
                return isDone;
            }
            
            let theIterator = createIterator<number>({ n: getNextFn });
            try {
                createRacePromise(theIterator as any);
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
            }
        });
    });

    describe("createAnyPromise", () => {
        it("should reject if empty array", async () => {
            const promises: Array<any> = [ ];

            const promise = createAnyPromise(promises);

            try {
                await promise;
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.deepEqual(e.errors, [],
                    "Expected the promise to be rejected with the contained exception - " + dumpObj(e));
                assert.equal(e.name, "AggregateError", "Expected an AggregateError - " + dumpObj(e));
                assert.equal(e.message, "All promises were rejected");
            }
        });

        it("should resolve with the value of the first fulfilled promise", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 100)),
                createNewPromise((resolve) => setTimeout(() => resolve("fulfilled"), 50)),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 150))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createAnyPromise(theIterator);

            const value = await promise;

            assert.equal(value, "fulfilled");
        });

        it("should resolve with the value of the first fulfilled promise", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 100)),
                createResolvedPromise(("resolved")),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 150))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createAnyPromise(theIterator);

            const value = await promise;

            assert.equal(value, "resolved");
        });

        it("should reject if all promises are rejected", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("rejected1"), 100)),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected2"), 50)),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected3"), 150))
            ];

            const theIterator = promises[Symbol.iterator]();
            const promise = createAnyPromise(theIterator);

            try {
                await promise;
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.deepEqual(e.errors, ["rejected1", "rejected2", "rejected3"],
                    "Expected the promise to be rejected with the contained exception - " + dumpObj(e));
            }
        });

        it("rejects with the runtime's AggregateError when it has one", async () => {
            let rejection: any = null;
            try {
                await createAnyPromise([ createRejectedPromise("rejected1"), createRejectedPromise("rejected2") ]);
            } catch (e) {
                rejection = e;
            }

            let AggregateErrorCls = (getGlobal() as any).AggregateError;
            assert.ok(rejection !== null, "Expected the promise to be rejected");
            assert.equal(rejection.name, "AggregateError", "Expected an AggregateError - " + dumpObj(rejection));
            assert.deepEqual(rejection.errors, [ "rejected1", "rejected2" ]);
            // The message of Promise.any() in V8, which the other implementations also use
            assert.equal(rejection.message, "All promises were rejected");
            if (AggregateErrorCls) {
                assert.ok(rejection instanceof AggregateErrorCls, "Expected the runtime's AggregateError - " + dumpObj(rejection));
            }
        });

        it("array: should resolve with the value of the first fulfilled promise", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 100)),
                createNewPromise((resolve) => setTimeout(() => resolve("fulfilled"), 50)),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 150))
            ];

            const promise = createAnyPromise(promises);

            const value = await promise;

            assert.equal(value, "fulfilled");
        });

        it("array: should resolve with the value of the first fulfilled promise", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 100)),
                createResolvedPromise(("resolved")),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected"), 150))
            ];

            const promise = createAnyPromise(promises);

            const value = await promise;

            assert.equal(value, "resolved");
        });

        it("array: should reject if all promises are rejected", async () => {
            const promises = [
                createNewPromise((_, reject) => setTimeout(() => reject("rejected1"), 100)),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected2"), 50)),
                createNewPromise((_, reject) => setTimeout(() => reject("rejected3"), 150))
            ];

            const promise = createAnyPromise(promises);

            try {
                await promise;
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.deepEqual(e.errors, ["rejected1", "rejected2", "rejected3"],
                    "Expected the promise to be rejected with the contained exception - " + dumpObj(e));
            }
        });

        it("should fulfill with undefined when a hole in a sparse array comes first", async () => {
            let input: any[] = [];
            input[1] = createResolvedPromise(2);

            let value = await createAnyPromise(input);

            assert.equal(value, undefined, "The hole is read as undefined, which fulfills first");
        });
    });

    describe("input that is not iterable", () => {
        async function _checkRejectsNotIterable(creator: (input: any) => PromiseLike<any>) {
            await _expectTypeErrorRejection(creator(undefined), "undefined");
            await _expectTypeErrorRejection(creator(null), "null");
            await _expectTypeErrorRejection(creator(42), "a number");
            await _expectTypeErrorRejection(creator({}), "an object");
            await _expectTypeErrorRejection(creator(createIterator<number>({ n: () => true })), "an iterator that is not iterable");
        }

        it("createAllPromise rejects with a TypeError", () => _checkRejectsNotIterable(createAllPromise));
        it("createAllSettledPromise rejects with a TypeError", () => _checkRejectsNotIterable(createAllSettledPromise));
        it("createRacePromise rejects with a TypeError", () => _checkRejectsNotIterable(createRacePromise));
        it("createAnyPromise rejects with a TypeError", () => _checkRejectsNotIterable(createAnyPromise));
    });

    describe("createAnyPromise with Iterator", () => {
        it("check create all settled with nothing", async () => {
            let theValues: any[] = [ ];
            let idx = -1
            
            function getNextFn() {
                idx++;
                let isDone = idx >= theValues.length;
                if (!isDone) {
                    // this is passed as the current iterator
                    // so you can directly assign the next "value" that will be returned
                    this.v = theValues[idx];
                }
            
                return isDone;
            }
            
            let theIterator = createIterator<number>({ n: getNextFn });
            try {
                createAnyPromise(theIterator as any);
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
            }
        });

        it("check create all settled with some values", async () => {
            let theValues = [ 1, 2, 3, 5, 8, 13, 21, 34, 55, 89 ];
            let idx = -1
            
            function getNextFn() {
                idx++;
                let isDone = idx >= theValues.length;
                if (!isDone) {
                    // this is passed as the current iterator
                    // so you can directly assign the next "value" that will be returned
                    this.v = theValues[idx];
                }
            
                return isDone;
            }
            
            let theIterator = createIterator<number>({ n: getNextFn });
            try {
                createAnyPromise(theIterator as any);
                assert.fail("Expected an exception to be thrown");
            } catch (e) {
                assert.ok(true, "Caught: " + dumpObj(e));
            }
        });
    });

}
