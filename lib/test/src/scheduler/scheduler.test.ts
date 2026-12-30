/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach, asString, dumpObj, getGlobal, getLength, isNode, isPromiseLike, isString, isWebWorker, objForEachKey, objHasOwn, scheduleTimeout, setBypassLazyCache } from "@nevware21/ts-utils";
import { PromiseExecutor } from "../../../src/interfaces/types";
import { IPromise } from "../../../src/interfaces/IPromise";
import { createNativePromise, createNativeRejectedPromise } from "../../../src/promise/nativePromise";
import { createAsyncPromise, createAsyncRejectedPromise, createAsyncResolvedPromise } from "../../../src/promise/asyncPromise";
import { createIdlePromise, createIdleRejectedPromise } from "../../../src/promise/idlePromise";
import { createSyncPromise, createSyncRejectedPromise } from "../../../src/promise/syncPromise";
import { PolyPromise } from "../../../src/polyfills/promise";
import { createResolvedPromise, setCreatePromiseImpl } from "../../../src/promise/promise";
import { setPromiseDebugState } from "../../../src/promise/debug";
import { createTaskScheduler } from "../../../src/scheduler/taskScheduler";
import { ITaskScheduler } from "../../../src/interfaces/ITaskScheduler";
import { doAwait, doAwaitResponse } from "../../../src/promise/await";
import sinon from "sinon";

function failOnCall(value: any) {
    console.error("Failed on being called " + dumpObj(value));
    assert.fail("Should not be executed - " + dumpObj(value));
}

let _unhandledEvents: any[] = [];
function _unhandledrejection(event: any) {
    let prefix = "";
    if (arguments.length > 1) {
        prefix = arguments[1].toString() + " :: ";
    }

    _unhandledEvents.push(prefix + dumpObj(event));
    // console.log("Unhandled Rejection received: " + prefix + dumpObj(event));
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
        _unhandledEvents.push({
            reason,
            promise
        });
        // console.log("Unhandled Node Rejection received: " + (promise.toString() + " :: ") + dumpObj(reason));
    }
}

interface TestDefinition {
    creator: <T>(executor: PromiseExecutor<T>) => IPromise<T>;
    rejected: <T>(reason: any) => IPromise<T>;
    checkState: boolean;
}

type TestImplementations = { [key: string]: TestDefinition };

let testImplementations: TestImplementations = {
    "system": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return new Promise<T>(executor);
        },
        rejected: Promise.reject.bind(Promise),
        checkState: false
    },
    "native": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createNativePromise<T>(executor);
        },
        rejected: createNativeRejectedPromise,
        checkState: true
    },
    "async": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createAsyncPromise<T>(executor, 1);
        },
        rejected: createAsyncRejectedPromise,
        checkState: true
    },
    "idle": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createIdlePromise<T>(executor, 1);
        },
        rejected: createIdleRejectedPromise,
        checkState: true
    },
    "sync": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return createSyncPromise<T>(executor);
        },
        rejected: createSyncRejectedPromise,
        checkState: true
    },
    "polyfill": {
        creator: <T>(executor: PromiseExecutor<T>) => {
            return new PolyPromise(executor);
        },
        rejected: PolyPromise.reject,
        checkState: true
    }
}

describe("Validate taskScheduler Usage tests", async () => {
    objForEachKey(testImplementations, (testKey, definition) => {
        describe(`Testing [${testKey}] promise implementation`, function () {
            if (testKey === "idle") {
                // Extend the default timeout for idle tests
                this.timeout(10000);
            }
    
            batchTests(testKey, definition);
        });
    });
});

