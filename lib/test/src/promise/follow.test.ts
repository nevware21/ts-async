/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { PromiseExecutor } from "../../../src/interfaces/types";
import { _createFollower, _runExecutor } from "../../../src/promise/base";
import { _createPromiseFollower } from "../../../src/promise/follow";
import { setMaxSyncPromiseChainDepth } from "../../../src/promise/itemProcessor";
import { setCreatePromiseImpl } from "../../../src/promise/promise";
import { createSyncPromise } from "../../../src/promise/syncPromise";

// The ES2015 build uses these functions to wait for a thenable, where the ES5 build (which the other tests run) uses a sync
// promise, so they are tested here
describe("Follow a thenable without this package's own promise implementation", () => {

    function createThenable(value: any, reads?: any[]): any {
        return {
            get then() {
                reads && reads.push(value);
                return (resolve: (value: any) => void) => {
                    resolve(value);
                };
            }
        };
    }

    // The then() of this thenable adds to the order when it starts and when it ends
    function createOrderedThenable(order: any[], settle: (resolve: (value: any) => void, reject: (reason: any) => void) => void): any {
        return {
            then(resolve: (value: any) => void, reject: (reason: any) => void) {
                order.push("then start");
                settle(resolve, reject);
                order.push("then end");
            }
        };
    }

    async function getReason(value: any): Promise<any> {
        try {
            await value;
        } catch (e) {
            return e;
        }

        assert.fail("Expected the promise to be rejected");
    }

    describe("_runExecutor", () => {
        // Runs the executor and returns the calls of the callbacks, which later calls are added to
        function run(executor: (resolve: (value?: any) => void, reject: (reason?: any) => void) => void): any[] {
            let calls: any[] = [];
            _runExecutor(executor, (value) => {
                calls.push([ "fulfilled", value ]);
            }, (reason) => {
                calls.push([ "rejected", reason ]);
            });

            return calls;
        }

        it("calls the callback for the first call of the resolve or reject function, synchronously", () => {
            let error = new Error("rejected");
            let settle: any[] = [];

            assert.deepEqual(run((resolve, reject) => {
                resolve(1);
                resolve(2);
                reject(error);
            }), [ [ "fulfilled", 1 ] ], "Expected only the first value");

            assert.deepEqual(run((resolve, reject) => {
                reject(error);
                resolve(1);
                reject(new Error("later"));
            }), [ [ "rejected", error ] ], "Expected only the first reason");

            let later = run((resolve, reject) => {
                settle = [ resolve, reject ];
            });

            assert.deepEqual(later, [], "Expected no call before it is settled");
            settle[0]("later");
            settle[1](error);
            assert.deepEqual(later, [ [ "fulfilled", "later" ] ], "Expected the call once it is settled");
        });

        it("calls the callback once the executor has returned, or at once when it settles later", () => {
            let order: any[] = [];
            let settle: any;

            _runExecutor((resolve) => {
                resolve(createOrderedThenable(order, (resolveInner) => resolveInner(1)));
                order.push("executor end");
            }, (value) => {
                order.push(value);
            }, () => {
                order.push("rejected");
            });

            assert.deepEqual(order, [ "then start", "then end", "executor end", 1 ], "Expected the callback last");

            order = [];
            _runExecutor((resolve) => {
                settle = resolve;
            }, (value) => {
                order.push(value);
            }, () => {
                order.push("rejected");
            });

            settle(2);
            order.push("settled");
            assert.deepEqual(order, [ 2, "settled" ], "Expected the callback to be called at once");
        });

        it("rejects with an error of the executor, unless it has already called one of the functions", () => {
            let error = new Error("executor");

            assert.deepEqual(run(() => {
                throw error;
            }), [ [ "rejected", error ] ], "Expected the error");

            assert.deepEqual(run((resolve) => {
                resolve(1);
                throw error;
            }), [ [ "fulfilled", 1 ] ], "Expected the error to be ignored");
        });

        it("follows each thenable that it resolves with, reading its then property once and calling it with the thenable as this", () => {
            let reads: any[] = [];
            let thisArg: any;
            let settle: any;
            let last = {
                then(resolve: (value: any) => void) {
                    thisArg = this;
                    settle = resolve;
                }
            };

            let calls = run((resolve) => resolve(createThenable(createThenable(last, reads), reads)));
            assert.equal(reads.length, 2, "Expected each then property to be read once");
            assert.equal(thisArg, last, "Expected the thenable as this");
            assert.deepEqual(calls, [], "Expected no call before the last thenable is settled");

            settle(42);
            assert.deepEqual(calls, [ [ "fulfilled", 42 ] ], "Expected the value of the last thenable");
        });

        it("uses a value that isn't a thenable, and any reason, as it is", () => {
            let values = [ undefined, null, 0, "", { then: 1 }, () => 1 ];
            values.forEach((value) => {
                let calls = run((resolve) => resolve(value));
                assert.equal(calls.length, 1, "Expected one call");
                assert.ok(calls[0][0] === "fulfilled" && calls[0][1] === value, "Expected the same value");
            });

            let reason = createThenable(1);
            let calls = run((_resolve, reject) => reject(reason));
            assert.ok(calls.length === 1 && calls[0][0] === "rejected" && calls[0][1] === reason, "Expected the thenable as the reason");
        });

        it("rejects with an error from reading or calling a then(), and with the reason of a thenable", () => {
            let error = new Error("then");
            let getterThrows = {
                get then(): any {
                    throw error;
                }
            };
            let thenThrows = {
                then: () => {
                    throw error;
                }
            };
            let thenRejects = {
                then: (_resolve: any, reject: (reason: any) => void) => {
                    reject(error);
                }
            };

            [ getterThrows, thenThrows, thenRejects ].forEach((thenable) => {
                assert.deepEqual(run((resolve) => resolve(thenable)), [ [ "rejected", error ] ], "Expected the error");
                assert.deepEqual(run((resolve) => resolve(createThenable(thenable))), [ [ "rejected", error ] ], "Expected the error of a nested thenable");
            });
        });

        it("rejects with a TypeError for thenables that resolve with each other, as a promise does", () => {
            let self: any = {
                then: (resolve: (value: any) => void) => resolve(self)
            };
            let first: any = {
                then: (resolve: (value: any) => void) => resolve(second)
            };
            let second: any = {
                then: (resolve: (value: any) => void) => resolve(first)
            };

            [ self, first ].forEach((thenable) => {
                let calls = run((resolve) => resolve(thenable));
                assert.equal(calls.length, 1, "Expected one call");
                assert.equal(calls[0][0], "rejected", "Expected the cycle to be rejected");
                assert.ok(calls[0][1] instanceof TypeError, "Expected a TypeError");
                assert.equal(calls[0][1].message, "Promise: chaining cycle detected", "Expected the message of a promise");
            });

            // The same thenable can be followed again by another call, as it isn't a cycle
            let shared = createThenable(1);
            assert.deepEqual(run((resolve) => resolve(shared)), [ [ "fulfilled", 1 ] ]);
            assert.deepEqual(run((resolve) => resolve(shared)), [ [ "fulfilled", 1 ] ]);
        });
    });

    // Both must call the handlers in the same way, as each is used by one of the builds
    [
        { name: "_createFollower", create: _createFollower },
        { name: "_createPromiseFollower", create: _createPromiseFollower }
    ].forEach((item) => {
        describe(item.name, () => {
            function follow(executor: PromiseExecutor<any>, onFulfilled?: any, onRejected?: any): any {
                return item.create(executor).then(onFulfilled, onRejected);
            }

            afterEach(() => {
                setMaxSyncPromiseChainDepth();
            });

            it("calls the handler synchronously and returns a promise of its result", async () => {
                let calls: any[] = [];
                let error = new Error("rejected");
                let result = follow((resolve) => resolve(createThenable(1)), (value: number) => {
                    calls.push(value);
                    return value + 1;
                });
                let handled = follow((_resolve, reject) => reject(error), null, (reason: any) => {
                    calls.push(reason);
                    return Promise.resolve("handled");
                });

                assert.deepEqual(calls, [ 1, error ], "Expected the handlers to be called before it returns");
                assert.equal(await result, 2, "Expected the result of the handler");
                assert.equal(await handled, "handled", "Expected the value of the promise that the handler returns");
            });

            it("calls the handler once the then() of the thenable has returned", () => {
                let order: any[] = [];
                let error = new Error("rejected");

                follow((resolve) => resolve(createOrderedThenable(order, (resolveInner) => resolveInner(1))), (value: number) => {
                    order.push(value);
                });
                assert.deepEqual(order, [ "then start", "then end", 1 ], "Expected the handler to be called last");

                order = [];
                follow((resolve) => resolve(createOrderedThenable(order, (_resolveInner, rejectInner) => rejectInner(error))), null, (reason: any) => {
                    order.push(reason);
                });
                assert.deepEqual(order, [ "then start", "then end", error ], "Expected the reject handler to be called last");
            });

            it("passes the state on without a handler for it, and ignores one that isn't a function", async () => {
                let error = new Error("rejected");

                assert.equal(await follow((resolve) => resolve(1)), 1, "Expected the value");
                assert.equal(await follow((resolve) => resolve(1), 2, 3), 1, "Expected the value");
                assert.equal(await getReason(follow((_resolve, reject) => reject(error), () => "resolved")), error, "Expected the reason");
                assert.equal(await getReason(follow((_resolve, reject) => reject(error), 2, 3)), error, "Expected the reason");
            });

            it("rejects with an error of a handler, which isn't thrown to the caller", async () => {
                let error = new Error("handler");
                let settle: any;
                let throws = () => {
                    throw error;
                };
                let result = follow((resolve) => {
                    settle = resolve;
                }, throws, () => "rejectFn");

                settle(1);
                assert.equal(await getReason(result), error, "Expected the error of the resolve handler");
                assert.equal(await getReason(follow((_resolve, reject) => reject(1), null, throws)), error, "Expected the error of the reject handler");
            });

            it("follows a thenable that the handler returns at once, with its value or reason", async () => {
                let order: any[] = [];
                let error = new Error("rejected");

                let result = follow((resolve) => resolve(1), () => createOrderedThenable(order, (resolveInner) => resolveInner(createThenable(2))));
                order.push("returned");
                assert.deepEqual(order, [ "then start", "then end", "returned" ], "Expected its then() to be called before it returns");
                assert.equal(await result, 2, "Expected the value of the thenable");

                result = follow((_resolve, reject) => reject(1), null, () => createOrderedThenable(order, (_resolveInner, rejectInner) => rejectInner(error)));
                assert.equal(await getReason(result), error, "Expected the reason of the thenable");
            });

            it("rejects with a TypeError when the handler returns a thenable that resolves with itself", async () => {
                let calls = 0;
                let cycle = {
                    then(resolve: (value: any) => void) {
                        // Stops, so that a promise that follows it forever fails the test instead of blocking it
                        calls++;
                        calls < 100 ? resolve(cycle) : resolve("followed again");
                    }
                };

                assert.ok(await getReason(follow((resolve) => resolve(1), () => cycle)) instanceof TypeError, "Expected a TypeError for the thenable");
                assert.equal(calls, 1, "Expected its then() to be called once");
            });

            it("rejects with a TypeError when the handler returns the promise itself, or a thenable that resolves with it", async () => {
                // Returns the promise of a handler, which is called once that promise is known
                let followSelf = (getResult: (self: any) => any, isReject?: boolean): any => {
                    let settle: any;
                    let handler = () => getResult(self);
                    let self: any = follow((resolve, reject) => {
                        settle = isReject ? reject : resolve;
                    }, handler, handler);

                    settle(1);
                    return self;
                };
                let wrapped = (self: any) => createThenable(self);
                let cycleError = /chaining cycle detected/;

                assert.match((await getReason(followSelf((self) => self))).message, cycleError, "Expected an error for the promise itself");
                assert.match((await getReason(followSelf(wrapped))).message, cycleError, "Expected an error for a thenable");
                assert.match((await getReason(followSelf(wrapped, true))).message, cycleError, "Expected an error for a reject handler");
                assert.match((await getReason(followSelf((self) => createThenable(createThenable(self))))).message, cycleError, "Expected an error for a thenable of a thenable");

                let error = await getReason(followSelf((self) => ({
                    then(resolve: (value: any) => void) {
                        setTimeout(() => resolve(self), 1);
                    }
                })));
                assert.ok(error instanceof TypeError, "Expected a TypeError for a thenable that resolves later");
                assert.match(error.message, cycleError, "Expected the same error");
            });

            it("doesn't overflow the stack when each handler follows another thenable", async function () {
                this.timeout(30000);

                let count = 10000;
                let calls = 0;
                let result = await new Promise((done) => {
                    let next = () => {
                        follow((resolve) => resolve(createThenable(calls)), (value: number) => {
                            calls++;
                            calls < count ? next() : done(value);
                        });
                    };

                    next();
                });

                assert.equal(result, count - 1, "Expected the value of the last thenable");
                assert.equal(calls, count, "Expected every handler to be called once");
            });

            it("only runs the configured number of handlers within each other", async () => {
                setMaxSyncPromiseChainDepth(3);

                let calls = 0;
                let running = 0;
                let mostRunning = 0;

                await new Promise<void>((done) => {
                    let next = () => {
                        calls++;
                        running++;
                        mostRunning = Math.max(mostRunning, running);
                        calls < 10 ? follow((resolve) => resolve(calls), next) : done();
                        running--;
                    };

                    follow((resolve) => resolve(0), next);
                    assert.equal(calls, 3, "Expected the next handler to be deferred");
                });
                assert.equal(calls, 10, "Expected the deferred handlers to be called");
                assert.equal(mostRunning, 3, "Expected the limit to include each handler that was deferred");
            });
        });
    });

    describe("_createPromiseFollower", () => {
        afterEach(() => {
            setCreatePromiseImpl(null);
        });

        it("returns a promise of the current implementation", async () => {
            let executor = (resolve: (value: any) => void) => resolve(createThenable(1));

            let result = _createPromiseFollower(executor).then();
            assert.ok(result instanceof Promise, "Expected a native promise by default");
            assert.equal(result.state, "resolved", "Expected the state");
            assert.equal(await result, 1, "Expected the value");

            setCreatePromiseImpl(createSyncPromise);
            let value: any = null;
            result = _createPromiseFollower(executor).then();
            result.then((theValue) => {
                value = theValue;
            });
            assert.ok(!(result instanceof Promise), "Expected a promise of the implementation that was set");
            assert.equal(value, 1, "Expected the callback to be called when the implementation calls it");
        });
    });
});
