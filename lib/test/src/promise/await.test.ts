/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert, expect } from "@nevware21/tripwire";
import { doAwait, doAwaitResponse, doFinally } from "../../../src/promise/await";
import { arrForEach, isFunction } from "@nevware21/ts-utils";
import { isPromiseLike } from "@nevware21/ts-utils";
import sinon from "sinon";
import { createPromise, createRejectedPromise, createResolvedPromise } from "../../../src/promise/promise";
import { createTimeoutPromise } from "../../../src/promise/timeoutPromise";
import { createSyncRejectedPromise, createSyncResolvedPromise } from "../../../src/promise/syncPromise";
import { setPromiseDebugState } from "../../../src/promise/debug";

describe("Validate doAwait", () => {
    it("Invalid/missing callbacks", () => {
        let value = doAwait<number>(1, null);
        assert.equal(value, 1);

        value = doAwait(42, undefined);
        assert.equal(value, 42);

        value = doAwait<number>(1, null, null);
        assert.equal(value, 1);

        value = doAwait(42, undefined, undefined);
        assert.equal(value, 42);

        value = doAwait(53, undefined, null);
        assert.equal(value, 53);

        value = doAwait<number>(1, null, null, null);
        assert.equal(value, 1);

        value = doAwait(42, undefined, undefined, undefined);
        assert.equal(value, 42);

        value = doAwait(53, undefined, null, null);
        assert.equal(value, 53);
    });

    it("null/undefined value", () => {
        doAwait(null, (value) => {
            assert.equal(value, null, "THe passed value is returned");
        }, (reason) => {
            assert.fail("Should not be called");
        });

        doAwait(undefined, (value) => {
            assert.equal(value, undefined, "THe passed value is returned");
        }, (reason) => {
            assert.fail("Should not be called");
        });
    });

    it("with no callback functions", () => {
        doAwait(42, null, null);
        assert.ok(true, "Should not throw an exception");
    });

    it("with no resolve or reject callback functions", async () => {
        await doAwait(createTimeoutPromise(1, true, 42), null);
        assert.ok(true, "Should not throw an exception");
    });

    it("with values", () => {

        let values: any[] = [
            0, 1, 42, -1,
            "", "Hello", "Darkness",
            new Date(),
            new Error("Failed")
        ];

        arrForEach(values, (theValue) => {
            let finallyCalled = false;

            doAwait(theValue, (value) => {
                assert.equal(value, theValue, "THe passed value is returned");
            }, (reason) => {
                assert.fail("Should not be called");
            }, () => {
                finallyCalled = true;
            });
            assert.equal(finallyCalled, true, "Finally should have been called");
        });
    });

    it("with synchronous resolved PromiseLike value but not Promise", () => {
        let testPromiseLike: PromiseLike<number> = new TestPromiseLike<number>((resolve) => {
            resolve(42);
        });

        let finallyCalled = false;
        let resolveCalled = false;
        doAwait(testPromiseLike, (value) => {
            resolveCalled = true;
            assert.equal(value, 42, "resolve should receive the resolved value");
        }, (reason) => {
            assert.fail("Should not be called");
        }, () => {
            finallyCalled = true;
        });
        assert.equal(resolveCalled, true, "resolve should have been called");
        assert.equal(finallyCalled, true, "Finally should have been called");
    });

    it("with synchronous rejected PromiseLike value but not Promise", async () => {
        let testPromiseLike: PromiseLike<number> = new TestRejectedPromiseLike<number>((reject) => {
            reject(42);
        });

        let rejectReason: any = null;

        // The rejection is passed to the rejectFn, and as its then() calls a callback before it returns (and what it returns
        // is always rejected, without a catch() function), the result is a new promise of the result of the rejectFn
        let result = doAwait(testPromiseLike, (value) => {
            return "resolved: " + value;
        }, (reason) => {
            rejectReason = reason;
            return "rejected: " + reason;
        });

        assert.equal(rejectReason, 42, "reject should have been called with the rejected value");
        assert.ok(!(result instanceof TestRejectedPromiseLike), "Expected a new promise, not the value that its then() returns");
        assert.equal(await result, "rejected: 42", "Expected the result of the rejectFn");

        // doFinally calls the finallyFn and passes the rejection on, as finally() does
        let finallyCalled = false;
        let reason: any = null;
        try {
            await doFinally(testPromiseLike, () => {
                finallyCalled = true;
            });
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(finallyCalled, true, "Finally should have been called");
        assert.equal(reason, 42, "Expected the promise to be rejected with the rejected value");

        let awaitReason: any = null;
        try {
            await testPromiseLike;
            assert.fail("Expected await to throw");
        } catch (e) {
            awaitReason = e;
        }

        assert.equal(awaitReason, 42, "Expected await to throw the rejected value");
    });

    it("Handle exception during resolve", (done) => {
        let testPromiseLike = createPromise((resolve) => {
            resolve(42);
        });

        let finallyCalled = false;
        let resolveCalled = false;
        doAwait(doAwait(testPromiseLike, (value) => {
            resolveCalled = true;
            assert.equal(value, 42, "resolve should receive the resolved value");
            throw 53;
        }, (reason) => {
            assert.fail("Should not be called");
        }, () => {
            finallyCalled = true;
        }), (value) => {
            assert.fail("Outer resolve should not be called");
        }, (reason) => {
            assert.equal(reason, 53, "Should be called");
        }, () => {
            assert.equal(resolveCalled, true, "resolve should have been called");
            assert.equal(finallyCalled, true, "Finally should have been called");
            done();
        });
    });

    it ("Handle exception during synchronous resolve", () => {
        let finallyCalled = false;
        let resolveCalled = false;
        let rejectCalled = false;
        doAwait(42, (value) => {
            resolveCalled = true;
            assert.equal(value, 42, "resolve should receive the resolved value");
            throw 53;
        }, (reason) => {
            rejectCalled = true;
        }, () => {
            finallyCalled = true;
        });

        assert.equal(resolveCalled, true, "resolve should have been called");
        assert.equal(rejectCalled, true, "reject should not have been called");
        assert.equal(finallyCalled, true, "Finally should have been called");
    });

    it ("Handle exception during synchronous resolve with no reject function", () => {
        let finallyCalled = false;
        let resolveCalled = false;

        try {
            doAwait(42, (value) => {
                resolveCalled = true;
                assert.equal(value, 42, "resolve should receive the resolved value");
                throw 53;
            }, null, () => {
                finallyCalled = true;
            });
            assert.fail("Expected an exception to have been thrown")
        } catch (e) {
            assert.ok(true, "Expected an exception");
        }

        assert.equal(resolveCalled, true, "resolve should have been called");
        assert.equal(finallyCalled, true, "Finally should have been called");
    });

    it("reads the then property of a thenable once, as await does", async () => {
        let reads = 0;
        let thenable = {
            get then() {
                reads++;
                return (resolve: (value: number) => void) => resolve(42);
            }
        };

        let result = doAwait(thenable as PromiseLike<number>, (value) => value + 1);
        assert.equal(reads, 1, "Expected doAwait to read the then property once");
        assert.equal(await result, 43, "Expected the result of the resolve function");

        reads = 0;
        assert.equal(await thenable, 42, "Expected await to resolve with the value of the thenable");
        assert.equal(reads, 1, "Expected await to read the then property once");
    });

    it("returns a promise of the result of the callbacks for a thenable whose then() doesn't return one", async () => {
        let resolved = {
            then: (resolve: (value: number) => void) => {
                resolve(1);
            }
        };
        let rejected = {
            then: (_resolve: (value: number) => void, reject: (reason: any) => void) => {
                reject(new Error("rejected"));
            }
        };

        let result = doAwait(resolved as PromiseLike<number>, (value) => value + 1);
        assert.ok(isPromiseLike(result), "Expected a promise of the result of the resolve function");
        assert.equal(await result, 2, "Expected the result of the resolve function, as await gives it");

        let handled = doAwait(rejected as PromiseLike<number>, null, (reason) => "handled: " + reason.message);
        assert.ok(isPromiseLike(handled), "Expected a promise of the result of the reject function");
        assert.equal(await handled, "handled: rejected", "Expected the result of the reject function");
    });

    it("uses a primitive value whose prototype has a then() function as it is, as await does", () => {
        let proto: any = String.prototype;
        let resolveCalled = false;

        proto.then = function (resolve: (value: any) => void) {
            resolve("the value of then()");
        };

        try {
            let result = doAwait("value", (value) => {
                resolveCalled = true;
                return value + "!";
            });

            assert.equal(resolveCalled, true, "Expected the resolve function to be called synchronously");
            assert.equal(result, "value!", "Expected the result of the resolve function for the value");
        } finally {
            delete proto.then;
        }
    });

    it("rejects as await does when reading the then property throws", async () => {
        let error = new Error("then getter");
        let thenable = {
            get then(): any {
                throw error;
            }
        };

        let result = doAwait(thenable as PromiseLike<number>, () => "resolved", (reason) => reason);
        assert.ok(isPromiseLike(result), "Expected a promise, as the value may be a thenable");
        assert.equal(await result, error, "Expected the reject function to be called with the error");

        let reason: any = null;
        try {
            await doAwait(thenable as PromiseLike<number>, () => "resolved");
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the promise to be rejected with the error without a reject function");

        reason = null;
        try {
            await thenable;
            assert.fail("Expected await to throw");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected await to throw the error");
    });

    it("passes an error that the then() of a thenable throws to the reject function, and uses only the first call of its callbacks, as await does", async () => {
        let error = new Error("then");
        let throwing = {
            then: () => {
                throw error;
            }
        };
        let callsTwice = {
            then: (resolve: (value: number) => void, reject: (reason: any) => void) => {
                resolve(1);
                resolve(2);
                reject(new Error("rejected"));
            }
        };

        let result = doAwait(throwing as PromiseLike<number>, () => "resolved", (reason) => reason);
        assert.ok(isPromiseLike(result), "Expected a promise of the result of the reject function");
        assert.equal(await result, error, "Expected the reject function to be called with the error");

        let calls: any[] = [];
        let first = doAwait(callsTwice as PromiseLike<number>, (value) => {
            calls.push(value);
            return value;
        }, (reason) => {
            calls.push(reason);
        });

        assert.equal(await first, 1, "Expected the value of the first call");
        assert.deepEqual(calls, [ 1 ], "Expected only the first call of the callbacks to be used");
        assert.equal(await (callsTwice as PromiseLike<number>), 1, "Expected await to use the value of the first call");
    });

    it("ignores an error that the then() of a thenable throws after calling one of its callbacks, as await does", async () => {
        let throwsAfterResolve = {
            then: (resolve: (value: number) => void) => {
                resolve(1);
                throw new Error("ignored");
            }
        };
        let throwsAfterReject = {
            then: (resolve: (value: number) => void, reject: (reason: any) => void) => {
                reject("rejected");
                throw new Error("ignored");
            }
        };

        let calls: any[] = [];
        let resolved = doAwait(throwsAfterResolve as PromiseLike<number>, (value) => {
            calls.push(value);
            return value + 1;
        }, (reason) => {
            calls.push(reason);
            return -1;
        });

        assert.equal(await resolved, 2, "Expected the result of the resolve function");
        assert.deepEqual(calls, [ 1 ], "Expected only the resolve function to be called");
        assert.equal(await (throwsAfterResolve as PromiseLike<number>), 1, "Expected await to ignore the error");

        let rejected = doAwait(throwsAfterReject as PromiseLike<number>, () => "resolved", (reason) => reason);
        assert.equal(await rejected, "rejected", "Expected the reject function to be called with the reason, not the error");

        let awaitReason: any;
        try {
            await (throwsAfterReject as PromiseLike<number>);
            assert.fail("Expected await to reject");
        } catch (e) {
            awaitReason = e;
        }

        assert.equal(awaitReason, "rejected", "Expected await to reject with the reason, not the error");
    });

    it("passes a falsy value that the then() of a thenable throws to the reject function, as await does", async () => {
        let values: any[] = [ undefined, null, 0, "", false ];
        for (let lp = 0; lp < values.length; lp++) {
            let value = values[lp];
            let throwing = {
                then: () => {
                    throw value;
                }
            };

            let result = await doAwait(throwing as PromiseLike<number>, () => [ "resolved" ], (reason) => [ "rejected", reason ]);
            assert.deepEqual(result, [ "rejected", value ], "Expected the reject function to be called with " + String(value));

            let awaitResult: any[] = [ "resolved" ];
            try {
                await (throwing as PromiseLike<number>);
            } catch (e) {
                awaitResult = [ "rejected", e ];
            }

            assert.deepEqual(awaitResult, [ "rejected", value ], "Expected await to reject with " + String(value));
        }
    });

    it("returns the promise that the then() of a PromiseLike with only a then() function returns, without creating a new promise", async () => {
        let reads = 0;
        let thenResult: any = null;
        let promiseLike = {
            get then() {
                reads++;
                return (onFulfilled?: any, onRejected?: any) => {
                    thenResult = Promise.resolve(1).then(onFulfilled, onRejected);
                    return thenResult;
                };
            }
        };

        let result = doAwait(promiseLike as PromiseLike<number>, (value) => value + 1);
        assert.equal(reads, 1, "Expected doAwait to read the then property once");
        assert.ok(result === thenResult, "Expected the promise that its then() returns");
        assert.equal(await result, 2, "Expected the result of the resolve function");

        // An error from the resolve function rejects the promise that its then() returns
        let error = new Error("resolveFn");
        let failed = doAwait(promiseLike as PromiseLike<number>, () => {
            throw error;
        });

        assert.ok(failed === thenResult, "Expected the promise that its then() returns");
        let reason: any = null;
        try {
            await failed;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the error of the resolve function");

        let rejecting = {
            then: (onFulfilled?: any, onRejected?: any) => Promise.reject(new Error("rejected")).then(onFulfilled, onRejected)
        };

        let handled: any = doAwait(rejecting as PromiseLike<number>, null, (reason) => "handled: " + reason.message);
        assert.ok(handled instanceof Promise, "Expected the promise that its then() returns");
        assert.equal(await handled, "handled: rejected", "Expected the result of the reject function");
    });

    it("creates no promise when the then() of a thenable returns a promise without calling a callback first, and doesn't read the then or catch property of a native promise", async () => {
        // The id of a new promise, so the ids of two show how many promises were created in between (only while the
        // debug state is enabled)
        let newPromiseId = () => {
            let match = /IPromise\[(\d+)/.exec(String(createSyncResolvedPromise(0)));
            return match ? +match[1] : NaN;
        };

        let reads: string[] = [];
        let returnsNative = {
            then: (onFulfilled?: any, onRejected?: any) => {
                let thePromise = Promise.resolve(1).then(onFulfilled, onRejected);
                arrForEach([ "then", "catch" ], (name) => {
                    let fn = (thePromise as any)[name];
                    Object.defineProperty(thePromise, name, {
                        configurable: true,
                        get: () => {
                            reads.push(name);
                            return fn;
                        }
                    });
                });

                return thePromise;
            }
        };

        // A promise of another library, which has then() and catch() functions
        let returnsPromiseLike = {
            then: (onFulfilled?: any, onRejected?: any) => {
                let inner = Promise.resolve(2).then(onFulfilled, onRejected);
                return {
                    then: (resolve?: any, reject?: any) => inner.then(resolve, reject),
                    catch: (reject?: any) => inner.catch(reject)
                };
            }
        };

        let returnsNothing = {
            then: (resolve: (value: number) => void) => {
                resolve(3);
            }
        };

        setPromiseDebugState(true);
        try {
            let firstId = newPromiseId();
            let nativeResult = doAwait(returnsNative as PromiseLike<number>, (value) => value + 1);
            assert.equal(newPromiseId() - firstId - 1, 0, "Expected no promise to be created when its then() returns a native promise");
            assert.deepEqual(reads, [], "Expected the then and catch properties of the native promise not to be read");

            firstId = newPromiseId();
            let promiseLikeResult = doAwait(returnsPromiseLike as PromiseLike<number>, (value) => value + 1);
            assert.equal(newPromiseId() - firstId - 1, 0, "Expected no promise to be created when its then() returns a promise of another library");

            // Shows that a promise that is created is counted
            firstId = newPromiseId();
            let nothingResult = doAwait(returnsNothing as PromiseLike<number>, (value) => value + 1);
            assert.ok(newPromiseId() - firstId - 1 > 0, "Expected a new promise when its then() returns undefined");

            assert.equal(await nativeResult, 2, "Expected the result of the resolve function for the native promise");
            assert.equal(await promiseLikeResult, 3, "Expected the result of the resolve function for the promise of another library");
            assert.equal(await nothingResult, 4, "Expected the result of the resolve function for the new promise");
        } finally {
            setPromiseDebugState(false);
        }
    });

    it("creates a new promise when the then() of a PromiseLike with only a then() function calls a callback before it returns, or doesn't return a promise, as await does", async () => {
        // A promise like value of another type, whose then() calls the callbacks synchronously
        let testResult: any = doAwait(new TestPromiseLike<number>((resolve) => resolve(1)), (value) => value + 1);
        assert.ok(isPromiseLike(testResult) && !(testResult instanceof TestPromiseLike), "Expected a new promise, not the value that its then() returns");
        assert.equal(await testResult, 2, "Expected the result of the resolve function");

        // Its then() calls a callback and then returns a native promise, which isn't used
        let thenResult: any = null;
        let callsThenReturns = {
            then: (resolve: (value: number) => void) => {
                resolve(1);
                thenResult = Promise.resolve(0);
                return thenResult;
            }
        };

        let callsResult: any = doAwait(callsThenReturns as PromiseLike<number>, (value) => value + 1);
        assert.ok(isPromiseLike(callsResult) && callsResult !== thenResult, "Expected a new promise, not the promise that its then() returns");
        assert.equal(await callsResult, 2, "Expected the result of the resolve function for the value of the first call");

        // Its then() returns itself, so the result of the resolve function is not lost
        let fluent = {
            then(resolve: (value: number) => void) {
                setTimeout(() => resolve(1), 1);
                return this;
            }
        };

        let fluentResult: any = doAwait(fluent as PromiseLike<number>, (value) => value * 2);
        assert.ok(isPromiseLike(fluentResult) && fluentResult !== fluent, "Expected a new promise, not the thenable");
        assert.equal(await fluentResult, 2, "Expected the result of the resolve function");
        assert.equal(await (async () => (await (fluent as PromiseLike<number>)) * 2)(), 2, "Expected the same result with await");

        // A promise that it resolves with is waited for, as await does
        let values: any[] = [];
        let nested = {
            then(resolve: (value: any) => void) {
                resolve(Promise.resolve(42));
            }
        };

        assert.equal(await doAwait(nested as PromiseLike<number>, (value) => {
            values.push(value);
            return value;
        }), 42, "Expected the value of the promise that it resolves with");
        assert.deepEqual(values, [ 42 ], "Expected the resolve function to be called with the value of that promise");
        assert.equal(await (nested as PromiseLike<number>), 42, "Expected the same value with await");
    });

    it("rejects with an error of a callback for a thenable whose then() returns a thenable without catch(), such as a jQuery Deferred before 3.0, without throwing it to the thenable", async () => {
        let getReason = async (value: any) => {
            try {
                await value;
            } catch (e) {
                return e;
            }

            assert.fail("Expected the promise to be rejected");
        };

        // An error of the resolve function rejects the result, it isn't thrown to the caller of resolve()
        let error = new Error("resolveFn");
        let deferred = createOldDeferred();
        let result = doAwait(deferred.promise as PromiseLike<number>, () => {
            throw error;
        });

        assert.ok(isPromiseLike(result) && isFunction((result as any).catch), "Expected a new promise, not the thenable that its then() returns");
        deferred.resolve(1);
        assert.equal(await getReason(result), error, "Expected the error of the resolve function");

        // A rejection without a reject function rejects the result, it isn't thrown to the caller of reject()
        let reason = new Error("rejected");
        let rejected = createOldDeferred();
        let rejectedResult = doAwait(rejected.promise as PromiseLike<number>, () => "resolved");
        rejected.reject(reason);
        assert.equal(await getReason(rejectedResult), reason, "Expected the reason of the thenable");

        // doFinally passes the rejection on, after calling finallyFn
        let finallyCalled = false;
        let finallyDeferred = createOldDeferred();
        let finallyResult = doFinally(finallyDeferred.promise as PromiseLike<number>, () => {
            finallyCalled = true;
        });

        finallyDeferred.reject(reason);
        assert.equal(await getReason(finallyResult), reason, "Expected the reason of the thenable");
        assert.equal(finallyCalled, true, "Expected finallyFn to be called");
    });

    it("uses only the first call of the callbacks of a thenable when a resolve function calls the other callback, as await does", async () => {
        // Its then() doesn't return a promise, so the result is a new promise
        let saved: any = null;
        let calls: string[] = [];
        let thenable = {
            then: (onFulfilled: any, onRejected: any) => {
                saved = { onFulfilled, onRejected };
            }
        };

        let result = doAwait(thenable as PromiseLike<number>, (value) => {
            calls.push("resolveFn: " + value);
            saved.onRejected(new Error("rejected"));
            saved.onFulfilled(2);
            return "resolved";
        }, () => {
            calls.push("rejectFn");
            return "rejected";
        });

        saved.onFulfilled(1);
        assert.equal(await result, "resolved", "Expected the result of the resolve function");
        assert.deepEqual(calls, [ "resolveFn: 1" ], "Expected only the first call to be used");

        // Its then() returns a promise, which the callbacks return the result of the functions to
        let ownCalls: string[] = [];
        let resolveThen: any = null;
        let thenResult: any = null;
        let promiseLike = {
            then: (onFulfilled: any, onRejected: any) => {
                saved = { onFulfilled, onRejected };
                thenResult = new Promise((resolve) => {
                    resolveThen = resolve;
                });

                return thenResult;
            }
        };

        let ownResult = doAwait(promiseLike as PromiseLike<number>, (value) => {
            ownCalls.push("resolveFn: " + value);
            ownCalls.push("onRejected returned: " + saved.onRejected(new Error("rejected")));
            return "resolved";
        }, () => {
            ownCalls.push("rejectFn");
            return "rejected";
        });

        assert.ok(ownResult === thenResult, "Expected the promise that its then() returns");
        let value = saved.onFulfilled(1);
        assert.equal(value, "resolved", "Expected the callback to return the result of the resolve function");
        assert.equal(saved.onRejected(new Error("later")), undefined, "Expected a later call to be ignored");
        resolveThen(value);
        assert.equal(await ownResult, "resolved", "Expected the result of the resolve function");
        assert.deepEqual(ownCalls, [ "resolveFn: 1", "onRejected returned: undefined" ], "Expected only the first call to be used");
    });

    it("passes the value or the reason on when the then() of a thenable returns a promise and there is no resolve or reject function for it, as the then() of a promise does", async () => {
        let error = new Error("rejected");
        let fulfilled = {
            then: (onFulfilled: any, onRejected: any) => Promise.resolve(5).then(onFulfilled, onRejected)
        };
        let rejected = {
            then: (onFulfilled: any, onRejected: any) => Promise.reject(error).then(onFulfilled, onRejected)
        };

        // Without a resolve function the value is passed on
        let rejectCalls = 0;
        let value = await doAwait(fulfilled as PromiseLike<number>, null as any, () => {
            rejectCalls++;
            return 0;
        });

        assert.equal(value, 5, "Expected the value of the thenable");
        assert.equal(rejectCalls, 0, "Expected the reject function not to be called");

        // Without a reject function the reason is passed on
        let resolveCalls = 0;
        let reason: any = null;
        try {
            await doAwait(rejected as PromiseLike<number>, (value) => {
                resolveCalls++;
                return value;
            });
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the promise to be rejected with the reason of the thenable");
        assert.equal(resolveCalls, 0, "Expected the resolve function not to be called");
    });

    it("creates a new promise when the then() of a thenable calls a callback while the properties of the value that it returns are read", async () => {
        let events: string[] = [];
        let returned: any = null;
        let thenable = {
            then: (onFulfilled: any, onRejected: any) => {
                // Not a native promise, so its then and catch properties are read to check whether it is a promise
                returned = {
                    then: () => {},
                    get catch() {
                        onRejected(new Error("rejected"));
                        return () => {};
                    }
                };

                return returned;
            }
        };

        let result = doAwait(thenable as PromiseLike<number>, () => {
            events.push("resolveFn");
        }, (reason) => {
            events.push("rejectFn: " + reason.message);
            return "handled";
        });

        assert.ok(isPromiseLike(result) && result !== returned, "Expected a new promise, as a callback was called");
        assert.equal(await result, "handled", "Expected the result of the reject function");
        assert.deepEqual(events, [ "rejectFn: rejected" ], "Expected only the reject function to be called");
    });

    it("creates a new promise when reading the then or catch property of the value that the then() of a thenable returns throws, as await ignores that value", async () => {
        let error = new Error("getter");
        let throwingThen: any = {};
        Object.defineProperty(throwingThen, "then", {
            get: () => {
                throw error;
            }
        });

        let throwingCatch: any = {
            then: () => {}
        };
        Object.defineProperty(throwingCatch, "catch", {
            get: () => {
                throw error;
            }
        });

        let returnedValues = [ throwingThen, throwingCatch ];
        for (let lp = 0; lp < returnedValues.length; lp++) {
            let returned = returnedValues[lp];
            let thenable = {
                then: (resolve: (value: number) => void) => {
                    setTimeout(() => resolve(42), 1);
                    return returned;
                }
            };

            let result: any = doAwait(thenable as PromiseLike<number>, (value) => value + 1, (reason) => reason);
            assert.ok(isPromiseLike(result) && result !== returned, "Expected a new promise, not the value that its then() returns (" + lp + ")");
            assert.equal(await result, 43, "Expected the result of the resolve function for the value of the thenable (" + lp + ")");
            assert.equal(await (thenable as PromiseLike<number>), 42, "Expected await to ignore the value that its then() returns (" + lp + ")");
        }
    });

    it("calls the resolve and reject functions without a this value, as the then() of a native promise does", async () => {
        let thisValues: any[] = [];
        let resolveFn = function (this: any, value: any) {
            thisValues.push(this);
            return value;
        };
        let rejectFn = function (this: any, reason: any) {
            thisValues.push(this);
            return reason;
        };

        // A thenable whose then() doesn't return a promise, and one whose then() returns a native promise
        await doAwait({ then: (resolve: any) => resolve(1) } as PromiseLike<number>, resolveFn, rejectFn);
        await doAwait({ then: (...args: any[]) => args[1](2) } as PromiseLike<number>, resolveFn, rejectFn);
        await doAwait({ then: (onFulfilled: any, onRejected: any) => Promise.resolve(3).then(onFulfilled, onRejected) } as PromiseLike<number>, resolveFn, rejectFn);
        await doAwait({ then: (onFulfilled: any, onRejected: any) => Promise.reject(4).then(onFulfilled, onRejected) } as PromiseLike<number>, resolveFn, rejectFn);

        assert.equal(thisValues.length, 4, "Expected each function to be called");
        arrForEach(thisValues, (thisValue, idx) => {
            assert.equal(thisValue, undefined, "Expected no this value for call " + idx);
        });
    });

    it("doesn't read the then property of the value without a resolve or reject function, as only doFinally reads it for the finallyFn", async () => {
        let reads = 0;
        let finallyCalled = false;
        let thenable = {
            get then() {
                reads++;
                return (resolve: (value: number) => void) => {
                    setTimeout(() => resolve(42), 1);
                };
            }
        };

        let result = doAwait(thenable as PromiseLike<number>, null, null, () => {
            finallyCalled = true;
        });

        assert.equal(reads, 1, "Expected the then property to be read once, by doFinally");
        assert.equal(finallyCalled, false, "Expected finallyFn not to be called before the thenable has resolved");
        assert.equal(await result, 42, "Expected the promise of doFinally, with the value of the thenable");
        assert.equal(finallyCalled, true, "Expected finallyFn to be called");
        assert.equal(reads, 1, "Expected the then property not to be read again");
    });

    it("returns a promise that settles once the finallyFn has finished, including a promise that it returns, as finally() does", async () => {
        let error = new Error("rejected");
        let syncThenable = { then: (resolve: (value: number) => void) => resolve(1) } as PromiseLike<number>;
        let calls: any[] = [];
        let finallyFn = () => {
            calls.push("finally start");
            return createTimeoutPromise(5, true).then(() => {
                calls.push("finally end");
            });
        };
        let getResult = async (value: any, resolveFn: (value: any) => any, rejectFn?: (reason: any) => any) => {
            calls = [];
            try {
                calls.push(await doAwait(value, resolveFn, rejectFn, finallyFn));
            } catch (e) {
                calls.push(e);
            }

            return calls;
        };
        let addOne = (value: number) => value + 1;

        assert.deepEqual(await getResult(createResolvedPromise(1), addOne), [ "finally start", "finally end", 2 ], "Expected the result of the resolve function last");
        assert.deepEqual(await getResult(syncThenable, addOne), [ "finally start", "finally end", 2 ], "Expected the same for a thenable");
        assert.deepEqual(await getResult(1, (value) => createResolvedPromise(value + 1)), [ "finally start", "finally end", 2 ], "Expected the same for a promise that the resolve function returns");
        assert.deepEqual(await getResult(createRejectedPromise(error), addOne), [ "finally start", "finally end", error ], "Expected the reason last");
        assert.deepEqual(await getResult(createRejectedPromise(error), addOne, () => "handled"), [ "finally start", "finally end", "handled" ], "Expected the result of the reject function last");
    });

    it("rejects with an error that the finallyFn throws, or the reason of a promise that it returns, as finally() does", async () => {
        let error = new Error("finally");
        let getReason = async (value: any, finallyFn: () => any) => {
            try {
                await doAwait(value, () => "resolved", undefined, finallyFn);
            } catch (e) {
                return e;
            }

            assert.fail("Expected the promise to be rejected");
        };
        let throws = () => {
            throw error;
        };

        assert.equal(await getReason(createResolvedPromise(1), throws), error, "Expected the error of the finallyFn");
        assert.equal(await getReason(createResolvedPromise(1), () => createRejectedPromise(error)), error, "Expected the reason of its promise");
        assert.equal(await getReason(createRejectedPromise(new Error("rejected")), throws), error, "Expected it instead of the original reason");
    });

    it("returns a value that isn't a promise as it is, after calling the finallyFn, without waiting for a promise that it returns", () => {
        let finallyCalled = 0;
        let result = doAwait(1, (value) => value + 1, undefined, () => {
            finallyCalled++;
            return createTimeoutPromise(1, true) as any;
        });

        assert.equal(result, 2, "Expected the result of the resolve function");
        assert.equal(finallyCalled, 1, "Expected the finallyFn to be called before it returns");
        assert.equal(doAwait(1, null, null, () => {
            finallyCalled++;
        }), 1, "Expected the value");
        assert.equal(finallyCalled, 2, "Expected the finallyFn to be called without another callback");
    });

    it("waits for a promise of another library that has then() and catch() but no finally() with its own then(), returning its promise", async () => {
        let reads = 0;
        let onThenRead = () => {
            reads++;
        };

        let result: any = doAwait(createLibPromise(Promise.resolve(1), onThenRead), (value: number) => value + 1);
        assert.equal(reads, 1, "Expected doAwait to read the then property once");
        assert.ok(isFunction(result.done), "Expected the promise that the then() of the library returns");
        assert.equal(await result, 2, "Expected the result of the resolve function");

        let handled: any = doAwait(createLibPromise(Promise.reject(new Error("rejected"))), null, (reason) => "handled: " + reason.message);
        assert.ok(isFunction(handled.done), "Expected the promise that the then() of the library returns");
        assert.equal(await handled, "handled: rejected", "Expected the result of the reject function");
    });
});

describe("Validate doAwaitResponse", () => {
    it("Invalid/missing callbacks with non-promise value", () => {
        let value = doAwaitResponse<number>(1, null as any);
        assert.equal(value, 1);

        value = doAwaitResponse(42, undefined as any);
        assert.equal(value, 42);
    });

    it("Invalid/missing callbacks with promise value", async () => {
        let value = await doAwaitResponse(createResolvedPromise(42), null as any);
        assert.equal(value, 42);
    });

    it("Invalid/missing callbacks with rejected promise value", async () => {
        try {
            await doAwaitResponse(createRejectedPromise("rejected"), null as any);
        } catch (e) {
            assert.ok(true, "Expected an exception");
            assert.equal(e, "rejected", "rejected value should be returned");
        }
    });

    it("null/undefined value", () => {
        doAwaitResponse(null, (response) => {
            assert.equal(response.rejected, false);
            assert.equal(response.value, null, "The passed value is returned");
        });

        doAwaitResponse(undefined, (response) => {
            assert.equal(response.rejected, false);
            assert.equal(response.value, null, "The passed value is returned");
        });
    });

    it("with values", () => {

        let values: any[] = [
            0, 1, 42, -1,
            "", "Hello", "Darkness",
            new Date(),
            new Error("Failed")
        ];

        arrForEach(values, (theValue) => {
            doAwaitResponse(theValue, (response) => {
                assert.equal(response.rejected, false);
                assert.equal(response.value, theValue, "The passed value is returned");
            });
        });
    });

    it("with synchronous resolved PromiseLike value but not Promise", () => {
        let testPromiseLike: PromiseLike<number> = new TestPromiseLike<number>((resolve) => {
            resolve(42);
        });

        let responseCalled = false;
        doAwaitResponse(testPromiseLike, (response) => {
            responseCalled = true;
            assert.equal(response.rejected, false);
            assert.equal(response.value, 42, "response value should receive the resolved value");
        });
        assert.equal(responseCalled, true, "response should have been called");
    });

    it("with synchronous rejected PromiseLike value but not Promise", async () => {
        let testPromiseLike: PromiseLike<number> = new TestRejectedPromiseLike<number>((reject) => {
            reject(42);
        });

        let responseCalled = false;
        try {
            await doAwaitResponse(testPromiseLike, (response) => {
                responseCalled = true;
                assert.equal(response.rejected, true);
                assert.equal(response.value, undefined, "response value should be undefined");
                assert.equal(response.reason, 42, "response.reason should receive the rejected value");

                throw response.reason;
            });
            assert.fail("Expected an exception to have been thrown");
        } catch (e) {
            assert.ok(true, "Expected an exception");
            assert.equal(e, 42);
        }

        assert.equal(responseCalled, true, "response should have been called");
    });

    it("should handle resolved promises", async () => {
        const mockCallback = sinon.fake();
        const promise = Promise.resolve("resolved");

        await doAwaitResponse(promise, mockCallback);

        expect(mockCallback.calledOnce).to.be.true;
        expect(mockCallback.firstCall.args[0]).to.deep.equal({
            status: "fulfilled",
            value: "resolved",
            rejected: false
        });
    });

    it("should handle rejected promises", async () => {
        const mockCallback = sinon.fake();
        const promise = Promise.reject("rejected");

        try {
            await doAwaitResponse(promise, mockCallback);
        } catch (e) {
            // Handle error
        }

        expect(mockCallback.calledOnce).to.be.true;
        expect(mockCallback.firstCall.args[0]).to.deep.equal({
            status: "rejected",
            rejected: true,
            reason: "rejected"
        });
    });

    it("should handle callbacks that return values", async () => {
        const mockCallback = sinon.fake.returns("callback return value");
        const promise = Promise.resolve("resolved");

        const result = await doAwaitResponse(promise, mockCallback);

        expect(mockCallback.calledOnce).to.be.true;
        expect(mockCallback.firstCall.args[0]).to.deep.equal({
            status: "fulfilled",
            value: "resolved",
            rejected: false
        });
        expect(result).to.be.equal("callback return value");
    });

    it ("should handle callbacks that return promises", async () => {
        const mockCallback = sinon.fake.returns(Promise.resolve("callback return value"));
        const promise = Promise.resolve("resolved");

        const result = await doAwaitResponse(promise, mockCallback);

        expect(mockCallback.calledOnce).to.be.true;
        expect(mockCallback.firstCall.args[0]).to.deep.equal({
            status: "fulfilled",
            value: "resolved",
            rejected: false
        });
        expect(result).to.be.equal("callback return value");
    });

    it("should handle callbacks that throw errors", async () => {
        const mockCallback = sinon.fake.throws("callback error");
        const promise = Promise.resolve("resolved");

        try {
            await doAwaitResponse(promise, mockCallback);
            assert.fail("Expected an exception to have been thrown");
        } catch (e) {
            // Handle error
            assert.ok(true, "Expected an exception");
        }

        expect(mockCallback.calledOnce).to.be.true;
        expect(mockCallback.firstCall.args[0]).to.deep.equal({
            status: "fulfilled",
            value: "resolved",
            rejected: false
        });
    });

    it ("should handle callbacks that return rejected promises", async () => {
        const mockCallback = sinon.fake.returns(Promise.reject("callback error"));
        const promise = Promise.resolve("resolved");

        try {
            await doAwaitResponse(promise, mockCallback);
            assert.fail("Expected an exception to have been thrown");
        } catch (e) {
            // Handle error
            assert.ok(true, "Expected an exception");
        }

        expect(mockCallback.calledOnce).to.be.true;
        expect(mockCallback.firstCall.args[0]).to.deep.equal({
            status: "fulfilled",
            value: "resolved",
            rejected: false
        });
    });

    it ("Example with value", async () => {
        let value = doAwaitResponse(42, (value) => {
            if (!value.rejected) {
                assert.equal(value.value, 42, "The passed value is returned");
                return 53;
            } else {
                assert.fail("Should not be called");
            }
        });

        assert.equal(value, 53);
    });

    it("Example with synchronous resolved PromiseLike value but not Promise", async () => {
        let testPromiseLike: PromiseLike<number> = new TestPromiseLike<number>((resolve) => {
            resolve(42);
        });

        let value = await doAwaitResponse(testPromiseLike, (value) => {
            if (!value.rejected) {
                assert.equal(value.value, 42, "The passed value is returned");
                return 53;
            } else {
                assert.fail("Should not be called");
            }
        });

        assert.equal(value, 53);
    });

    it("Example with synchronous rejected PromiseLike value but not Promise", async () => {
        let testPromiseLike: PromiseLike<number> = new TestRejectedPromiseLike<number>((reject) => {
            reject(42);
        });

        try {
            await doAwaitResponse(testPromiseLike, (value) => {
                if (!value.rejected) {
                    assert.fail("Should not be called");
                } else {
                    assert.equal(value.reason, 42, "The passed value is returned");
                    throw 53;
                }
            });
            assert.fail("Expected an exception to have been thrown");
        } catch (e) {
            assert.ok(true, "Expected an exception");
            assert.equal(e, 53);
        }
    });
});

class TestPromiseLike<T> implements PromiseLike<T> {

    private _value: T | PromiseLike<T>;

    constructor(executor: (resolve: (value: T | PromiseLike<T>) => void) => void) {
        executor((value: T | PromiseLike<T>) => {
            this._value = value;
        });
    }

    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): PromiseLike<TResult1 | TResult2> {
        return new TestPromiseLike<TResult1>((resolve: (value: TResult1) => void) => {
            //let result = isUndefined(onfulfilled) ? this._value : (isFunction(onfulfilled) ? onfulfilled(this._value) : onfulfilled);
                        
            let result: any = this._value;
            if (onfulfilled) {
                result = onfulfilled(result);
            }

            if (isPromiseLike(result)) {
                result.then(resolve as any)
            } else {
                resolve(result);
            }
        });
    }
}

describe("Validate doFinally", () => {
    it("should call finallyFn for resolved promises", async () => {
        let finallyCalled = false;
        const promise = createResolvedPromise("resolved");

        await doFinally(promise, () => {
            finallyCalled = true;
        });

        assert.equal(finallyCalled, true, "Finally should have been called");
    });

    it("should call finallyFn for rejected promises", async () => {
        let finallyCalled = false;
        const promise = createRejectedPromise("rejected");

        try {
            await doFinally(promise, () => {
                finallyCalled = true;
            });

            assert.fail("Should throw an exception");
        } catch (e) {
            assert.ok(true, "An exception should have been thrown");
            assert.equal(e, "rejected", "An exception should have been thrown");
        }

        assert.equal(finallyCalled, true, "Finally should have been called");
    });

    it("should call finallyFn for non-promise values", () => {
        let finallyCalled = false;
        const value = "value";

        doFinally(value, () => {
            finallyCalled = true;
        });

        assert.equal(finallyCalled, true, "Finally should have been called");
    });
    
    it("should throw an exception if finallyFn throws an exception", async () => {
        const promise = createTimeoutPromise(1, true, "resolved");

        try {
            await doFinally(promise, () => {
                throw "finallyFn error";
            });

            assert.fail("Should throw an exception");
        } catch (e) {
            assert.ok(true, "An exception should have been thrown");
            assert.equal(e, "finallyFn error", "An exception should have been thrown");
        }
    });

    it("should throw an exception if finallyFn throws an exception for rejected promises", async () => {
        const promise = createRejectedPromise("rejected");

        try {
            await doFinally(promise, () => {
                throw "finallyFn error";
            });

            assert.fail("Should throw an exception");
        } catch (e) {
            assert.ok(true, "An exception should have been thrown");
            assert.equal(e, "finallyFn error", "An exception should have been thrown");
        }
    });

    it("should throw an exception if finallyFn throws an exception for non-promise values", async () => {
        const value = "value";

        try {
            await doFinally(value, () => {
                throw "finallyFn error";
            });

            assert.fail("Should throw an exception");
        } catch (e) {
            assert.ok(true, "An exception should have been thrown");
            assert.equal(e, "finallyFn error", "An exception should have been thrown");
        }
    });

    it("should not throw an exception if finallyFn causes a rejected promise", async () => {
        const promise = createResolvedPromise("resolved");

        await doFinally(promise, () => {
            // Actually causes an exception to be thrown
            Promise.reject("finallyFn rejected");
        });

        assert.ok(true, "Should not throw an exception");
    });

    it("should throw the original reject value if finallyFn returns a rejected promise for rejected promises", async () => {
        const promise = createRejectedPromise("rejected");

        try {
            await doFinally(promise, () => {
                Promise.reject("finallyFn rejected");
            });

            assert.fail("Should throw an exception");
        } catch (e) {
            // Handle error
            assert.ok(true, "The rejected promise should have thrown an exception");
            assert.equal(e, "rejected", "The rejected promise should have thrown an exception");
        }
    });

    it("should throw the native original reject value if finallyFn returns a rejected promise for rejected promises", async () => {
        const promise = Promise.reject("rejected");

        try {
            await doFinally(promise, () => {
                Promise.reject("finallyFn rejected");
            });

            assert.fail("Should throw an exception");
        } catch (e) {
            // Handle error
            assert.ok(true, "The rejected promise should have thrown an exception");
            assert.equal(e, "rejected", "The rejected promise should have thrown an exception");
        }
    });

    it("should not throw an exception if finallyFn returns a rejected promise for non-promise values", () => {
        const value = "value";

        doFinally(value, () => {
            Promise.reject("finallyFn error");
        });

        assert.ok(true, "Should not throw an exception");
    });

    it("should not thow an exception if no finallyFn is provided", async () => {
        const promise = createResolvedPromise("resolved");

        await doFinally(promise, null);

        assert.ok(true, "Should not throw an exception");
    });

    it("should thow an exception if no finallyFn is provided for rejected promises", async () => {
        const promise = createRejectedPromise("rejected");

        try {
            await doFinally(promise, null);
            assert.fail("Should throw an exception");
        } catch (e) {
            // Handle error
            assert.ok(true, "Should throw an exception");
            assert.equal(e, "rejected", "Should throw an exception");
        }
    });

    it("should thow an exception if no finallyFn is provided for rejected promises", async () => {
        const promise = Promise.reject("rejected");

        try {
            await doFinally(promise, null);
            assert.fail("Should throw an exception");
        } catch (e) {
            // Handle error
            assert.ok(true, "Should throw an exception");
            assert.equal(e, "rejected", "Should throw an exception");
        }
    });

    it("should not thow an exception if no finallyFn is provided for non-promise values", () => {
        const value = "value";

        doFinally(value, null);

        assert.ok(true, "Should not throw an exception");
    });

    it("should call finallyFn and propagate fulfillment for PromiseLike without .finally (resolve path)", async () => {
        let finallyCalled = false;
        const promiseLike: PromiseLike<string> = {
            then(onfulfilled?: any, onrejected?: any) {
                return Promise.resolve("resolved-value").then(onfulfilled, onrejected);
            }
        };

        assert.equal((promiseLike as any).finally, undefined, "PromiseLike should not have .finally");

        const result = await doFinally(promiseLike, () => {
            finallyCalled = true;
        });

        assert.equal(result, "resolved-value", "The original resolved value should be propagated");
        assert.equal(finallyCalled, true, "finallyFn should have been called");
    });

    it("should call finallyFn and propagate rejection for PromiseLike without .finally (reject path)", async () => {
        let finallyCalled = false;
        const promiseLike: PromiseLike<string> = {
            then(onfulfilled?: any, onrejected?: any) {
                return Promise.reject("rejection-reason").then(onfulfilled, onrejected);
            }
        };

        assert.equal((promiseLike as any).finally, undefined, "PromiseLike should not have .finally");

        try {
            await doFinally(promiseLike, () => {
                finallyCalled = true;
            });
            assert.fail("Should have thrown");
        } catch (e) {
            assert.equal(e, "rejection-reason", "The original rejection should be propagated");
        }

        assert.equal(finallyCalled, true, "finallyFn should have been called");
    });

    it("should await async thenable returned by finallyFn before propagating fulfillment for PromiseLike without .finally", async () => {
        let finallyCalled = false;
        let finallyResolved = false;
        const promiseLike: PromiseLike<string> = {
            then(onfulfilled?: any, onrejected?: any) {
                return Promise.resolve("resolved-value").then(onfulfilled, onrejected);
            }
        };

        const result = await doFinally(promiseLike, () => {
            finallyCalled = true;
            return createTimeoutPromise(10, true, undefined).then(() => {
                finallyResolved = true;
            });
        });

        assert.equal(result, "resolved-value", "The original resolved value should be propagated after awaiting finallyFn thenable");
        assert.equal(finallyCalled, true, "finallyFn should have been called");
        assert.equal(finallyResolved, true, "finallyFn async thenable should have been awaited before continuation");
    });

    it("should propagate finallyFn thenable rejection and override original outcome for PromiseLike without .finally", async () => {
        const promiseLike: PromiseLike<string> = {
            then(onfulfilled?: any, onrejected?: any) {
                return Promise.resolve("resolved-value").then(onfulfilled, onrejected);
            }
        };

        try {
            await doFinally(promiseLike, () => {
                return createRejectedPromise("finally-rejection");
            });
            assert.fail("Should have thrown");
        } catch (e) {
            assert.equal(e, "finally-rejection", "finallyFn thenable rejection should override the original fulfilled value");
        }
    });

    it("should await async thenable returned by finallyFn before propagating rejection for PromiseLike without .finally", async () => {
        let finallyResolved = false;
        const promiseLike: PromiseLike<string> = {
            then(onfulfilled?: any, onrejected?: any) {
                return Promise.reject("rejection-reason").then(onfulfilled, onrejected);
            }
        };

        try {
            await doFinally(promiseLike, () => {
                return createTimeoutPromise(10, true, undefined).then(() => {
                    finallyResolved = true;
                });
            });
            assert.fail("Should have thrown");
        } catch (e) {
            assert.equal(e, "rejection-reason", "The original rejection should be propagated after awaiting finallyFn thenable");
        }

        assert.equal(finallyResolved, true, "finallyFn async thenable should have been awaited before the rejection");
    });

    it("should propagate finallyFn thenable rejection and override original rejection for PromiseLike without .finally", async () => {
        const promiseLike: PromiseLike<string> = {
            then(onfulfilled?: any, onrejected?: any) {
                return Promise.reject("rejection-reason").then(onfulfilled, onrejected);
            }
        };

        try {
            await doFinally(promiseLike, () => {
                return createRejectedPromise("finally-rejection");
            });
            assert.fail("Should have thrown");
        } catch (e) {
            assert.equal(e, "finally-rejection", "finallyFn thenable rejection should override the original rejection");
        }
    });

    it("waits for a thenable whose then() doesn't return a promise, reading its then property once", async () => {
        let reads = 0;
        let order: string[] = [];
        let thenable = {
            get then() {
                reads++;
                return (resolve: (value: string) => void) => {
                    order.push("then");
                    resolve("value");
                };
            }
        };

        let result = doFinally(thenable as PromiseLike<string>, () => {
            order.push("finally");
        });

        assert.equal(reads, 1, "Expected doFinally to read the then property once");
        assert.ok(isPromiseLike(result), "Expected a promise that settles as the thenable does");
        assert.equal(await result, "value", "Expected the value of the thenable");
        assert.deepEqual(order, [ "then", "finally" ], "Expected finallyFn to be called once the thenable has resolved");
    });

    it("creates a new promise for a PromiseLike with only a then() function whose then() calls the callbacks before it returns", async () => {
        let order: string[] = [];
        let testPromiseLike = new TestPromiseLike<string>((resolve) => resolve("value"));

        let result: any = doFinally(testPromiseLike, () => {
            order.push("finally");
        });

        assert.ok(isPromiseLike(result) && !(result instanceof TestPromiseLike), "Expected a new promise, not the value that its then() returns");
        assert.deepEqual(order, [ "finally" ], "Expected finallyFn to be called, as its then() calls the callbacks synchronously");
        assert.equal(await result, "value", "Expected the value of the promise like value");
    });

    it("uses the finally() of a promise that has then(), catch() and finally() functions", () => {
        let thenCalls = 0;
        let finallyCalls: any[] = [];
        let finallyResult = {};
        let libPromise = {
            then: () => {
                thenCalls++;
            },
            catch: () => {
                assert.fail("Expected catch() not to be called");
            },
            finally: function (this: any, onFinally: any) {
                finallyCalls.push([ this, onFinally ]);
                return finallyResult;
            }
        };
        let finallyFn = () => {};

        let result: any = doFinally(libPromise as any, finallyFn);
        assert.ok(result === finallyResult, "Expected the result of its finally()");
        assert.equal(finallyCalls.length, 1, "Expected its finally() to be called once");
        assert.ok(finallyCalls[0][0] === libPromise, "Expected its finally() to be called on the promise");
        assert.ok(finallyCalls[0][1] === finallyFn, "Expected its finally() to be called with the finallyFn");
        assert.equal(thenCalls, 0, "Expected its then() not to be called");
    });

    it("simulates finally() with the then() of a promise that has then() and catch() functions and a finally property that isn't a function", async () => {
        let order: string[] = [];
        let libPromise = {
            then: function (onFulfilled?: any, onRejected?: any) {
                order.push("then");
                return Promise.resolve("value").then(onFulfilled, onRejected);
            },
            catch: function (onRejected?: any) {
                return Promise.resolve("value").catch(onRejected);
            },
            finally: true
        };

        let result: any = doFinally(libPromise as any, () => {
            order.push("finallyFn");
        });

        assert.equal(await result, "value", "Expected the value of the promise");
        assert.deepEqual(order, [ "then", "finallyFn" ], "Expected its then() to be used, as its finally property isn't a function");
    });

    it("waits for an object with then() and finally() but no catch() function with its then(), and doesn't call its finally(), as await does", async () => {
        let thenCalls = 0;
        let finallyCalls = 0;
        let finallyFnCalls = 0;
        let thenable = {
            then: function (resolve: (value: number) => void) {
                thenCalls++;
                resolve(42);
            },
            finally: function (this: any) {
                finallyCalls++;
                return this;
            }
        };

        let result: any = doFinally(thenable as any, () => {
            finallyFnCalls++;
        });

        assert.equal(await result, 42, "Expected the value of the thenable");
        assert.equal(thenCalls, 1, "Expected its then() to be called once");
        assert.equal(finallyCalls, 0, "Expected its finally() not to be called");
        assert.equal(finallyFnCalls, 1, "Expected the finallyFn to be called once");
    });

    it("waits for a thenable whose then() returns itself that onFinally returns for finally() of a rejected promise, and passes the reason on, as finally() does", async () => {
        let reason = new Error("rejected");
        let fluent = {
            then(resolve: (value: string) => void) {
                setTimeout(() => resolve("finallyValue"), 1);
                return this;
            }
        };

        let getResult = async (value: any) => {
            try {
                return "fulfilled: " + await value;
            } catch (e) {
                return e;
            }
        };

        assert.equal(await getResult(createSyncRejectedPromise(reason).finally(() => fluent as any)), reason, "Expected the reason of the promise");
        assert.equal(await getResult(createSyncResolvedPromise("value").finally(() => fluent as any)), "fulfilled: value", "Expected the value of the promise");
        assert.equal(await getResult(Promise.reject(reason).finally(() => fluent as any)), reason, "Expected the same result with a native promise");
    });

    it("simulates finally() with the own then() of a promise of another library that has then() and catch() but no finally()", async () => {
        let reads = 0;
        let order: string[] = [];
        let onThenRead = () => {
            reads++;
        };

        let result: any = doFinally(createLibPromise(Promise.resolve("value"), onThenRead), () => {
            order.push("resolved");
        });

        assert.equal(reads, 1, "Expected doFinally to read the then property once");
        assert.ok(isFunction(result.done), "Expected the promise that the then() of the library returns");
        assert.equal(await result, "value", "Expected the value of the promise");

        let error = new Error("rejected");
        let rejected: any = doFinally(createLibPromise(Promise.reject(error)), () => {
            order.push("rejected");
        });

        assert.ok(isFunction(rejected.done), "Expected the promise that the then() of the library returns");
        let reason: any = null;
        try {
            await rejected;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the reason of the promise");
        assert.deepEqual(order, [ "resolved", "rejected" ], "Expected finallyFn to be called once each promise has settled");
    });

    it("simulates finally() with then() for a native promise when the runtime has no Promise.prototype.finally", async () => {
        let proto = Promise.prototype as any;
        let finallyDesc = Object.getOwnPropertyDescriptor(proto, "finally");
        let order: string[] = [];
        let error = new Error("rejected");
        let resolved: any;
        let rejected: any;
        let thenCalls = 0;
        let withThenSpy = (promise: Promise<any>) => {
            let nativeThen = promise.then;
            (promise as any).then = function (this: any, onFulfilled?: any, onRejected?: any) {
                thenCalls++;
                return nativeThen.call(this, onFulfilled, onRejected);
            };

            return promise;
        };

        // Simulate a runtime before ES2018, the prototype is restored before any other code can run, as doFinally reads
        // the finally property at once (on a runtime that really is before ES2018 there is no finally() to remove or restore)
        delete proto["finally"];
        try {
            resolved = doFinally(withThenSpy(Promise.resolve("value")), () => {
                order.push("resolved");
            });
            rejected = doFinally(withThenSpy(Promise.reject(error)), () => {
                order.push("rejected");
            });
        } finally {
            if (finallyDesc) {
                Object.defineProperty(proto, "finally", finallyDesc);
            }
        }

        assert.equal(thenCalls, 2, "Expected finally() to be simulated with the then() of each promise");
        assert.ok(resolved instanceof Promise, "Expected the promise that the native then() returns");
        assert.equal(await resolved, "value", "Expected the value of the promise");

        let reason: any = null;
        try {
            await rejected;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the reason of the promise");
        assert.deepEqual(order, [ "resolved", "rejected" ], "Expected finallyFn to be called once each promise has settled");
    });

    it("rejects as await does when reading the then property throws, after calling finallyFn", async () => {
        let error = new Error("then getter");
        let finallyCalled = false;
        let thenable = {
            get then(): any {
                throw error;
            }
        };

        let result = doFinally(thenable as PromiseLike<number>, () => {
            finallyCalled = true;
        });

        assert.ok(isPromiseLike(result), "Expected a promise, as the value may be a thenable");
        let reason: any = null;
        try {
            await result;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the promise to be rejected with the error");
        assert.equal(finallyCalled, true, "Expected finallyFn to be called");
    });

    it("calls finallyFn synchronously for a primitive value whose prototype has a then() function, as await does", () => {
        let proto: any = Number.prototype;
        let finallyCalled = false;

        proto.then = function (resolve: (value: any) => void) {
            resolve("the value of then()");
        };

        try {
            let result = doFinally(42, () => {
                finallyCalled = true;
            });

            assert.equal(finallyCalled, true, "Expected finallyFn to be called synchronously");
            assert.equal(result, 42, "Expected the value");
        } finally {
            delete proto.then;
        }
    });
});

/**
 * Creates a promise like those of another library (e.g. jQuery 3, or a promise polyfill from before ES2018), which has
 * then() and catch() functions but no finally(), and a done() function that a native promise doesn't have
 * @param promise - The native promise that it settles as
 * @param onThenRead - Called each time its then property is read
 */
function createLibPromise<T>(promise: Promise<T>, onThenRead?: () => void): any {
    return {
        get then() {
            onThenRead && onThenRead();
            return (onFulfilled?: any, onRejected?: any) => createLibPromise(promise.then(onFulfilled, onRejected), onThenRead);
        },
        catch: (onRejected?: any) => createLibPromise(promise.catch(onRejected), onThenRead),
        done: (callback: (value: T) => void) => createLibPromise(promise.then(callback), onThenRead)
    };
}

/**
 * Creates a Deferred like those of jQuery before 3.0, whose promise only has a then() function, which returns the promise
 * of a new Deferred and calls the callbacks synchronously once it has settled, without catching an error that one throws,
 * so it is thrown to the caller of resolve() or reject()
 */
function createOldDeferred(): any {
    let callbacks: any[] = [];
    let settled: any[] = null as any;
    let fire = () => {
        if (settled) {
            let toCall = callbacks;
            callbacks = [];
            arrForEach(toCall, (callback) => {
                callback[settled[0]](settled[1]);
            });
        }
    };
    let settle = (idx: number) => (value: any) => {
        if (!settled) {
            settled = [ idx, value ];
            fire();
        }
    };

    return {
        promise: {
            then: (onFulfilled?: any, onRejected?: any) => {
                let next = createOldDeferred();
                callbacks.push([
                    (value: any) => next.resolve(onFulfilled ? onFulfilled(value) : value),
                    (reason: any) => onRejected ? next.resolve(onRejected(reason)) : next.reject(reason)
                ]);
                fire();

                return next.promise;
            }
        },
        resolve: settle(0),
        reject: settle(1)
    };
}

class TestRejectedPromiseLike<T> implements PromiseLike<T> {

    private _value: T;

    constructor(executor: (resolve: (value: T) => void) => void) {
        executor((value: T) => {
            this._value = value;
        });
    }

    then<TResult1 = T, TResult2 = never>(onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null, onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null): PromiseLike<TResult1 | TResult2> {
        return new TestRejectedPromiseLike<TResult1>((reject: (value: TResult1) => void) => {
            //let result = isUndefined(onfulfilled) ? this._value : (isFunction(onfulfilled) ? onfulfilled(this._value) : onfulfilled);
                        
            let result: any = this._value;
            if (onrejected) {
                result = onrejected(result);
            }

            reject(result);
        });
    }
}