describe("Validate taskScheduler timeouts", () => {
    let clock: sinon.SinonFakeTimers;

    beforeEach(() => {
        // Disable lazy caching, so the fake timers are used
        setBypassLazyCache(true);
        clock = sinon.useFakeTimers();
    });

    afterEach(() => {
        clock.restore();
        setBypassLazyCache(false);
    });

    it("starts the timer of a task with a timeout only while the result of the task hasn't settled", () => {
        let scheduler = createTaskScheduler(createSyncPromise, "settles-at-once");
        let countTimers = () => {
            clock.runMicrotasks();
            return clock.countTimers();
        };

        // The timers of the scheduler itself, after a task without a timeout
        let noTimeout = scheduler.queue(() => 1, "no timeout");
        let timers = countTimers();
        assert.equal(noTimeout.state, "resolved", "Expected the task to settle at once");

        let value = scheduler.queue(() => 42, "value", 10);
        assert.equal(value.state, "resolved", "Expected the task to settle at once");
        assert.equal(countTimers(), timers, "Expected no timer for a task that returns a value");

        let thenable = scheduler.queue(() => ({ then: (resolve: (value: number) => void) => resolve(53) }) as any, "thenable", 10);
        assert.equal(thenable.state, "resolved", "Expected the task to settle at once");
        assert.equal(countTimers(), timers, "Expected no timer for a task that returns a thenable that calls back synchronously");

        let resolveLater: any = null;
        let later = scheduler.queue(() => ({ then: (resolve: (value: number) => void) => {
            resolveLater = resolve;
        } }) as any, "later", 10);

        assert.equal(later.state, "pending", "Expected the task to be running");
        assert.equal(countTimers(), timers + 1, "Expected the timer of the task to be started");
        resolveLater(7);
        assert.equal(later.state, "resolved", "Expected the task to settle once its result does");
        assert.ok(countTimers() <= timers, "Expected the timer of the task to be stopped");
    });

    it("keeps the timeout of a task that was started before the promise creator threw", () => {
        let created: any = null;
        let resolveLater: any = null;
        let scheduler = createTaskScheduler((executor) => {
            created = createSyncPromise(executor);
            throw new Error("creator failed");
        }, "throws-with-timeout");

        let error: any = null;
        try {
            scheduler.queue(() => createSyncPromise<number>((resolve) => {
                resolveLater = resolve;
            }), "running", 10);
        } catch (e) {
            error = e;
        }

        let reason: any = null;
        created.catch((theReason: any) => {
            reason = theReason;
        });

        assert.equal(error && error.message, "creator failed", "Expected queue() to throw the error of the creator");
        assert.ok(!!resolveLater, "Expected the task to be started");
        assert.equal(created.state, "pending", "Expected the task to be running");

        clock.tick(10);
        assert.equal(created.state, "rejected", "Expected the task to time out");
        assert.equal(reason && reason.name, "Timeout", "Expected the timeout error");
        assert.equal(scheduler.idle, true, "Expected the scheduler to be idle after the timeout");
    });

    it("doesn't start the timer of a task with a timeout whose result settles at once, even for a moment", () => {
        let gbl: any = getGlobal();
        let fakeSetTimeout = gbl.setTimeout;
        let delays: number[] = [];

        // Records the delay of each timer that is started, so one that is stopped again at once is also seen
        gbl.setTimeout = function (this: any, ...args: any[]) {
            delays.push(args[1]);
            return fakeSetTimeout.apply(this, args);
        };

        try {
            let scheduler = createTaskScheduler(createSyncPromise, "no-timer");

            scheduler.queue(() => 42, "value", 10);
            scheduler.queue(() => ({ then: (resolve: (value: number) => void) => resolve(53) }) as any, "thenable", 10);
            assert.equal(delays.indexOf(10), -1, "Expected no timer for a task whose result settles at once");

            let resolveLater: any = null;
            scheduler.queue(() => ({ then: (resolve: (value: number) => void) => {
                resolveLater = resolve;
            } }) as any, "later", 10);

            assert.notEqual(delays.indexOf(10), -1, "Expected the timer of a task whose result hasn't settled");
            resolveLater(7);
        } finally {
            gbl.setTimeout = fakeSetTimeout;
        }
    });

    it("times out a task whose result is a thenable that resolves with a promise that doesn't settle in time", () => {
        let scheduler = createTaskScheduler(createSyncPromise, "follows");
        let neverSettles = createSyncPromise<number>(() => {});
        let outcome = "pending";

        // The thenable calls back at once, with a promise that doesn't settle, which the task waits for, as await does
        let task = scheduler.queue(() => ({ then: (resolve: (value: any) => void) => {
            resolve(neverSettles);
        } }) as any, "follows", 10);

        task.then(() => {
            outcome = "resolved";
        }, (reason: any) => {
            outcome = "rejected: " + reason.name;
        });

        clock.runMicrotasks();
        assert.equal(task.state, "pending", "Expected the task to wait for the promise that its result resolves with");
        assert.equal(outcome, "pending", "Expected the task not to settle before its timeout");

        clock.tick(10);
        clock.runMicrotasks();
        assert.equal(task.state, "rejected", "Expected the task to time out");
        assert.equal(outcome, "rejected: Timeout", "Expected the task to be rejected with the timeout error");
    });
});

