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

    _unhandledEvents.push(prefix + dumpObj(event) + (event && event.reason ? " :: " + dumpObj(event.reason) : ""));
    //console.log("Unhandled Rejection received: " + prefix + dumpObj(event));
}

/**
 * Returns whether an unhandled rejection has been reported with a reason whose description includes the message
 */
function _hasUnhandledReason(message: string) {
    let found = false;
    arrForEach(_unhandledEvents, (evt) => {
        if ((evt && evt.reason ? dumpObj(evt.reason) : String(evt)).indexOf(message) !== -1) {
            found = true;
            return -1;
        }
    });

    return found;
}

/**
 * Calls the function while the global Set is the value passed, as on a runtime without a Set (undefined) or on a
 * page that defines its own function named Set, and returns its result
 */
function _withGlobalSet<T>(value: any, fn: () => T): T {
    let globalObj = getGlobal() as any;
    let setDesc = Object.getOwnPropertyDescriptor(globalObj, "Set");

    Object.defineProperty(globalObj, "Set", { value: value, configurable: true, writable: true });
    try {
        return fn();
    } finally {
        if (setDesc) {
            Object.defineProperty(globalObj, "Set", setDesc);
        } else {
            delete globalObj["Set"];
        }
    }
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

describe("Native promise helpers when the global Promise is not a function", () => {
    afterEach(() => {
        _clearPromiseCache(true);
    });

    it("fall back to the async implementation", async () => {
        let globalObj = getGlobal() as any;
        let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");
        let promise: IPromise<number>;
        let allPromise: IPromise<number[]>;
        let resolved: IPromise<number>;

        // Clear the cached native Promise class, so it is looked up again while the global Promise is not a function
        _clearPromiseCache(true);
        Object.defineProperty(globalObj, "Promise", { value: {}, configurable: true, writable: true });
        try {
            promise = createNativePromise<number>((resolve) => {
                resolve(42);
            });
            allPromise = createNativeAllPromise([ 1, 2 ]);
            resolved = createNativeResolvedPromise(3);
        } finally {
            if (promiseDesc) {
                Object.defineProperty(globalObj, "Promise", promiseDesc);
            } else {
                delete globalObj["Promise"];
            }
        }

        assert.ok(!(promise instanceof Promise), "Expected the async implementation to be used");
        assert.equal(await promise, 42);
        assert.deepEqual(await allPromise, [ 1, 2 ]);
        assert.equal(await resolved, 3);
    });

    it("use the library implementation when the all, allSettled, race or any property of the global Promise isn't a function", async () => {
        let globalObj = getGlobal() as any;
        let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");
        let NativePromise = Promise;
        // A Promise class that creates native promises, but whose static helpers aren't functions
        let TestPromise: any = function (executor: any) {
            return new NativePromise(executor);
        };
        TestPromise.prototype = NativePromise.prototype;
        TestPromise.all = TestPromise.allSettled = TestPromise.race = TestPromise.any = "not a function";
        let allPromise: IPromise<number[]>;
        let settledPromise: IPromise<IPromiseResult<number>[]>;
        let racePromise: IPromise<number>;
        let anyPromise: IPromise<number>;

        _clearPromiseCache(true);
        Object.defineProperty(globalObj, "Promise", { value: TestPromise, configurable: true, writable: true });
        try {
            allPromise = createNativeAllPromise([ 1, createNativeResolvedPromise(2) ]);
            settledPromise = createNativeAllSettledPromise([ 3 ]);
            racePromise = createNativeRacePromise([ 4 ]);
            anyPromise = createNativeAnyPromise([ 5 ]);
        } finally {
            if (promiseDesc) {
                Object.defineProperty(globalObj, "Promise", promiseDesc);
            } else {
                delete globalObj["Promise"];
            }
        }

        assert.deepEqual(await allPromise, [ 1, 2 ]);
        assert.deepEqual(await settledPromise, [ { status: "fulfilled", value: 3 } ]);
        assert.equal(await racePromise, 4);
        assert.equal(await anyPromise, 5);
    });
});

describe("Native promise helpers that call the function of the native Promise class", () => {
    let NativePromise: any = (getGlobal() as any)["Promise"];
    let helpers: { [name: string]: (input: any) => IPromise<any> } = {
        all: createNativeAllPromise,
        allSettled: createNativeAllSettledPromise,
        race: createNativeRacePromise,
        any: createNativeAnyPromise
    };

    afterEach(() => {
        _clearPromiseCache(true);
    });

    /**
     * Calls the function while the global Promise is the value, with the cached native Promise class cleared, so the
     * helpers that it calls use the value
     */
    function _withGlobalPromise<T>(value: any, func: () => T): T {
        let globalObj = getGlobal() as any;
        let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");

        _clearPromiseCache(true);
        Object.defineProperty(globalObj, "Promise", { value: value, configurable: true, writable: true });
        try {
            return func();
        } finally {
            if (promiseDesc) {
                Object.defineProperty(globalObj, "Promise", promiseDesc);
            } else {
                delete globalObj["Promise"];
            }
        }
    }

    it("settle their promise in the same microtask as the native function", async () => {
        for (let name in helpers) {
            if (!NativePromise[name]) {
                continue;
            }

            let order: string[] = [];
            let thePromise = helpers[name]([ 1 ]);
            thePromise.then(() => order.push("helper"));
            NativePromise[name]([ 1 ]).then(() => order.push("native"));

            await createTimeoutPromise(10, true);
            assert.deepEqual(order, [ "helper", "native" ], "Expected the promise of " + name + " to settle when the native function's would");
            assert.equal(thePromise.state, "resolved", "Expected the state of the promise of " + name);
        }
    });

    it("resolve the race and any helpers with the value that the native function resolves with", async () => {
        for (let name of [ "race", "any" ]) {
            if (!NativePromise[name]) {
                continue;
            }

            let results: string[] = [];
            for (let create of [ helpers[name], (input: any) => NativePromise[name](input) ]) {
                let reads = 0;
                // A getter that returns a then function from its third read, after the value is fulfilled and once the
                // native function's promise has been resolved with it
                let value = Object.defineProperty({ id: "the value" }, "then", {
                    get: () => (++reads > 2 ? (resolve: any) => resolve({ id: "a later read" }) : undefined)
                });

                results.push((await create([ NativePromise.resolve(value) ])).id);
            }

            assert.deepEqual(results, [ "the value", "the value" ], "Expected the value that the native function resolves with for " + name);
        }
    });

    it("keep the state of a race that is fulfilled before a later element rejects", async () => {
        let rejectLater: (reason: any) => void;
        let later = new NativePromise((resolve: any, reject: any) => {
            rejectLater = reject;
        });

        let thePromise = createNativeRacePromise([ 1, later ]);
        assert.equal(await thePromise, 1);
        assert.equal(thePromise.state, "resolved");

        rejectLater(new Error("later"));
        await createTimeoutPromise(10, true);
        assert.equal(thePromise.state, "resolved", "Expected the state to stay resolved when a later element rejects");
    });

    it("follow the promise of a function that doesn't create its promise with the constructor that it is called with", async () => {
        // A Promise class that creates native promises, and whose functions ignore the constructor that they are called
        // with (as the functions of the PolyPromise class do)
        let TestPromise: any = function (executor: any) {
            return new NativePromise(executor);
        };
        TestPromise.prototype = NativePromise.prototype;
        TestPromise.resolve = (value: any) => NativePromise.resolve(value);
        TestPromise.all = (input: any) => NativePromise.all(input);
        TestPromise.allSettled = (input: any) => NativePromise.allSettled(input);
        TestPromise.race = (input: any) => NativePromise.race(input);
        TestPromise.any = (input: any) => NativePromise.any(input);

        let promises: IPromise<any>[] = _withGlobalPromise(TestPromise, () => [
            createNativeAllPromise([ 1, 2 ]),
            createNativeAllSettledPromise([ 3 ]),
            createNativeRacePromise([ 4 ]),
            createNativeAnyPromise([ 5 ])
        ]);

        assert.deepEqual(await promises[0], [ 1, 2 ]);
        assert.deepEqual(await promises[1], [ { status: "fulfilled", value: 3 } ]);
        assert.equal(await promises[2], 4);
        assert.equal(await promises[3], 5);
        arrForEach(promises, (thePromise, idx) => {
            assert.equal(thePromise.state, "resolved", "Expected the state of promise " + idx);
        });
    });

    it("reject their promise with the error of a function that throws", async () => {
        // Including errors that are falsy values
        for (let error of [ new Error("Thrown by the function"), undefined, null, 0, "" ]) {
            let TestPromise: any = function (executor: any) {
                return new NativePromise(executor);
            };
            TestPromise.prototype = NativePromise.prototype;
            TestPromise.all = TestPromise.allSettled = TestPromise.race = TestPromise.any = () => {
                throw error;
            };

            let promises: IPromise<any>[] = _withGlobalPromise(TestPromise, () => [
                createNativeAllPromise([ 1 ]),
                createNativeAllSettledPromise([ 1 ]),
                createNativeRacePromise([ 1 ]),
                createNativeAnyPromise([ 1 ])
            ]);

            for (let idx = 0; idx < promises.length; idx++) {
                let outcome: any = await promises[idx].then(() => "fulfilled", (reason) => ({ reason: reason }));
                assert.ok(outcome !== "fulfilled" && outcome.reason === error, "Expected the error " + dumpObj(error) + " of the function for promise " + idx + " - " + dumpObj(outcome));
                assert.equal(promises[idx].state, "rejected", "Expected the state of promise " + idx);
            }
        }
    });

    it("reject their promise when reading the function throws", async () => {
        let error = new Error("Thrown by the getter");
        let TestPromise: any = function (executor: any) {
            return new NativePromise(executor);
        };
        TestPromise.prototype = NativePromise.prototype;
        arrForEach([ "all", "allSettled", "race", "any" ], (name) => {
            let reads = 0;
            // The first read finds the function, when the helper is created; the next one throws, when it is called
            Object.defineProperty(TestPromise, name, {
                get: () => {
                    if (++reads > 1) {
                        throw error;
                    }

                    return NativePromise[name];
                }
            });
        });

        let promises: IPromise<any>[] = _withGlobalPromise(TestPromise, () => [
            createNativeAllPromise([ 1 ]),
            createNativeAllSettledPromise([ 1 ]),
            createNativeRacePromise([ 1 ]),
            createNativeAnyPromise([ 1 ])
        ]);

        for (let idx = 0; idx < promises.length; idx++) {
            assert.ok(await promises[idx].then(() => null, (reason) => reason) === error, "Expected the error of the getter for promise " + idx);
            assert.equal(promises[idx].state, "rejected", "Expected the state of promise " + idx);
        }
    });

    it("set the state of a promise that the function creates with an executor that takes no functions and settles itself", async () => {
        // As es6-promise's Promise.all: the function creates its promise with an executor that takes neither the resolve
        // nor the reject function, and settles the promise with the functions that the class keeps for each promise
        let TestPromise: any = function (executor: any) {
            let settle: any;
            let thePromise = new NativePromise((resolve: any, reject: any) => {
                settle = { resolve: resolve, reject: reject };
                executor(resolve, reject);
            });
            thePromise._settle = settle;

            return thePromise;
        };
        TestPromise.prototype = NativePromise.prototype;
        TestPromise.resolve = (value: any) => NativePromise.resolve(value);
        arrForEach([ "all", "allSettled", "race", "any" ], (name) => {
            TestPromise[name] = function (this: any, input: any) {
                let thePromise = new this(function () {
                    // Takes no functions
                });
                NativePromise[name](input).then((value: any) => thePromise._settle.resolve(value), (reason: any) => thePromise._settle.reject(reason));

                return thePromise;
            };
        });

        let error = new Error("rejected");
        let promises: IPromise<any>[] = _withGlobalPromise(TestPromise, () => [
            createNativeAllPromise([ 1, 2 ]),
            createNativeAllSettledPromise([ 3 ]),
            createNativeRacePromise([ 4 ]),
            createNativeAnyPromise([ 5 ]),
            createNativeAllPromise([ NativePromise.reject(error) ]),
            createNativeRacePromise([ NativePromise.reject(error) ])
        ]);

        assert.deepEqual(await promises[0], [ 1, 2 ]);
        assert.deepEqual(await promises[1], [ { status: "fulfilled", value: 3 } ]);
        assert.equal(await promises[2], 4);
        assert.equal(await promises[3], 5);
        assert.ok(await promises[4].then(() => null, (reason) => reason) === error, "Expected the rejection of the all helper");
        assert.ok(await promises[5].then(() => null, (reason) => reason) === error, "Expected the rejection of the race helper");
        arrForEach(promises, (thePromise, idx) => {
            assert.equal(thePromise.state, idx < 4 ? "resolved" : "rejected", "Expected the state of promise " + idx);
        });
    });

    it("give the function a constructor with the reject function of the class", async () => {
        // As lie's Promise.all and Promise.race, which reject an input that isn't an array with this.reject()
        let error = new TypeError("must be an array");
        let TestPromise: any = function (executor: any) {
            return new NativePromise(executor);
        };
        TestPromise.prototype = NativePromise.prototype;
        TestPromise.resolve = (value: any) => NativePromise.resolve(value);
        TestPromise.reject = (reason: any) => NativePromise.reject(reason);
        arrForEach([ "all", "allSettled", "race", "any" ], (name) => {
            TestPromise[name] = function (this: any, input: any) {
                return Array.isArray(input) ? NativePromise[name](input) : this.reject(error);
            };
        });

        let promises: IPromise<any>[] = _withGlobalPromise(TestPromise, () => [
            createNativeAllPromise("not an array" as any),
            createNativeAllSettledPromise("not an array" as any),
            createNativeRacePromise("not an array" as any),
            createNativeAnyPromise("not an array" as any)
        ]);

        for (let idx = 0; idx < promises.length; idx++) {
            let reason = await promises[idx].then(() => null, (reason) => reason);
            assert.ok(reason === error, "Expected the error of the function for promise " + idx + " - " + dumpObj(reason));
            assert.equal(promises[idx].state, "rejected", "Expected the state of promise " + idx);
        }
    });

    it("read the resolve function of the class once, as the native function does", async () => {
        let reads = 0;
        // A Promise class with the native functions, which read the resolve function of the class they are called with
        let TestPromise: any = function (executor: any) {
            return new NativePromise(executor);
        };
        TestPromise.prototype = NativePromise.prototype;
        Object.defineProperty(TestPromise, "resolve", {
            get: () => {
                reads++;
                return (value: any) => NativePromise.resolve(value);
            }
        });

        for (let name in helpers) {
            if (!NativePromise[name]) {
                continue;
            }

            TestPromise[name] = NativePromise[name];
            reads = 0;
            let thePromise = _withGlobalPromise(TestPromise, () => helpers[name]([ 1, 2, 3 ]));
            assert.equal(reads, 1, "Expected the resolve function to be read once for " + name);
            assert.ok(await thePromise.then(() => true, () => true), "Expected the promise of " + name + " to settle");
        }
    });

    it("reject their promise without reading the input when the resolve function of the class isn't a function", async () => {
        let TestPromise: any = function (executor: any) {
            return new NativePromise(executor);
        };
        TestPromise.prototype = NativePromise.prototype;
        TestPromise.resolve = "not a function";

        for (let name in helpers) {
            if (!NativePromise[name]) {
                continue;
            }

            TestPromise[name] = NativePromise[name];
            for (let isEmpty of [ false, true ]) {
                let reads = 0;
                let input = createIterable<number>({
                    n: function () {
                        reads++;
                        this.v = reads;
                        return isEmpty || reads > 2;
                    }
                });

                let thePromise = _withGlobalPromise(TestPromise, () => helpers[name](input));
                let reason = await thePromise.then(() => null, (reason) => reason);
                let desc = name + (isEmpty ? " with an empty input" : "");
                assert.ok(reason instanceof TypeError, "Expected a TypeError for " + desc + " - " + dumpObj(reason));
                assert.equal(reads, 0, "Expected the input not to be read for " + desc);
                assert.equal(thePromise.state, "rejected", "Expected the state of the promise of " + desc);
            }
        }
    });

    it("are already settled when they are returned for an empty input, as the promise of the native function is", async () => {
        let expected: { [name: string]: string } = { all: "resolved", allSettled: "resolved", race: "pending", any: "rejected" };
        for (let name in helpers) {
            if (!NativePromise[name]) {
                continue;
            }

            let called = false;
            let thePromise = helpers[name]([]);
            thePromise.then(() => {
                called = true;
            }, () => {
                called = true;
            });
            assert.equal(thePromise.state, expected[name], "Expected the state of the promise of " + name + " when it is returned");
            assert.ok(!called, "Expected the chained operations of " + name + " to execute asynchronously");

            await createTimeoutPromise(10, true);
            assert.equal(called, name !== "race", "Expected the chained operations of " + name + " to have executed");
        }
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

describe("Native promise helpers when the runtime has no native Promise", () => {
    beforeEach(() => {
        // Use the test hook to disable the native Promise, so the helpers fall back to the async implementation
        _clearPromiseCache(false);
    });

    afterEach(() => {
        _clearPromiseCache(true);
    });

    it("create promises with the async implementation", async () => {
        let promise = createNativePromise<number>((resolve) => {
            resolve(42);
        });

        assert.ok(!(promise instanceof Promise), "Expected the async implementation to be used");
        assert.ok(!(createNativeResolvedPromise(1) instanceof Promise), "Expected the resolved helper to use the async implementation");
        assert.ok(!(createNativeAllPromise([1]) instanceof Promise), "Expected the all helper to use the async implementation");
        assert.equal(await promise, 42);
    });

    it("use the timeout to schedule the chained operations", async () => {
        // The old fallback ignored the timeout, so the chained operations ran almost immediately. Allow for timers
        // that run up to a few milliseconds early.
        const timeout = 100;
        const minElapsed = timeout - 10;

        function _elapsed(name: string, create: () => PromiseLike<any>, rejects?: boolean): PromiseLike<void> {
            let start = Date.now();
            let promise = create();
            let onSettled = () => {
                let elapsed = Date.now() - start;
                assert.ok(elapsed >= minElapsed, "Expected the chained operation of " + name + " to wait for the timeout of " + timeout + "ms, it ran after " + elapsed + "ms");
            };

            return rejects ? promise.then(() => {
                assert.fail("Expected " + name + " to be rejected");
            }, onSettled) : promise.then(onSettled);
        }

        // Run them together, so the test only waits for the longest one
        await Promise.all([
            _elapsed("createNativePromise", () => createNativePromise<number>((resolve) => {
                resolve(1);
            }, timeout)),
            _elapsed("createNativeResolvedPromise", () => createNativeResolvedPromise(1, timeout)),
            _elapsed("createNativeRejectedPromise", () => createNativeRejectedPromise(new Error("rejected"), timeout), true),
            _elapsed("createNativeAllPromise", () => createNativeAllPromise([1, 2], timeout)),
            _elapsed("createNativeAllSettledPromise", () => createNativeAllSettledPromise([1, 2], timeout)),
            _elapsed("createNativeRacePromise", () => createNativeRacePromise([1, 2], timeout)),
            _elapsed("createNativeAnyPromise", () => createNativeAnyPromise([1, 2], timeout)),
            _elapsed("createAsyncAllPromise", () => createAsyncAllPromise([1, 2], timeout)),
            _elapsed("createAsyncAllSettledPromise", () => createAsyncAllSettledPromise([1, 2], timeout)),
            _elapsed("createAsyncRacePromise", () => createAsyncRacePromise([1, 2], timeout)),
            _elapsed("createAsyncAnyPromise", () => createAsyncAnyPromise([1, 2], timeout))
        ]);

        try {
            setCreatePromiseImpl(createAsyncPromise);
            await Promise.all([
                _elapsed("createAllPromise", () => createAllPromise([1, 2], timeout)),
                _elapsed("createAllSettledPromise", () => createAllSettledPromise([1, 2], timeout)),
                _elapsed("createRacePromise", () => createRacePromise([1, 2], timeout)),
                _elapsed("createAnyPromise", () => createAnyPromise([1, 2], timeout))
            ]);
        } finally {
            setCreatePromiseImpl(null as any);
        }
    });
});

describe("Default helpers with a creator that doesn't catch an error of its executor", () => {
    afterEach(() => {
        setCreatePromiseImpl(null as any);
    });

    it("return a promise that is rejected with the error of the input", async () => {
        let NativePromise: any = (getGlobal() as any)["Promise"];
        // e.g. a creator that calls the executor once it has the functions of a deferred promise
        setCreatePromiseImpl(<T>(executor: PromiseExecutor<T>) => {
            let theResolve: any;
            let theReject: any;
            let promise = new NativePromise((resolve: any, reject: any) => {
                theResolve = resolve;
                theReject = reject;
            });

            executor(theResolve, theReject);
            return promise;
        });

        let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
            all: createAllPromise,
            allSettled: createAllSettledPromise,
            race: createRacePromise,
            any: createAnyPromise
        };

        for (let name in helpers) {
            let nativePromise = NativePromise.resolve(1);
            nativePromise.then = function () {
                throw new Error("Simulated then error");
            };

            let inputs: { [message: string]: any } = {
                "Input is not an iterable": 42,
                "Simulated then error": [ nativePromise ]
            };

            for (let message in inputs) {
                let promise: PromiseLike<any>;
                try {
                    promise = helpers[name](inputs[message]);
                } catch (e) {
                    assert.fail("Expected " + name + " to return a promise, it threw " + dumpObj(e));
                }

                let rejection: any;
                await promise.then(() => {
                    assert.fail("Expected " + name + " to reject");
                }, (reason) => {
                    rejection = reason;
                });
                assert.equal(rejection && rejection.message, message, "Expected " + name + " to reject with the error of the input");
            }
        }
    });
});

describe("Default helpers with a creator that has its own call property", () => {
    afterEach(() => {
        setCreatePromiseImpl(null as any);
    });

    it("call the creator without using its call property", async () => {
        let calls = 0;
        let creator: any = function <T>(executor: PromiseExecutor<T>, timeout?: number) {
            calls++;
            return createAsyncPromise<T>(executor, timeout);
        };

        // e.g. a function with a static member named call
        creator.call = function () {
            throw new Error("The call property of the creator was used");
        };
        setCreatePromiseImpl(creator);

        let promise = createPromise<number>((resolve) => {
            resolve(42);
        });

        assert.equal(await promise, 42, "Expected the promise to be resolved by the executor");
        assert.equal(calls, 1, "Expected createPromise to call the creator");
    });
});

describe("All, race and any helpers with a timeout and an item that is a thenable", () => {
    afterEach(() => {
        setCreatePromiseImpl(null as any);
    });

    it("use the result of a thenable before that of an item that settles later", async () => {
        // The timeout is for the operations chained to the helper's promise, so it must not delay the result of a thenable,
        // or of a thenable that it resolves with, as the result of the item that settles later would then be used
        let theTimeout = 60;
        let sets: { [name: string]: { all: any, race: any, any: any, creator?: any } } = {
            async: { all: createAsyncAllPromise, race: createAsyncRacePromise, any: createAsyncAnyPromise },
            idle: { all: createIdleAllPromise, race: createIdleRacePromise, any: createIdleAnyPromise },
            "default with createAsyncPromise": { all: createAllPromise, race: createRacePromise, any: createAnyPromise, creator: createAsyncPromise },
            "default with createIdlePromise": { all: createAllPromise, race: createRacePromise, any: createAnyPromise, creator: createIdlePromise }
        };

        // Start (and follow) all of them before waiting, as each takes at least the timeout
        let results: { [desc: string]: PromiseLike<any> } = {};
        for (let name in sets) {
            let helpers = sets[name];
            setCreatePromiseImpl(helpers.creator || null);

            for (let isNested of [ false, true ]) {
                let desc = name + (isNested ? " nested" : "");
                let createItems = (isRejected: boolean) => {
                    let thenable: any = {
                        then: (resolve: any, reject: any) => {
                            (isRejected ? reject : resolve)("thenable");
                        }
                    };

                    return [
                        isNested ? { then: (resolve: any) => resolve(thenable) } : thenable,
                        new Promise<any>((resolve, reject) => {
                            setTimeout(() => (isRejected ? reject : resolve)("later"), theTimeout / 3);
                        })
                    ];
                };

                results["race - " + desc] = Promise.resolve(helpers.race(createItems(false), theTimeout));
                results["any - " + desc] = Promise.resolve(helpers.any(createItems(false), theTimeout));
                results["all - " + desc] = Promise.resolve(helpers.all(createItems(true), theTimeout)).then(null, (reason: any) => reason);
            }
        }

        for (let desc in results) {
            assert.equal(await results[desc], "thenable", "Expected the first result for " + desc);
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

    it("Test promise with an executor that has its own call property, which a native Promise doesn't use", async () => {
        let executor: any = function (resolve: (value: number) => void) {
            resolve(42);
        };

        // e.g. a function with a static member named call
        executor.call = function () {
            throw new Error("The call property of the executor was used");
        };

        let promise = createNewPromise<number>(executor);
        assert.equal(await promise, 42, "Expected the promise to be resolved by the executor");
    });

    it("Test finally waits for a thenable that onFinally returns, reading its then property once", async () => {
        let reads = 0;
        let order: string[] = [];
        let thenable = {
            get then() {
                reads++;
                return (resolve: () => void) => {
                    order.push("thenable");
                    resolve();
                };
            }
        };

        // A then() that doesn't return a promise, as the native finally() waits for the result of onFinally
        let value = await createResolvedPromise(42).finally(() => thenable as any);
        assert.equal(value, 42, "Expected the value of the promise, not of the thenable");
        assert.equal(reads, 1, "Expected the then property of the result of onFinally to be read once");
        assert.deepEqual(order, [ "thenable" ], "Expected the thenable to be followed");

        reads = 0;
        let reason: any = null;
        try {
            await createRejectedPromise(new Error("rejected")).finally(() => thenable as any);
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason && reason.message, "rejected", "Expected the reason of the promise");
        assert.equal(reads, 1, "Expected the then property of the result of onFinally to be read once");

        let rejecting = {
            then: (_resolve: () => void, reject: (reason: any) => void) => {
                reject(new Error("onFinally"));
            }
        };

        reason = null;
        try {
            await createResolvedPromise(42).finally(() => rejecting as any);
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason && reason.message, "onFinally", "Expected the rejection of the thenable that onFinally returns");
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

    describe("promise state", () => {
        it("is set by the first call of the resolve or reject function", async () => {
            let resolvedFirst = createNewPromise<number>((resolve, reject) => {
                resolve(1);
                reject(new Error("rejected after resolving"));
            });
            let rejectedFirst = createNewPromise<number>((resolve, reject) => {
                reject(new Error("rejected"));
                resolve(1);
            });
            let rejectedResult = rejectedFirst.then(() => "fulfilled", (e) => "rejected: " + e.message);

            if (checkState) {
                assert.equal(resolvedFirst.state, "resolved", "Expected the state of the first call (resolve)");
                assert.equal(rejectedFirst.state, "rejected", "Expected the state of the first call (reject)");
            }

            assert.equal(await resolvedFirst, 1);
            assert.equal(await rejectedResult, "rejected: rejected");

            if (checkState) {
                assert.equal(resolvedFirst.state, "resolved", "Expected the state to stay resolved");
                assert.equal(rejectedFirst.state, "rejected", "Expected the state to stay rejected");
            }
        });

        it("is rejected when the executor throws before resolving, and stays resolved when it throws after", async () => {
            let thrown = createNewPromise<number>(() => {
                throw new Error("executor failed");
            });
            let thrownResult = thrown.then(() => "fulfilled", (e) => "rejected: " + e.message);
            let resolvedThenThrown = createNewPromise<number>((resolve) => {
                resolve(1);
                throw new Error("executor failed after resolving");
            });

            if (checkState) {
                assert.equal(thrown.state, "rejected", "Expected the promise to be rejected when the executor throws");
                assert.equal(resolvedThenThrown.state, "resolved", "Expected the promise to stay resolved when the executor throws after resolving");
            }

            assert.equal(await thrownResult, "rejected: executor failed");
            assert.equal(await resolvedThenThrown, 1);
        });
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

    describe("following a thenable that is a cycle", () => {
        // The native Promise (also used by the default helpers) follows the cycle forever, the other implementations
        // reject with a TypeError, as Promises/A+ encourages
        let detectsCycles = [ "async", "idle", "idle-def", "sync", "polyfill", "no-native" ].indexOf(testKey) !== -1;

        it("rejects with a TypeError when a thenable resolves with itself", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            let thenCalls = 0;
            let thenable: any = {
                then: function (onFulfilled: any) {
                    thenCalls++;
                    onFulfilled(thenable);
                }
            };

            await _expectTypeErrorRejection(createResolvedPromise(thenable), "a thenable that resolves with itself");
            assert.equal(thenCalls, 1, "Expected the thenable to be followed once");
        });

        it("rejects with a TypeError when two thenables resolve with each other", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            let first: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(second);
                }
            };
            let second: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(first);
                }
            };

            await _expectTypeErrorRejection(createResolvedPromise(first), "thenables that resolve with each other");
        });

        it("rejects with a TypeError when three thenables resolve with each other in turn", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            let thenCalls = 0;
            function _createThenable(getNext: () => any) {
                return {
                    then: function (onFulfilled: any, onRejected: any) {
                        thenCalls++;
                        if (thenCalls > 6) {
                            // Stop following a cycle that isn't detected, so the test fails instead of never settling
                            onRejected(new Error("The cycle was not detected"));
                        } else {
                            onFulfilled(getNext());
                        }
                    }
                };
            }

            let first: any = _createThenable(() => second);
            let second: any = _createThenable(() => third);
            let third: any = _createThenable(() => first);

            await _expectTypeErrorRejection(createResolvedPromise(first), "three thenables that resolve with each other in turn");
            assert.equal(thenCalls, 3, "Expected each thenable to be followed once");
        });

        it("rejects with a TypeError when a thenable resolves with itself later", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            let thenable: any = {
                then: function (onFulfilled: any) {
                    scheduleTimeout(() => {
                        onFulfilled(thenable);
                    }, 0);
                }
            };

            await _expectTypeErrorRejection(createResolvedPromise(thenable), "a thenable that resolves with itself later");
        });

        it("rejects with a TypeError when two thenables resolve with each other on a runtime without a Set", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            let thenCalls = 0;
            function _createThenable(getNext: () => any) {
                return {
                    then: function (onFulfilled: any, onRejected: any) {
                        thenCalls++;
                        if (thenCalls > 4) {
                            // Stop following a cycle that isn't detected, so the test fails instead of never settling
                            onRejected(new Error("The cycle was not detected"));
                        } else {
                            // Resolve later, so the cycle is also checked after the global Set is restored
                            scheduleTimeout(() => {
                                onFulfilled(getNext());
                            }, 0);
                        }
                    }
                };
            }

            let first: any = _createThenable(() => second);
            let second: any = _createThenable(() => first);

            // The promise creates the collection of the thenables it follows when it follows the first one, which is
            // an array without a Set
            let thePromise = _withGlobalSet(undefined, () => createResolvedPromise(first));

            await _expectTypeErrorRejection(thePromise, "thenables that resolve with each other without a Set");
            assert.equal(thenCalls, 2, "Expected each thenable to be followed once");
        });

        it("rejects with a TypeError when later thenables resolve with each other on a runtime without a Set", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            let thenCalls = 0;
            function _createThenable(getNext: () => any) {
                return {
                    then: function (onFulfilled: any, onRejected: any) {
                        thenCalls++;
                        if (thenCalls > 6) {
                            // Stop following a cycle that isn't detected, so the test fails instead of overflowing the stack
                            onRejected(new Error("The cycle was not detected"));
                        } else {
                            onFulfilled(getNext());
                        }
                    }
                };
            }

            // The cycle doesn't include the first thenable, so the array must also keep each later thenable
            let first: any = _createThenable(() => second);
            let second: any = _createThenable(() => third);
            let third: any = _createThenable(() => second);

            let thePromise = _withGlobalSet(undefined, () => createResolvedPromise(first));

            await _expectTypeErrorRejection(thePromise, "later thenables that resolve with each other without a Set");
            assert.equal(thenCalls, 3, "Expected each thenable to be followed once");
        });

        it("follows thenables when the global Set isn't a working Set", async function () {
            // Each Set is checked in turn, which the idle implementations can defer
            this.timeout(10000);

            // e.g. a page's own function named Set, which needs an argument (so adding a value throws), returns an
            // object without the add and has functions (or only one of them), or throws, or whose has function
            // always returns true, or always returns false (it keeps nothing), or throws
            let PageSet: any = function (this: any, values: any[]) {
                this.values = values;
            };
            PageSet.prototype.add = function (value: any) {
                this.values.push(value);
            };
            PageSet.prototype.has = function (value: any) {
                return this.values.indexOf(value) !== -1;
            };

            let notASet: any[] = [
                function (this: any, key: any, value: any) {
                    this.key = key;
                    this.value = value;
                },
                function () {
                    throw new Error("Not a Set");
                },
                PageSet,
                function (this: any) {
                    this.add = function () {
                        // Doesn't keep the value
                    };
                },
                function (this: any) {
                    this.has = function () {
                        return false;
                    };
                },
                function (this: any) {
                    this.add = function () {
                        // Doesn't keep the value
                    };
                    this.has = function () {
                        return true;
                    };
                },
                function (this: any) {
                    this.add = function () {
                        // Doesn't keep the value
                    };
                    this.has = function () {
                        return false;
                    };
                },
                function (this: any) {
                    this.add = function () {
                        // Doesn't keep the value
                    };
                    this.has = function () {
                        throw new Error("Not a Set");
                    };
                }
            ];

            for (let lp = 0; lp < notASet.length; lp++) {
                let thenCalls = 0;
                let inner: any = {
                    then: function (onFulfilled: any) {
                        onFulfilled(42);
                    }
                };
                let outer: any = {
                    then: function (onFulfilled: any) {
                        onFulfilled(inner);
                    }
                };
                let thenable: any = {
                    then: function (onFulfilled: any, onRejected: any) {
                        thenCalls++;
                        if (thenCalls > 4) {
                            // Stop following a cycle that isn't detected, so the test fails instead of overflowing the stack
                            onRejected(new Error("The cycle was not detected"));
                        } else {
                            onFulfilled(thenable);
                        }
                    }
                };

                let followed = _withGlobalSet(notASet[lp], () => createResolvedPromise<number>(outer));
                assert.equal(await followed, 42, "Expected the nested thenables to be followed with Set " + lp);
                if (detectsCycles) {
                    let cycle = _withGlobalSet(notASet[lp], () => createResolvedPromise(thenable));
                    await _expectTypeErrorRejection(cycle, "a thenable that resolves with itself with Set " + lp);
                }
            }
        });

        it("rejects when the global Set throws for a later thenable", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            // e.g. a page's own function named Set whose instances only hold one value: the promise rejects with
            // the error of its add function, where it would otherwise never settle
            let OneValueSet: any = function (this: any) {
                this.values = [];
            };
            OneValueSet.prototype.add = function (value: any) {
                if (this.values.length) {
                    throw new Error("Only one value");
                }

                this.values.push(value);
            };
            OneValueSet.prototype.has = function (value: any) {
                return this.values.indexOf(value) !== -1;
            };

            let inner: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(42);
                }
            };
            let outer: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(inner);
                }
            };

            // The promise creates its Set when it follows the first thenable, and adds the second one to it
            let followed = _withGlobalSet(OneValueSet, () => createResolvedPromise<number>(outer));
            let reason: any;
            try {
                await followed;
            } catch (e) {
                reason = e;
            }

            assert.ok(reason, "Expected the promise to be rejected");
            assert.equal(reason.message, "Only one value", "Expected the error of the Set's add function");
        });

        it("detects a cycle without a Set when arrays have add and has functions", async function () {
            if (!detectsCycles) {
                this.skip();
            }

            // e.g. a page that adds these functions to arrays, which the Set polyfill of the thenables must not use
            let arrayProto: any = Array.prototype;
            let thenCalls = 0;
            let thenable: any = {
                then: function (onFulfilled: any, onRejected: any) {
                    thenCalls++;
                    if (thenCalls > 4) {
                        // Stop following a cycle that isn't detected, so the test fails instead of overflowing the stack
                        onRejected(new Error("The cycle was not detected"));
                    } else {
                        onFulfilled(thenable);
                    }
                }
            };
            let inner: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(42);
                }
            };
            let outer: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(inner);
                }
            };
            let cycle: IPromise<any>;
            let followed: IPromise<number>;

            Object.defineProperty(arrayProto, "add", {
                value: function () {
                    throw new Error("Not the add function of a Set");
                },
                configurable: true,
                writable: true
            });
            Object.defineProperty(arrayProto, "has", {
                value: function () {
                    return false;
                },
                configurable: true,
                writable: true
            });
            try {
                // These implementations follow the thenables within the call, while the functions are defined
                cycle = _withGlobalSet(undefined, () => createResolvedPromise(thenable));
                followed = _withGlobalSet(undefined, () => createResolvedPromise<number>(outer));
            } finally {
                delete arrayProto.add;
                delete arrayProto.has;
            }

            await _expectTypeErrorRejection(cycle, "a thenable that resolves with itself");
            assert.equal(thenCalls, 1, "Expected the thenable to be followed once");
            assert.equal(await followed, 42, "Expected the nested thenables to be followed");
        });

        it("follows a thenable that is used by more than one promise, or resolves with another thenable", async () => {
            let inner: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(42);
                }
            };
            let outer: any = {
                then: function (onFulfilled: any) {
                    onFulfilled(inner);
                }
            };

            assert.equal(await createResolvedPromise<number>(outer), 42);
            assert.equal(await createResolvedPromise<number>(outer), 42);
            assert.equal(await createResolvedPromise<number>(inner), 42);
        });

        it("fulfills with a thenable that resolves with itself once it is no longer a thenable", async () => {
            // The cycle is only checked once "then" is read again, as the native Promise fulfills with a value whose
            // "then" isn't a function
            let value: any = {
                then: function (onFulfilled: any) {
                    delete value.then;
                    onFulfilled(value);
                }
            };

            assert.ok(await createResolvedPromise(value) === value, "Expected the promise to be fulfilled with the object");
        });

        it("fulfills with a thenable that resolves with itself later once it is no longer a thenable", async () => {
            let value: any = {
                then: function (onFulfilled: any) {
                    value.then = undefined;
                    scheduleTimeout(() => {
                        onFulfilled(value);
                    }, 0);
                }
            };

            assert.ok(await createResolvedPromise(value) === value, "Expected the promise to be fulfilled with the object");
        });
    });

    describe("createResolvedPromise with a promise or thenable", () => {
        it("reports an unhandled rejection when a thenable it follows rejects without a rejection handler", async () => {
            let thenable: any = {
                then: function (_onFulfilled: any, onRejected: any) {
                    onRejected(new Error("Simulated followed thenable rejection"));
                }
            };

            createResolvedPromise(thenable);

            // Wait for the unhandled rejection to be reported
            for (let attempt = 0; attempt < 20 && !_hasUnhandledReason("Simulated followed thenable rejection"); attempt++) {
                await new Promise<void>((resolve) => {
                    scheduleTimeout(() => resolve(), 50);
                });
            }

            assert.ok(_hasUnhandledReason("Simulated followed thenable rejection"), "Expected an unhandled rejection with the thenable's error to be reported - " + dumpObj(_unhandledEvents));
        });

        it("returns the same instance when passed a promise", async () => {
            let promise = createNewPromise<number>((resolve) => {
                resolve(42);
            });

            let resolved = createResolvedPromise(promise);
            assert.ok(resolved === promise, "Expected the promise to be returned unchanged");
            assert.equal(await resolved, 42);
        });

        it("returns a new promise that follows a thenable which only has a then() function", async () => {
            let thenCalls = 0;
            let thenable: PromiseLike<number> = {
                then: function (onFulfilled: any) {
                    thenCalls++;
                    onFulfilled(42);
                    return this;
                }
            };

            let resolved: IPromise<number> = createResolvedPromise(thenable);

            // A native promise (Promise.resolve(), and the native and default helpers) calls then() in a microtask,
            // the others (including the "no-native" helpers, which use the async implementation) within the call
            let thenInCall = !(resolved instanceof Promise);
            assert.equal(thenCalls, thenInCall ? 1 : 0, "Expected the then() function to be called " + (thenInCall ? "within the call" : "later"));
            if (!thenInCall) {
                // The job that calls then() was queued when the promise was resolved, so it runs before these
                // microtasks, where a timer would not have run yet
                await Promise.resolve();
                await Promise.resolve();
                assert.equal(thenCalls, 1, "Expected the then() function to be called in a microtask");
            }
            assert.ok(resolved !== (thenable as any), "Expected a new promise instance");
            assert.ok(isPromiseLike(resolved), "Expected the result to be a promise");
            assert.equal(typeof resolved.catch, "function", "Expected the result to have a catch() function");
            assert.equal(typeof resolved.finally, "function", "Expected the result to have a finally() function");

            let finallyCalled = false;
            let value = await resolved.finally(() => {
                finallyCalled = true;
            });

            assert.equal(value, 42, "Expected the value of the thenable");
            assert.ok(finallyCalled, "Expected the finally() callback to have been called");
            assert.equal(thenCalls, 1, "Expected the then() function of the thenable to be called once");
        });

        it("returns a new promise that rejects when a thenable which only has a then() function rejects", async () => {
            let thenable: PromiseLike<number> = {
                then: function (_onFulfilled: any, onRejected: any) {
                    onRejected(new Error("thenable rejected"));
                    return this;
                }
            };

            let resolved = createResolvedPromise(thenable);
            assert.ok(resolved !== (thenable as any), "Expected a new promise instance");

            let result = await resolved.catch((e) => "caught: " + e.message);
            assert.equal(result, "caught: thenable rejected");
        });

        it("returns a new promise that follows a thenable which has then() and catch() but no finally()", async () => {
            let thenable = {
                then: function (onFulfilled: any) {
                    onFulfilled("value");
                    return this;
                },
                catch: function () {
                    return this;
                }
            };

            let resolved = createResolvedPromise<string>(thenable);
            assert.ok(resolved !== (thenable as any), "Expected a new promise instance");
            assert.equal(typeof resolved.finally, "function", "Expected the result to have a finally() function");
            assert.equal(await resolved, "value");
        });

        it("returns a new promise that follows a thenable which has then() and finally() but no catch()", async () => {
            let thenable = {
                then: function (onFulfilled: any) {
                    onFulfilled("value");
                    return this;
                },
                finally: function () {
                    return this;
                }
            };

            let resolved = createResolvedPromise<string>(thenable as any);
            assert.ok(resolved !== (thenable as any), "Expected a new promise instance");
            assert.equal(typeof resolved.catch, "function", "Expected the result to have a catch() function");
            assert.equal(await resolved, "value");
        });

        it("returns a new promise fulfilled with a primitive value whose prototype has then(), catch() and finally()", async () => {
            let proto = String.prototype as any;
            let names = [ "then", "catch", "finally" ];
            let descs = names.map((name) => Object.getOwnPropertyDescriptor(proto, name));
            let resolved: IPromise<string>;

            // As with Promise.resolve(), only an object or a function can be a promise or a thenable. The prototype is
            // restored before any other code can run
            names.forEach((name) => {
                Object.defineProperty(proto, name, { value: function () {
                    return this;
                }, configurable: true, writable: true });
            });
            try {
                resolved = createResolvedPromise("abc");
            } finally {
                names.forEach((name, idx) => {
                    if (descs[idx]) {
                        Object.defineProperty(proto, name, descs[idx]);
                    } else {
                        delete proto[name];
                    }
                });
            }

            assert.ok(resolved !== ("abc" as any), "Expected a new promise instance");
            assert.equal(typeof resolved.then, "function", "Expected the result to be a promise");
            assert.equal(await resolved, "abc");
        });

        it("returns a new promise that follows a thenable whose finally is not a function", async () => {
            let thenable = {
                then: function (onFulfilled: any) {
                    onFulfilled("value");
                    return this;
                },
                catch: function () {
                    return this;
                },
                finally: "not a function"
            };

            let resolved = createResolvedPromise<string>(thenable as any);
            assert.ok(resolved !== (thenable as any), "Expected a new promise instance");
            assert.equal(typeof resolved.finally, "function", "Expected the result to have a finally() function");
            assert.equal(await resolved, "value");
        });

        it("returns a new promise that follows a thenable whose catch or finally property throws when read", async () => {
            let throwsOnCatch: any = {
                then: function (onFulfilled: any) {
                    onFulfilled("catch");
                    return this;
                }
            };
            Object.defineProperty(throwsOnCatch, "catch", {
                get: function () {
                    throw new Error("catch getter");
                }
            });

            let throwsOnFinally: any = {
                then: function (onFulfilled: any) {
                    onFulfilled("finally");
                    return this;
                },
                catch: function () {
                    return this;
                }
            };
            Object.defineProperty(throwsOnFinally, "finally", {
                get: function () {
                    throw new Error("finally getter");
                }
            });

            for (const thenable of [ throwsOnCatch, throwsOnFinally ]) {
                let resolved = createResolvedPromise<string>(thenable);
                assert.ok(resolved !== thenable, "Expected a new promise instance");
                assert.equal(typeof resolved.finally, "function", "Expected the result to have a finally() function");
                assert.equal(await resolved, thenable === throwsOnCatch ? "catch" : "finally");
            }
        });

        it("returns a promise that rejects, instead of throwing, when the then property of the value throws when read", async () => {
            let value: any = {};
            Object.defineProperty(value, "then", {
                get: function () {
                    throw new Error("then getter");
                }
            });

            let resolved = createResolvedPromise<string>(value);
            assert.ok(resolved !== value, "Expected a new promise instance");

            let result = await resolved.then(() => "fulfilled", (e) => "rejected: " + e.message);
            assert.equal(result, "rejected: then getter");
        });

        it("returns a new promise that follows a thenable without finally() when the global Promise is not a function", async () => {
            let thenable = {
                then: function (onFulfilled: any) {
                    onFulfilled("value");
                    return this;
                },
                catch: function () {
                    return this;
                }
            };

            // Create a promise first, so an implementation that caches the native Promise class has already done so
            await createResolvedPromise(1);

            let globalObj = getGlobal() as any;
            let promiseDesc = Object.getOwnPropertyDescriptor(globalObj, "Promise");
            let resolved: IPromise<string>;
            let syncPromise = createSyncPromise<number>((resolve) => resolve(1));
            let sameSync: IPromise<number>;

            // The global is restored before any other code can run
            Object.defineProperty(globalObj, "Promise", { value: {}, configurable: true, writable: true });
            try {
                resolved = createResolvedPromise<string>(thenable);
                sameSync = createResolvedPromise(syncPromise);
            } finally {
                if (promiseDesc) {
                    Object.defineProperty(globalObj, "Promise", promiseDesc);
                } else {
                    delete globalObj["Promise"];
                }
            }

            assert.ok(resolved !== (thenable as any), "Expected a new promise instance");
            assert.equal(await resolved, "value");

            // Checking for a native promise doesn't throw (it would without the check that the global Promise is a
            // function), so a promise of another implementation is still returned unchanged, except by
            // Promise.resolve(), which only returns its own promises unchanged
            if (testKey !== "system") {
                assert.ok(sameSync === syncPromise, "Expected the synchronous promise to be returned unchanged");
            }
            assert.equal(await sameSync, 1);
        });

        it("returns a native promise whose catch() or finally() is shadowed unchanged", async () => {
            let noCatch = Promise.resolve(1);
            (noCatch as any)["catch"] = undefined;
            let throwingCatch = Promise.resolve(2);
            Object.defineProperty(throwingCatch, "catch", {
                get: function () {
                    throw new Error("catch getter");
                }
            });
            let noFinally = Promise.resolve(3);
            (noFinally as any)["finally"] = undefined;

            assert.ok(createResolvedPromise(noCatch) === (noCatch as any), "Expected the promise without catch() to be returned unchanged");
            assert.ok(createResolvedPromise(throwingCatch) === (throwingCatch as any), "Expected the promise with a throwing catch getter to be returned unchanged");
            assert.ok(createResolvedPromise(noFinally) === (noFinally as any), "Expected the promise without finally() to be returned unchanged");
            assert.equal(await noCatch, 1);
            assert.equal(await throwingCatch, 2);
            assert.equal(await noFinally, 3);
        });

        it("returns a function with then(), catch() and finally() functions unchanged", async () => {
            let promise = createSyncPromise<number>((resolve) => resolve(42));
            let promiseFn: any = function () {
                return 0;
            };
            promiseFn.then = function (onFulfilled: any, onRejected: any) {
                return promise.then(onFulfilled, onRejected);
            };
            promiseFn["catch"] = function (onRejected: any) {
                return promise["catch"](onRejected);
            };
            promiseFn["finally"] = function (onFinally: any) {
                return promise["finally"](onFinally);
            };

            let resolved = createResolvedPromise<number>(promiseFn);
            if (testKey !== "system") {
                // Promise.resolve() only returns its own promises unchanged
                assert.ok(resolved === promiseFn, "Expected the function to be returned unchanged");
            }
            assert.equal(await resolved, 42);
        });

        it("reads each property once to check for a promise, and then again to follow a thenable", async () => {
            let promise = createSyncPromise<number>((resolve) => resolve(42));
            let reads = { then: 0, "catch": 0, "finally": 0 };
            function _counted(name: "then" | "catch" | "finally", value: any) {
                return {
                    get: function () {
                        reads[name]++;
                        return value;
                    }
                };
            }

            let full: any = {};
            Object.defineProperty(full, "then", _counted("then", function (onFulfilled: any, onRejected: any) {
                return promise.then(onFulfilled, onRejected);
            }));
            Object.defineProperty(full, "catch", _counted("catch", function (onRejected: any) {
                return promise["catch"](onRejected);
            }));
            Object.defineProperty(full, "finally", _counted("finally", function (onFinally: any) {
                return promise["finally"](onFinally);
            }));

            let resolvedFull = createResolvedPromise<number>(full);
            if (testKey !== "system") {
                assert.ok(resolvedFull === full, "Expected the object with then(), catch() and finally() to be returned unchanged");
                assert.deepEqual(reads, { then: 1, "catch": 1, "finally": 1 }, "Expected each property to be read once");
            }

            let thenReads = 0;
            let thenOnly: any = {};
            Object.defineProperty(thenOnly, "then", {
                get: function () {
                    thenReads++;
                    return function (onFulfilled: any) {
                        onFulfilled("value");
                    };
                }
            });

            assert.equal(await createResolvedPromise<string>(thenOnly), "value");
            // The check reads "then" once, and following the thenable reads it again (Promise.resolve() only follows it)
            assert.equal(thenReads, testKey === "system" ? 1 : 2, "Expected the then property to be read " + (testKey === "system" ? "once" : "twice"));
        });

        it("returns a promise from another implementation unchanged", async () => {
            let promises: { [key: string]: IPromise<number> } = {
                "native": new Promise<number>((resolve) => resolve(1)) as IPromise<number>,
                "async": createAsyncPromise<number>((resolve) => resolve(2)),
                "idle": createIdlePromise<number>((resolve) => resolve(3), 1),
                "sync": createSyncPromise<number>((resolve) => resolve(4)),
                "polyfill": new PolyPromise<number>((resolve) => resolve(5))
            };

            let expected = 1;
            for (const key of [ "native", "async", "idle", "sync", "polyfill" ]) {
                let promise = promises[key];
                let resolved = createResolvedPromise(promise);

                // The native Promise.resolve() only returns a native promise unchanged
                if (testKey !== "system" || key === "native") {
                    assert.ok(resolved === promise, "Expected the " + key + " promise to be returned unchanged");
                }

                assert.equal(await resolved, expected, "Expected the value of the " + key + " promise");
                expected++;
            }
        });

        it("returns a native promise unchanged when the runtime has no Promise.prototype.finally", async () => {
            let promise = new Promise<number>((resolve) => resolve(42));
            let proto = Promise.prototype as any;
            let finallyDesc = Object.getOwnPropertyDescriptor(proto, "finally");
            let resolved: IPromise<number>;

            // Simulate a runtime before ES2018, the prototype is restored before any other code can run (on a
            // runtime that really is before ES2018 there is no finally() to remove or restore)
            delete proto["finally"];
            try {
                assert.equal(typeof (promise as any)["finally"], "undefined", "Expected the native promise to have no finally()");
                resolved = createResolvedPromise(promise);
            } finally {
                if (finallyDesc) {
                    Object.defineProperty(proto, "finally", finallyDesc);
                }
            }

            assert.ok(resolved === (promise as any), "Expected the native promise to be returned unchanged");
            assert.equal(await resolved, 42);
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

    describe("items that don't follow Promises/A+, or an input that throws", function () {
        // Each test awaits several helpers in turn, which the idle implementations can defer
        this.timeout(10000);

        // The native helpers resolve each item with Promise.resolve(), so only the first call of a thenable's
        // callbacks is used, an error from its then rejects that item, and a thenable it resolves with is followed

        function _createSlow(value: any) {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(value);
                }, 10);
            });
        }

        function _createThenable(then: (onFulfilled: (value: any) => void, onRejected: (reason: any) => void) => void): any {
            return {
                then: then
            };
        }

        async function _getRejection(promise: PromiseLike<any>, name: string) {
            try {
                await promise;
            } catch (e) {
                return e;
            }

            assert.fail("Expected the promise for " + name + " to be rejected");
        }

        let error = new Error("Simulated then error");

        function _thenThrows() {
            return _createThenable(() => {
                throw error;
            });
        }

        // An object with then(), catch() and finally() functions, which the resolved helpers return unchanged
        function _createPromiseLike(then: (onFulfilled: (value: any) => void, onRejected: (reason: any) => void) => void): any {
            return {
                then: then,
                "catch": function () {
                    return this;
                },
                "finally": function () {
                    return this;
                }
            };
        }

        function _thenGetterThrows() {
            let value = {};
            Object.defineProperty(value, "then", {
                get: () => {
                    throw error;
                }
            });

            return value;
        }

        it("use the first call of a thenable's callbacks", async () => {
            let resolveTwice = () => _createThenable((onFulfilled) => {
                onFulfilled(1);
                onFulfilled(2);
            });
            let rejectTwice = () => _createThenable((onFulfilled, onRejected) => {
                onRejected("a");
                onRejected("b");
            });
            let resolveThenReject = () => _createThenable((onFulfilled, onRejected) => {
                onFulfilled(1);
                onRejected("a");
            });

            assert.deepEqual(await createAllPromise([ resolveTwice(), _createSlow("slow") ]), [ 1, "slow" ]);
            assert.deepEqual(await createAllPromise([ resolveThenReject(), 2 ]), [ 1, 2 ]);
            assert.deepEqual(await createAllSettledPromise([ resolveTwice(), rejectTwice(), _createSlow("slow") ]), [
                { status: "fulfilled", value: 1 },
                { status: "rejected", reason: "a" },
                { status: "fulfilled", value: "slow" }
            ]);
            assert.equal(await createAnyPromise([ rejectTwice(), _createSlow("slow") ]), "slow");
            assert.equal(await createRacePromise([ resolveThenReject() ]), 1);

            let promiseLikeResolveTwice = () => _createPromiseLike((onFulfilled) => {
                onFulfilled(1);
                onFulfilled(2);
            });
            let promiseLikeRejectTwice = () => _createPromiseLike((onFulfilled, onRejected) => {
                onRejected("a");
                onRejected("b");
            });

            assert.deepEqual(await createAllPromise([ promiseLikeResolveTwice(), _createSlow("slow") ]), [ 1, "slow" ]);
            assert.deepEqual(await createAllSettledPromise([ promiseLikeRejectTwice(), _createSlow("slow") ]), [
                { status: "rejected", reason: "a" },
                { status: "fulfilled", value: "slow" }
            ]);
            assert.equal(await createAnyPromise([ promiseLikeRejectTwice(), _createSlow("slow") ]), "slow");
        });

        it("reject an item whose then throws, or whose then property throws when read", async () => {
            let throwsAfterResolving = _createThenable((onFulfilled) => {
                onFulfilled(1);
                throw error;
            });

            assert.deepEqual(await createAllSettledPromise([ _thenThrows(), _thenGetterThrows(), throwsAfterResolving, 2 ]), [
                { status: "rejected", reason: error },
                { status: "rejected", reason: error },
                { status: "fulfilled", value: 1 },
                { status: "fulfilled", value: 2 }
            ]);

            let rejection = await _getRejection(createAnyPromise([ _thenThrows(), _thenGetterThrows() ]), "any");
            assert.ok(rejection instanceof Error, "Expected an AggregateError - " + dumpObj(rejection));
            assert.equal(rejection.name, "AggregateError");
            assert.equal(rejection.errors.length, 2);
            assert.ok(rejection.errors[0] === error && rejection.errors[1] === error, "Expected the errors of the items");
            assert.equal(await createAnyPromise([ _thenThrows(), _createSlow(1) ]), 1);

            assert.ok(await _getRejection(createAllPromise([ _thenThrows(), _createSlow(1) ]), "all") === error, "Expected the error of the item");
            assert.ok(await _getRejection(createAllPromise([ _thenGetterThrows() ]), "all") === error, "Expected the error of the item");
            assert.ok(await _getRejection(createRacePromise([ _thenThrows() ]), "race") === error, "Expected the error of the item");

            let promiseLikeThrows = _createPromiseLike(() => {
                throw error;
            });
            let promiseLikeThrowsAfterResolving = _createPromiseLike((onFulfilled) => {
                onFulfilled(3);
                throw error;
            });

            assert.deepEqual(await createAllSettledPromise([ promiseLikeThrows, promiseLikeThrowsAfterResolving ]), [
                { status: "rejected", reason: error },
                { status: "fulfilled", value: 3 }
            ]);
        });

        it("follow a thenable that an item's thenable resolves with", async () => {
            let nested = () => _createThenable((onFulfilled) => {
                onFulfilled(_createThenable((onInnerFulfilled) => {
                    onInnerFulfilled(5);
                }));
            });

            assert.deepEqual(await createAllPromise([ nested(), 1 ]), [ 5, 1 ]);
            assert.deepEqual(await createAllSettledPromise([ nested() ]), [ { status: "fulfilled", value: 5 } ]);
            assert.equal(await createRacePromise([ nested() ]), 5);
            assert.equal(await createAnyPromise([ nested() ]), 5);
        });

        it("wait for a pending promise that an item's thenable resolves with, ignoring its later calls and errors", async () => {
            let pending = (value: any, isThrown: boolean) => _createThenable((onFulfilled, onRejected) => {
                onFulfilled(_createSlow(value));
                if (isThrown) {
                    throw error;
                }

                onFulfilled("second");
                onRejected("third");
            });

            assert.deepEqual(await createAllPromise([ pending(1, false), pending(2, true) ]), [ 1, 2 ]);
            assert.deepEqual(await createAllSettledPromise([ pending(1, false), pending(2, true) ]), [
                { status: "fulfilled", value: 1 },
                { status: "fulfilled", value: 2 }
            ]);

            for (let isThrown of [ false, true ]) {
                assert.equal(await createRacePromise([ pending(1, isThrown) ]), 1, "Expected the value of the pending promise for race");
                assert.equal(await createAnyPromise([ pending(1, isThrown) ]), 1, "Expected the value of the pending promise for any");
            }
        });

        it("reject an item whose thenable later resolves with a value whose then throws, or whose then property throws when read", async () => {
            // An error thrown to the thenable, which calls the callback from a timer, would be an uncaught exception
            let later = (createValue: () => any) => _createThenable((onFulfilled) => {
                scheduleTimeout(() => {
                    onFulfilled(createValue());
                }, 5);
            });
            let getterThrowsUndefined = () => Object.defineProperty({}, "then", {
                get: () => {
                    throw undefined;
                }
            });
            let nativeThenThrows = () => {
                let nativePromise = (getGlobal() as any)["Promise"].resolve(1);
                nativePromise.then = () => {
                    throw error;
                };

                return nativePromise;
            };

            assert.deepEqual(await createAllSettledPromise([ later(_thenThrows), later(_thenGetterThrows), later(getterThrowsUndefined), later(nativeThenThrows), 2 ]), [
                { status: "rejected", reason: error },
                { status: "rejected", reason: error },
                { status: "rejected", reason: undefined },
                { status: "rejected", reason: error },
                { status: "fulfilled", value: 2 }
            ]);

            for (let createValue of [ _thenThrows, _thenGetterThrows, nativeThenThrows ]) {
                assert.ok(await _getRejection(createAllPromise([ later(createValue), 1 ]), "all") === error, "Expected the error of the value for all");
                assert.ok(await _getRejection(createRacePromise([ later(createValue) ]), "race") === error, "Expected the error of the value for race");
                assert.equal(await createAnyPromise([ later(createValue), _createSlow(1) ]), 1, "Expected the value of the other item for any");
            }
        });

        it("follow a thenable that an object with then, catch and finally functions resolves with", async () => {
            let resolvesWith = (then: (onFulfilled: (value: any) => void, onRejected: (reason: any) => void) => void) => _createPromiseLike((onFulfilled) => {
                onFulfilled(_createThenable(then));
            });
            let fulfilled = () => resolvesWith((onFulfilled) => {
                onFulfilled(5);
            });
            let rejected = () => resolvesWith((onFulfilled, onRejected) => {
                onRejected(error);
            });

            assert.deepEqual(await createAllPromise([ fulfilled(), 1 ]), [ 5, 1 ]);
            assert.ok(await _getRejection(createAllPromise([ rejected(), 1 ]), "all") === error, "Expected the reason of the thenable");
            assert.deepEqual(await createAllSettledPromise([ fulfilled(), rejected() ]), [
                { status: "fulfilled", value: 5 },
                { status: "rejected", reason: error }
            ]);
            assert.equal(await createRacePromise([ fulfilled() ]), 5);
            assert.equal(await createAnyPromise([ rejected(), _createSlow("slow") ]), "slow");
        });

        it("read the then property of an item, and of a thenable that it resolves with, once", async () => {
            let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
                all: createAllPromise,
                allSettled: createAllSettledPromise,
                race: createRacePromise,
                any: createAnyPromise
            };

            for (let name in helpers) {
                let reads: string[] = [];
                let createItem = (id: string, value: any) => Object.defineProperty({}, "then", {
                    get: () => {
                        reads.push(id);
                        return function (onFulfilled: (value: any) => void) {
                            onFulfilled(value);
                        };
                    }
                });

                await helpers[name]([ createItem("item", createItem("value", 1)) ]);
                assert.deepEqual(reads, [ "item", "value" ], "Expected each then property to be read once for " + name);
            }
        });

        it("not read the then property of the value of a native promise, as the native helpers don't", async () => {
            let NativePromise: any = (getGlobal() as any)["Promise"];
            let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
                all: createAllPromise,
                allSettled: createAllSettledPromise,
                race: createRacePromise,
                any: createAnyPromise
            };

            for (let name in helpers) {
                // The race and any helpers, as the native ones, resolve their promise with the value, which reads its then
                // property once to check for a thenable
                let expected = (name === "race" || name === "any") ? 1 : 0;

                let reads = 0;
                let value = Object.defineProperty({}, "then", {
                    get: () => {
                        reads++;
                    }
                });
                let nativePromise = NativePromise.resolve(value);

                // Creating the native promise reads it once. The reads are counted in then(), as awaiting a promise that
                // isn't a native promise reads the then property of its value again
                reads = 0;
                let count = await helpers[name]([ nativePromise ]).then(() => reads);
                assert.equal(count, expected, "Expected the then property of the value to be read " + expected + " times for " + name);
            }
        });

        it("call the then of an item, and of a thenable that it resolves with, with a shadowed call and apply property", async () => {
            let createItem = (value: any) => {
                let item = _createThenable(function (this: any, onFulfilled) {
                    onFulfilled(this === item ? value : "not called with the thenable as this");
                });
                item.then.call = item.then.apply = null;

                return item;
            };

            assert.deepEqual(await createAllPromise([ createItem(1), createItem(createItem(2)) ]), [ 1, 2 ]);
        });

        it("keep the value of a native promise that became a thenable after it was fulfilled", async () => {
            // The native helpers only call the then() of the native promise, a value is fulfilled with a then() here
            // only because it was added later
            let createItem = () => {
                let value: any = { name: "value" };
                let nativePromise = (getGlobal() as any)["Promise"].resolve(value);
                value.then = (onFulfilled: any) => {
                    onFulfilled("followed");
                };

                return { value: value, promise: nativePromise };
            };

            let item = createItem();
            assert.ok((await createAllPromise([ item.promise ]))[0] === item.value, "Expected the value for all");

            item = createItem();
            let settled: any = await createAllSettledPromise([ item.promise ]);
            assert.equal(settled[0].status, "fulfilled");
            assert.ok(settled[0].value === item.value, "Expected the value for allSettled");
        });

        it("reject an item with a TypeError when its thenable resolves with itself", async function () {
            if (testKey === "system" || testKey === "native") {
                // The native helpers follow it again in a new microtask each time, which blocks the event loop
                this.skip();
            }

            for (let create of [ _createThenable, _createPromiseLike ]) {
                let createItem = () => {
                    let item: any = create((onFulfilled) => {
                        onFulfilled(item);
                    });

                    return item;
                };

                await _expectTypeErrorRejection(createAllPromise([ createItem() ]), "all");
                await _expectTypeErrorRejection(createRacePromise([ createItem() ]), "race");
                let settled: any = await createAllSettledPromise([ createItem(), 2 ]);
                assert.equal(settled[0].status, "rejected");
                assert.ok(settled[0].reason instanceof TypeError, "Expected a TypeError - " + dumpObj(settled[0].reason));
                assert.deepEqual(settled[1], { status: "fulfilled", value: 2 });
                assert.equal(await createAnyPromise([ createItem(), 2 ]), 2);
            }
        });

        it("use the result of a thenable that settles at once in the order of the items", async () => {
            // The then() of a thenable is called as it is read, where the native helpers call it in a later microtask
            // and so use the value of the item after it first
            let isNativeHelper = testKey === "system" || testKey === "native";
            let createItem = () => _createThenable((onFulfilled) => {
                onFulfilled(1);
            });

            assert.equal(await createRacePromise([ createItem(), 2 ]), isNativeHelper ? 2 : 1);
            assert.equal(await createAnyPromise([ createItem(), 2 ]), isNativeHelper ? 2 : 1);
            assert.equal(await createRacePromise([ 2, createItem() ]), 2);
            assert.equal(await createAnyPromise([ 2, createItem() ]), 2);
        });

        it("follow a function with a then function, and a thenable whose catch property throws when read", async () => {
            let thenableFn: any = function () {
                // Only its then function is called
            };
            thenableFn.then = function (onFulfilled: any) {
                onFulfilled(9);
            };

            // Only the then property of an item is read, as with Promise.resolve()
            let catchGetterThrows = _createThenable((onFulfilled) => {
                onFulfilled(1);
            });
            Object.defineProperty(catchGetterThrows, "catch", {
                get: () => {
                    throw error;
                }
            });

            assert.deepEqual(await createAllPromise([ thenableFn ]), [ 9 ]);
            assert.deepEqual(await createAllPromise([ catchGetterThrows ]), [ 1 ]);
        });

        it("settle the race and any helpers with the first item that is a value", async () => {
            let value = { name: "value" };

            assert.ok(await createRacePromise([ value, 2 ]) === value, "Expected the race helper to use the first item");
            assert.ok(await createAnyPromise([ value, 2 ]) === value, "Expected the any helper to use the first item");
        });

        it("keep the race helper pending for an empty input, as Promise.race does", async () => {
            let settled = "";
            let race: any = createRacePromise([]);
            race.then(() => {
                settled = "fulfilled";
            }, () => {
                settled = "rejected";
            });

            if (race.state !== undefined) {
                assert.equal(race.state, "pending");
            }

            await _createSlow(0);
            assert.equal(settled, "", "Expected the promise not to settle");
        });

        it("reject the helper when the then of a native promise throws, as the native helpers do", async () => {
            // The native helpers call the then() of a native promise directly, where any other thenable is followed
            // by a new promise, so an error from it rejects the helper's promise instead of only that item
            let NativePromise: any = (getGlobal() as any)["Promise"];
            let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
                all: createAllPromise,
                allSettled: createAllSettledPromise,
                race: createRacePromise,
                any: createAnyPromise
            };

            for (let name in helpers) {
                // Also after an item that settles at once, as the native helpers use its result in a later microtask
                let inputs: { [desc: string]: (nativePromise: any) => any[] } = {
                    first: (nativePromise) => [ nativePromise, 2 ],
                    "after a value": (nativePromise) => [ 2, nativePromise ],
                    "after a rejected promise": (nativePromise) => [ createRejectedPromise(new Error("The earlier item")), nativePromise ]
                };

                for (let desc in inputs) {
                    let nativePromise = NativePromise.resolve(1);
                    nativePromise.then = function () {
                        throw error;
                    };

                    let rejection = await _getRejection(helpers[name](inputs[desc](nativePromise)), name + " " + desc);
                    assert.ok(rejection === error, "Expected the error of the then function for " + name + " " + desc + " - " + dumpObj(rejection));
                }
            }
        });

        it("stop reading and close the input when the then of a native promise throws, as the native helpers do", async () => {
            let NativePromise: any = (getGlobal() as any)["Promise"];
            let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
                all: createAllPromise,
                allSettled: createAllSettledPromise,
                race: createRacePromise,
                any: createAnyPromise
            };

            for (let name in helpers) {
                let nativePromise = NativePromise.resolve(1);
                nativePromise.then = function () {
                    throw error;
                };

                let reads = 0;
                let closed = 0;
                let input = createIterable<any>({
                    n: function () {
                        reads++;
                        this.v = reads === 1 ? nativePromise : 2;
                        return reads > 3;
                    },
                    r: (value) => {
                        closed++;
                        return value;
                    }
                });

                let rejection = await _getRejection(helpers[name](input), name);
                assert.ok(rejection === error, "Expected the error of the then function for " + name + " - " + dumpObj(rejection));
                assert.equal(reads, 1, "Expected no item to be read after the native promise for " + name);
                assert.equal(closed, 1, "Expected the input to be closed for " + name);
            }
        });

        it("fulfill a primitive item whose prototype has a then function", async () => {
            let numberProto: any = Number.prototype;
            let thenCalls = 0;
            let all: PromiseLike<any>;
            let allSettled: PromiseLike<any>;
            let race: PromiseLike<any>;
            let any: PromiseLike<any>;

            Object.defineProperty(numberProto, "then", {
                value: function () {
                    thenCalls++;
                },
                configurable: true,
                writable: true
            });
            try {
                all = createAllPromise([ 1, 2 ]);
                allSettled = createAllSettledPromise([ 1 ]);
                race = createRacePromise([ 3 ]);
                any = createAnyPromise([ 4 ]);
            } finally {
                delete numberProto.then;
            }

            assert.deepEqual(await all, [ 1, 2 ]);
            assert.deepEqual(await allSettled, [ { status: "fulfilled", value: 1 } ]);
            assert.equal(await race, 3);
            assert.equal(await any, 4);
            assert.equal(thenCalls, 0, "Expected the then function of the prototype not to be called");
        });

        it("reject with the error of an input that throws after an item that settles", async () => {
            function _createThrowingIterable(first: any) {
                let idx = 0;
                return createIterable<any>({
                    n: function () {
                        idx++;
                        if (idx === 1) {
                            this.v = first;
                            return false;
                        }

                        throw new Error("Simulated iteration error");
                    }
                });
            }

            let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
                all: createAllPromise,
                allSettled: createAllSettledPromise,
                race: createRacePromise,
                any: createAnyPromise
            };

            for (let name in helpers) {
                // A value, and an item that is rejected while it is read (its then property throws)
                let rejection = await _getRejection(helpers[name](_createThrowingIterable(1)), name);
                assert.equal(rejection && rejection.message, "Simulated iteration error", "Expected the error of the input for " + name);
                rejection = await _getRejection(helpers[name](_createThrowingIterable(_thenGetterThrows())), name);
                assert.equal(rejection && rejection.message, "Simulated iteration error", "Expected the error of the input after a rejected item for " + name);
            }
        });

        it("call the then of a native promise as it is read, as the native helpers do", async () => {
            let NativePromise: any = (getGlobal() as any)["Promise"];
            let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
                all: createAllPromise,
                allSettled: createAllSettledPromise,
                race: createRacePromise,
                any: createAnyPromise
            };

            for (let name in helpers) {
                let events: string[] = [];
                let count = 0;
                let input = createIterable<any>({
                    n: function () {
                        let idx = ++count;
                        events.push("next " + idx);
                        if (idx > 2) {
                            return true;
                        }

                        let nativePromise = NativePromise.resolve(idx);
                        let nativeThen = nativePromise.then;
                        nativePromise.then = function () {
                            events.push("then " + idx);
                            return nativeThen.apply(nativePromise, arguments);
                        };
                        this.v = nativePromise;
                        return false;
                    }
                });

                await helpers[name](input);
                assert.deepEqual(events, [ "next 1", "then 1", "next 2", "then 2", "next 3" ], "Expected each then function to be called as its promise is read for " + name);
            }
        });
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