describe("Validate taskScheduler with a promise creator that throws", () => {
    let failNext: boolean;

    beforeEach(() => {
        failNext = false;
    });

    function createOrThrow<T>(executor: PromiseExecutor<T>): IPromise<T> {
        if (failNext) {
            failNext = false;
            throw new Error("creator failed");
        }

        return createSyncPromise(executor);
    }

    // Throws after the executor has been called
    function createThenThrow<T>(executor: PromiseExecutor<T>): IPromise<T> {
        let thePromise = createSyncPromise(executor);
        if (failNext) {
            failNext = false;
            throw new Error("creator failed");
        }

        return thePromise;
    }

    function queueFails(scheduler: ITaskScheduler, startTask?: () => any, isStarted?: boolean) {
        let started = false;
        let error: any;

        failNext = true;
        try {
            scheduler.queue(() => {
                started = true;
                return startTask && startTask();
            });
        } catch (e) {
            error = e;
        }

        assert.equal(error && error.message, "creator failed", "Expected queue() to throw the error of the creator");
        assert.equal(started, !!isStarted, "Unexpected start of the task");
    }

    it("is idle again when the task would have been started at once", () => {
        let scheduler = createTaskScheduler(createOrThrow, "throws-at-once");

        queueFails(scheduler);
        assert.equal(scheduler.idle, true, "Expected the scheduler to be idle");

        let next = scheduler.queue(() => 42);
        assert.equal(next.state, "resolved", "Expected the next task to run");
        assert.equal(scheduler.idle, true, "Expected the scheduler to be idle after the next task");
    });

    it("is idle again when the task would have waited for a previous one", () => {
        let scheduler = createTaskScheduler(createOrThrow, "throws-waiting");
        let resolveFirst: any = null;
        let first = scheduler.queue(() => createSyncPromise<number>((resolve) => {
            resolveFirst = resolve;
        }));

        queueFails(scheduler);
        assert.equal(first.state, "pending", "Expected the first task to be still running");
        assert.equal(scheduler.idle, false, "Expected the scheduler not to be idle while the first task is running");

        // Waits for the first task, not for the one that failed
        let next = scheduler.queue(() => 42);
        assert.equal(next.state, "pending", "Expected the next task to wait for the first one");

        resolveFirst(1);
        assert.equal(first.state, "resolved", "Expected the first task to settle");
        assert.equal(next.state, "resolved", "Expected the next task to run after the first one");
        assert.equal(scheduler.idle, true, "Expected the scheduler to be idle after all of the tasks");
    });

    it("isn't idle while a task that was started before the creator threw is running", () => {
        let scheduler = createTaskScheduler(createThenThrow, "throws-running");
        let resolveTask: any = null;

        queueFails(scheduler, () => createSyncPromise<number>((resolve) => {
            resolveTask = resolve;
        }), true);
        assert.equal(scheduler.idle, false, "Expected the scheduler not to be idle while the task is running");

        resolveTask(1);
        assert.equal(scheduler.idle, true, "Expected the scheduler to be idle once the task has finished");
    });

    it("isn't idle while a task that waits for a previous one, which was set up before the creator threw, hasn't run", () => {
        let scheduler = createTaskScheduler(createThenThrow, "throws-set-up");
        let resolveFirst: any = null;
        let first = scheduler.queue(() => createSyncPromise<number>((resolve) => {
            resolveFirst = resolve;
        }));

        // Called before the task below is started, as it is added first
        let idleAfterFirst: boolean = null as any;
        first.then(() => {
            idleAfterFirst = scheduler.idle;
        });

        queueFails(scheduler);
        resolveFirst(1);
        assert.equal(idleAfterFirst, false, "Expected the scheduler not to be idle before the task has run");
        assert.equal(scheduler.idle, true, "Expected the scheduler to be idle after all of the tasks");
    });
});

function batchTests(testKey: string, definition: TestDefinition) {
    let createNewPromise = definition.creator;
    let createRejectedPromise = definition.rejected;
    let checkState = definition.checkState;

    beforeEach(() => {
        createNewPromise = definition.creator;
        createRejectedPromise = definition.rejected;
        checkState = definition.checkState;

        _unhandledEvents = [];
        function _debug(id: string, message: string) {
            // console && console.log && console.log("Debug[" + id + "]:" + message);
        }

        setCreatePromiseImpl(definition.creator);
        setPromiseDebugState(true, _debug);
        
        // Disable lazy caching
        setBypassLazyCache(true);

        if (!isNode()) {
            let gbl = getGlobal();
            if (gbl && (objHasOwn(gbl, "onunhandledrejection") || isWebWorker())) {
                gbl.addEventListener("unhandledrejection", _unhandledrejection);
            }
        } else {
            //EventEmitter.captureRejections = false;
            // console.log("Adding Node Rejection Listener");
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
            // console.log("Removing Node Rejection Listener");
            process.off("unhandledRejection", _unhandledNodeRejection);
        }
        
        // Re-Ensable lazy caching
        setBypassLazyCache(false);
    });

    it("With no promise create function or task", (done) => {
        let scheduler = createTaskScheduler(null as any);

        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise = scheduler.queue(null as any);
        assert.ok(isPromiseLike(waitPromise), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise.state, "rejected");
        }

        doAwait(waitPromise, failOnCall,
            (reason) => {
                assert.ok(reason.message.indexOf("is not a function") !== -1, dumpObj(reason));
                assert.equal(true, scheduler.idle, "The scheduler should be idle");
                done();
            });
    });

    it("With no promise create function and single resolved task", (done) => {
        let scheduler = createTaskScheduler(null as any);
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise = scheduler.queue(() => createResolvedPromise(42));
        assert.ok(isPromiseLike(waitPromise), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise.state, testKey === "sync" ? "resolved" : "pending");
        }

        doAwait(waitPromise, (result) => {
            assert.equal(result, 42);
            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            done();
        },
        failOnCall);
    });

    it("With a timeout and a task that returns a thenable, whose then property is read once", async () => {
        let scheduler = createTaskScheduler(createNewPromise);
        let reads = 0;
        let thenable = {
            get then(): any {
                reads++;
                return (resolve: (value: number) => void) => resolve(42);
            }
        };

        assert.equal(await scheduler.queue<number>(() => thenable as any, "thenable", 10), 42, "Expected the value of the thenable");
        assert.equal(reads, 1, "Expected the then property of the result of the task to be read once");

        // A thenable that never settles is still rejected once the timeout has passed
        let reason: any = null;
        try {
            await scheduler.queue<number>(() => ({ then: () => {} }) as any, "pending", 10);
            assert.fail("Expected the task to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason && reason.name, "Timeout", "Expected the task to be rejected by its timeout, not [" + dumpObj(reason) + "]");
        assert.equal(true, scheduler.idle, "The scheduler should be idle");
    });

    it("With a timeout and a task that returns a thenable whose then property throws, or a primitive value whose prototype has a then() function", async () => {
        let scheduler = createTaskScheduler(createNewPromise);
        let error = new Error("then getter");
        let reason: any = null;

        try {
            await scheduler.queue<number>(() => {
                return {
                    get then(): any {
                        throw error;
                    }
                } as any;
            }, "throws", 10);
            assert.fail("Expected the task to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the task to be rejected with the error, not [" + dumpObj(reason) + "]");
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        // The scheduler is idle, so the task is started at once and the prototype is restored before any other code can run
        let proto: any = Number.prototype;
        let thenCalls = 0;
        let result: IPromise<number>;

        proto.then = function (resolve: (value: any) => void) {
            thenCalls++;
            resolve(-1);
        };

        try {
            result = scheduler.queue<number>(() => 42, "primitive", 10);
        } finally {
            delete proto.then;
        }

        assert.equal(thenCalls, 0, "Expected the then() of the prototype not to be called");
        assert.equal(await result, 42, "Expected the value that the task returns");
        assert.equal(true, scheduler.idle, "The scheduler should be idle");
    });

    it("With no promise create function and single task that throws", (done) => {
        let scheduler = createTaskScheduler(null as any);
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise = scheduler.queue(() => {
            throw 42;
        } );
        assert.ok(isPromiseLike(waitPromise), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise.state, "rejected");
        }

        doAwaitResponse(waitPromise, (result) => {
            if (result.rejected) {
                assert.equal(result.reason, 42);
            } else {
                assert.fail("Should have been rejected");
            }

            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            done();
        });
    });

    it("With no promise create function and single delayed resolved task", (done) => {
        let scheduler = createTaskScheduler(null as any);
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 10);
            });
        });
        assert.ok(isPromiseLike(waitPromise), "We must have got a promise");
        assert.equal(false, scheduler.idle, "The scheduler should not be idle");
        if (checkState) {
            assert.equal(waitPromise.state, "pending");
        }

        doAwait(waitPromise, (result) => {
            assert.equal(result, 42);
            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            done();
        },
        failOnCall);
    });

    it("With no promise create function and single rejected task", (done) => {
        let scheduler = createTaskScheduler(null as any);
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise = scheduler.queue(() => createRejectedPromise(42));
        assert.ok(isPromiseLike(waitPromise), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise.state, testKey === "sync" ? "rejected" : "pending");
        }

        doAwait(waitPromise, failOnCall, (result) => {
            assert.equal(result, 42);
            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            done();
        });
    });

    it("With no promise create function and single delayed rejected task", (done) => {
        let scheduler = createTaskScheduler(null as any);
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise = scheduler.queue(() => {
            return createNewPromise((resolve, reject) => {
                scheduleTimeout(() => {
                    reject(42);
                }, 10);
            });
        });
        assert.ok(isPromiseLike(waitPromise), "We must have got a promise");
        assert.equal(false, scheduler.idle, "The scheduler should not be idle");

        if (checkState) {
            assert.equal(waitPromise.state, "pending");
        }

        doAwait(waitPromise, failOnCall, (result) => {
            assert.equal(result, 42);
            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            done();
        });
    });

    it("With no promise create function and multiple resolved task in reverse order", (done) => {
        let scheduler = createTaskScheduler(null as any);
        assert.equal(true, scheduler.idle, "The scheduler should be idle");

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 10);
            });
        });
        assert.ok(isPromiseLike(waitPromise1), "We must have got a promise");
        assert.equal(false, scheduler.idle, "The scheduler should not be idle");

        if (checkState) {
            assert.equal(waitPromise1.state, "pending");
        }

        let waitPromise2 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(21);
                }, 5);
            });
        });
        assert.ok(isPromiseLike(waitPromise2), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise2.state, "pending");
        }

        doAwait(waitPromise2, (result) => {
            if (checkState) {
                assert.equal(waitPromise1.state, "resolved");
                assert.equal(waitPromise2.state, "resolved");
            }
            assert.equal(result, 21);
            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            done();
        }, failOnCall);
    });
    
    it("With no promise create function and multiple resolved task in normal order", (done) => {
        let scheduler = createTaskScheduler(null as any);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 10);
            });
        });
        assert.ok(isPromiseLike(waitPromise1), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise1.state, "pending");
        }

        let waitPromise2 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(21);
                }, 5);
            });
        });
        assert.ok(isPromiseLike(waitPromise2), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise2.state, "pending");
        }

        doAwait(waitPromise1, (result) => {
            if (checkState) {
                assert.equal(waitPromise1.state, "resolved");
                assert.equal(waitPromise2.state, "pending");
            }
            assert.equal(result, 42);
            doAwait(waitPromise2, (result) => {
                if (checkState) {
                    assert.equal(waitPromise1.state, "resolved");
                    assert.equal(waitPromise2.state, "resolved");
                }
                assert.equal(result, 21);
                done();
            }, failOnCall);
        }, failOnCall);
    });

    it("Task which synchronously completes after an asynchronous one", (done) => {
        let scheduler = createTaskScheduler(null as any);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 10);
            });
        });
        assert.ok(isPromiseLike(waitPromise1), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise1.state, "pending");
        }

        let _task2Started = false;
        let waitPromise2 = scheduler.queue(() => {
            _task2Started = true;
            return 21;
        });
        assert.ok(isPromiseLike(waitPromise2), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise2.state, "pending");
        }

        assert.equal(_task2Started, false, "2nd task should not have executed yet");

        doAwait(waitPromise1, (result) => {
            // Because task 2 is a synchronous execution, it's completed as soon as task 1 resolves
            assert.equal(_task2Started, true, "2nd task should still not have been executed");
            if (checkState) {
                assert.equal(waitPromise1.state, "resolved", "Checking pending 1 state");
                assert.equal(waitPromise2.state, "resolved", "Checking pending 2 state");
            }

            assert.equal(result, 42);

            doAwait(waitPromise2, (result) => {
                if (checkState) {
                    assert.equal(waitPromise1.state, "resolved");
                    assert.equal(waitPromise2.state, "resolved");
                }
                
                assert.equal(_task2Started, true, "2nd task should have been executed and completed");
                assert.equal(result, 21);
                done();
            }, failOnCall);
        }, failOnCall);
    });


    it("Aborting Stale events", (done) => {
        let scheduler = createTaskScheduler(null as any);
        scheduler.setStaleTimeout(200);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 1000);
            });
        });

        assert.ok(isPromiseLike(waitPromise1), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise1.state, "pending");
        }

        doAwait(waitPromise1,
            failOnCall,
            (reason) => {
                if (checkState) {
                    assert.equal(waitPromise1.state, "rejected");
                }
                assert.equal(reason.name, "Aborted", dumpObj(reason));
                done();
            });
    });

    it("Check Abort Stale timer", (done) => {
        let scheduler = createTaskScheduler(createAsyncPromise);
        scheduler.setStaleTimeout(50);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 500);
            });
        });

        doAwait(waitPromise1,
            failOnCall,
            (reason) => {
                assert.equal(reason.name, "Aborted", dumpObj(reason));
                done();
            }
        );
    });

    it("Disable Abort Stale timer", (done) => {
        let scheduler = createTaskScheduler(createAsyncPromise);
        scheduler.setStaleTimeout(0);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 500);
            });
        });

        doAwait(waitPromise1,
            (value) => {
                assert.equal(value, 42, "Check the resolved value");
                done();
            },
            failOnCall
        );
    });

    it("Disable Abort Stale timer clears settled tasks", (done) => {
        let scheduler = createTaskScheduler(createAsyncPromise, "no-stale-" + testKey);
        scheduler.setStaleTimeout(0);

        for (let lp = 0; lp < 100; lp++) {
            scheduler.queue(() => lp);
        }

        let finalTask = scheduler.queue(() => 100);
        doAwait(finalTask, () => {
            let schedulerState: any = (scheduler as any)["[[SchedulerState]]"];
            assert.equal(true, scheduler.idle, "The scheduler should be idle");
            assert.equal(getLength(schedulerState.r), 0, "Running tasks should be empty");
            assert.equal(getLength(schedulerState.w), 0, "Waiting tasks should be empty");
            done();
        }, failOnCall);
    });

    it("Aborting Multiple Stale events", (done) => {
        let scheduler = createTaskScheduler(null as any, "AbortMultiple-" + testKey);
        scheduler.setStaleTimeout(100);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    //resolve(42);
                }, 3000);
            });
        }, "waitPromise1");
        assert.ok(isPromiseLike(waitPromise1), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise1.state, "pending");
        }

        let waitPromise2 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    //resolve(21);
                }, 3000);
            });
        }, "waitPromise2");
        assert.ok(isPromiseLike(waitPromise2), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise2.state, "pending");
        }

        doAwait(waitPromise1, failOnCall, (reason) => {
            if (checkState) {
                assert.equal(waitPromise1.state, "rejected");
            }

            assert.equal(reason.name, "Aborted", dumpObj(reason));
            doAwait(waitPromise2, failOnCall, (reason) => {
                if (checkState) {
                    assert.equal(waitPromise2.state, "rejected");
                }
                assert.equal(reason.name, "Aborted", dumpObj(reason));
                done();
            });
        });
    });

    it("Task timeout", (done) => {
        let scheduler = createTaskScheduler(null as any);

        let waitPromise1 = scheduler.queue(() => {
            return createNewPromise((resolve) => {
                scheduleTimeout(() => {
                    resolve(42);
                }, 1000);
            });
        }, "timeout event", 100);
        assert.ok(isPromiseLike(waitPromise1), "We must have got a promise");
        if (checkState) {
            assert.equal(waitPromise1.state, "pending");
        }

        doAwait(waitPromise1,
            failOnCall,
            (reason) => {
                if (checkState) {
                    assert.equal(waitPromise1.state, "rejected");
                }
                assert.equal(reason.name, "Timeout", dumpObj(reason));
                done();
            });
    });

    it("Validate tasks are executed based on when queued correctly", (done) => {
        let scheduler = createTaskScheduler(createAsyncPromise, "queue.test");

        let schedulerName: any = (scheduler as any)["[[SchedulerName]]"];
        let schedulerState: any = (scheduler as any)["[[SchedulerState]]"];

        assert.ok(schedulerName.startsWith("queue.test"), "Scheduled Name should start with 'queue.test' - " + schedulerName);
        assert.deepEqual(schedulerState.r, [], "Scheduler Status - " + JSON.stringify(schedulerState));
        assert.deepEqual(schedulerState.w, [], "Scheduler Status - " + JSON.stringify(schedulerState));

        let order: string[] = [];
        let expectedOrder: Array<string | RegExp> = [
            "queue1",
            "task1",                // Task 1 starts
            "task1.schTimeout",
            "queue2",
            "queue3",
            "queue4",
            "start.wait",
            "task1.resolve",
            "task1.resolved",
            "q1.resolved",
            "task2",                // Task 2 starts
            "task2.schTimeout",
            "queue2.1",
            "task2.resolved",
            "q2.resolved",
            "task3",                // Task 3 starts
            "queue3.1",
            "q3.resolved",
            "task4",                // Task 4 starts
            "queue4.1",
            /q4\.rejected-Timeout: Task \[queue\.test\.[^\-]*\-\(q4\)\] - Running: \d* ms/,

            "task2.1",              // Task 2.1 starts
            "queue2.2",
            /q2\.1\.rejected-Timeout: Task \[queue\.test\.[^\-]*-\(q2.1\)\] - Running: \d* ms/,

            "task3.1",              // Task 3.1 starts
            "q3.1.resolved",
            "task4.1",              // Task 4.1 starts
            "task4.1.schTimeout",
            "queue4.2",
            "task4.1.resolved",     // Task 4.1 completes
            "q4.1.resolved",
            "task2.2",              // Task 2.2 starts
            "task2.2.schTimeout",
            "task2.2.resolve",     // Task 2.2 completes
            "q2.2.resolved",
            "task4.2",              // Task 4.2 starts
            "q4.2.resolved"
        ];
        
        let testWait = createAsyncPromise<void>((onTestComplete) => {
            order.push("queue1");
            scheduler.queue(() => {
                order.push("task1");
                return createAsyncPromise<void>((task1Resolve) => {
                    order.push("task1.schTimeout");
                    scheduleTimeout(() => {
                        order.push("task1.resolve");
                        task1Resolve();
                    }, 20);
                }).then(() => order.push("task1.resolved"), (reason) => order.push("task1.rejected-" + reason));
            }, "q1").then(() => order.push("q1.resolved"));

            order.push("queue2");
            scheduler.queue(() => {
                order.push("task2");
                return createAsyncPromise<void>((task2Resolve) => {
                    order.push("task2.schTimeout");
                    scheduleTimeout(() => {
                        order.push("queue2.1");
                        scheduler.queue(() => {
                            order.push("task2.1");
                            order.push("queue2.2")

                            // Because this is returning the "queue" promise task2.1 will fail to complete within it's 10ms
                            return scheduler.queue<void>(() => {
                                // But task2.2 will still get queued
                                order.push("task2.2");
                                return createAsyncPromise((task22Resolve) => {
                                    order.push("task2.2.schTimeout");
                                    scheduleTimeout(() => {
                                        order.push("task2.2.resolve");
                                        task22Resolve();
                                    }, 1)
                                });
                            }, "q2.2").then(() => order.push("q2.2.resolved"), (reason) => order.push("q2.2.rejected-" + reason));
                        }, "q2.1", 10).then(() => order.push("q2.1.resolved"), (reason) => order.push("q2.1.rejected-" + reason));
                        task2Resolve();
                    }, 1);
                }).then(() => order.push("task2.resolved"), (reason) => order.push("task2.rejected-" + reason));
            }, "q2").then(() => order.push("q2.resolved"), (reason) => order.push("q2.rejected-" + reason));

            order.push("queue3");
            scheduler.queue(() => {
                order.push("task3");
                order.push("queue3.1");
                scheduler.queue(() => {
                    order.push("task3.1");
                    return createAsyncResolvedPromise("task3.1.resolved");
                }, "q3.1").then(() => order.push("q3.1.resolved"), (reason) => order.push("q3.1.rejected-" + reason));
                return createAsyncResolvedPromise("task3.resolved");
            }, "q3", 10).then(() => order.push("q3.resolved"), (reason) => order.push("q3.rejected-" + reason));

            order.push("queue4");
            scheduler.queue(() => {
                order.push("task4");
                order.push("queue4.1");

                // Because this is returning the "queue" promise for 4.1 task4 will fail to complete within its 10ms
                return scheduler.queue(() => {
                    // But Task 4.1 was still "queued"
                    order.push("task4.1");
                    return createAsyncPromise<void>((task41Resolve) => {
                        order.push("task4.1.schTimeout");
                        scheduleTimeout(() => {
                            order.push("queue4.2");

                            // Not returning the promise, so just queue the task
                            scheduler.queue(() => {
                                order.push("task4.2");
                                return createAsyncResolvedPromise("task4.2.resolved");
                            }, "q4.2").then(() => {
                                order.push("q4.2.resolved");
                                onTestComplete();
                            }, (reason) => {
                                order.push("q4.2.rejected-" + reason)
                                onTestComplete();
                            });
                            task41Resolve();
                        }, 1)
                    }).then(() => order.push("task4.1.resolved"), (reason) => order.push("task4.1.rejected-" + reason));
                }, "q4.1").then(() => order.push("q4.1.resolved"), (reason) => order.push("q4.1.rejected-" + reason));
            }, "q4", 10).then(() => order.push("q4.resolved"), (reason) => order.push("q4.rejected-" + reason));
        });

        order.push("start.wait");

        testWait.then(() => {
            assert.equal(order.length, expectedOrder.length, "Check that all of the expected events where scheduled\n" + JSON.stringify(order));
            arrForEach(expectedOrder, (expected, idx) => {
                if (getLength(order) > idx) {
                    if (isString(expected)) {
                        assert.equal(order[idx], expected, expected);
                    } else {
                        assert.ok(expected.test(order[idx]), asString(expected));
                    }
                } else {
                    assert.ok(false, "Missing - " + asString(expected));
                }
            });

            done();
        });
    });
}
