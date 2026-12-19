/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2023 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { doWhileAsync } from "../../../src/helpers/doWhileAsync";
import { isPromiseLike } from "@nevware21/ts-utils";
import { createResolvedPromise } from "../../../src/promise/promise";
import { createTimeoutPromise } from "../../../src/promise/timeoutPromise";
import { IWhileState } from "../../../src/interfaces/IWhileState";

describe("Validate doAwait", () => {

    it("Validate poassing null does not throw", () => {
        const result = doWhileAsync(null as any, (state) => state.iter < 10);
        assert.equal(isPromiseLike(result), false, "The result should not be a promise");
        assert.equal(result, null, "The result should be null");
    });

    it("Validate poassing undefined does not throw", () => {
        const result = doWhileAsync(undefined as any, (state) => state.iter < 10);
        assert.equal(isPromiseLike(result), false, "The result should not be a promise");
        assert.equal(result, undefined, "The result should be null");
    });

    it("Synchronous example", () => {
        let sequence: number[] = [];
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The iteration value should be '@' + (state.iter - 1)");
            }
            
            if (state.iter < 10) {
                sequence.push(state.iter);
                return "@" + state.iter;
            }

            state.isDone = true;
            return "Hello";
        });
        
        assert.equal(isPromiseLike(result), false, "The result should be a promise");
        assert.equal(result, "Hello", "The result should be 'Hello'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Synchronous example with isDone function", () => {
        let sequence: number[] = [];
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The iteration value should be '@' + (state.iter - 1)");
            }

            if (state.iter < 10) {
                sequence.push(state.iter);
                return "@" + state.iter;
            }

            return "Hello";
        }, (state) => state.iter >= 10);
        
        assert.equal(isPromiseLike(result), false, "The result should be a promise");
        assert.equal(result, "Hello", "The result should be 'Hello'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Synchronous example with lazy isDone function", () => {
        let sequence: number[] = [];
        const result = doWhileAsync((state) => {
            if (!state.isDone) {
                state.isDone = (state) => state.iter >= 10;
            }
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The iteration value should be '@' + (state.iter - 1)");
            }

            if (state.iter < 10) {
                sequence.push(state.iter);
                return "@" + state.iter;
            }
            return "Hello";
        });
        
        assert.equal(isPromiseLike(result), false, "The result should be a promise");
        assert.equal(result, "Hello", "The result should be 'Hello'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Asynchronous example", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                // Returning a promise will cause `doWhileAsync` to return a promise to the caller
                // and wait for the promise to resolve before calling the callback function again.
                return createTimeoutPromise(1, true, "@" + state.iter);
            } else {
                state.isDone = true;
                return createResolvedPromise("Darkness");
            }
        });

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "Darkness", "The result should be 'Darkness'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Asynchronous example with isDone function", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                // Returning a promise will cause `doWhileAsync` to return a promise to the caller
                // and wait for the promise to resolve before calling the callback function again.
                return createTimeoutPromise(1, true, "@" + state.iter);
            }

            return createResolvedPromise("Darkness");
        }, (state) => state.iter >= 10);

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "Darkness", "The result should be 'Darkness'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Asynchronous example with lazy isDone function", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (!state.isDone) {
                state.isDone = (state) => state.iter >= 10;
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                // Returning a promise will cause `doWhileAsync` to return a promise to the caller
                // and wait for the promise to resolve before calling the callback function again.
                return createTimeoutPromise(1, true, "@" + state.iter);
            }

            return createResolvedPromise("Darkness");
        });

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "Darkness", "The result should be 'Darkness'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Combined Synchronous and complete Asynchronously example", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return "@" + state.iter;
            } else {
                state.isDone = true;
                return createResolvedPromise("my old friend");
            }
        });

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "my old friend", "The result should be 'my old friend'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Combined Synchronous and complete Asynchronously example with isDone function", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return "@" + state.iter;
            }

            return createResolvedPromise("my old friend");
        }, (state) => state.iter >= 10);

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "my old friend", "The result should be 'my old friend'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Combined Asynchronous and complete Synchronously example", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return createTimeoutPromise(1, true, "@" + state.iter);
            } else {
                state.isDone = true;
                return "my old friend";
            }
        });

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "my old friend", "The result should be 'my old friend'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Combined Asynchronous and complete Synchronously example with isDone function", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return createTimeoutPromise(1, true, "@" + state.iter);
            }

            return "my old friend";
        }, (state) => state.iter >= 10);

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "my old friend", "The result should be 'my old friend'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });

    it("Asynchronous example using await", async () => {
        let sequence: number[] = [];

        // Asynchronous examples
        const result = doWhileAsync(async (state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The iteration value should be '@' + (state.iter - 1)");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return await createTimeoutPromise(1, true, "@" + state.iter);
            } else {
                state.isDone = true;
                // Returning a promise will cause `doWhileAsync` to return a promise to the caller
                // and wait for the promise to resolve before resolving the returned promise.
                return await createResolvedPromise("my old friend");
            }
        });

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "my old friend", "The result should be 'my old friend'");
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");
    });
    
    it("should handle synchronous callback errors", () => {
        try {
            doWhileAsync((state) => {
                if (state.iter < 10) {
                    throw new Error("callback error");
                }
            });

            assert.fail("Should have thrown an error");
        } catch (err) {
            assert.equal(err.message, "callback error", "The error message should be \"callback error\"");
        }
    });

    it("should handle callback throwing as async function", async () => {

        const result = doWhileAsync(async (state) => {
            if (state.iter < 10) {
                throw new Error("callback error");
            }
        });

        // The result should still be a promise
        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        try {
            await result;
            assert.fail("Should have thrown an error");
        } catch (err) {
            assert.equal(err.message, "callback error", "The error message should be \"callback error\"");
        }

        // We should have still processed all the items in the sequence
    });

    it("should handle asynchronous callback errors", async () => {
        let sequence: number[] = [];

        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return createTimeoutPromise(1, true, "@" + state.iter);
            } else {
                throw new Error("callback error");
            }
        });

        // The result should still be a promise
        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        try {
            await result;
            assert.fail("Should have thrown an error");
        } catch (err) {
            assert.equal(err.message, "callback error", "The error message should be \"callback error\"");
        }

        // We should have still processed all the items in the sequence
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]");

    });

    it("should handle asynchronous callback errors in the done check function", async () => {
        let sequence: number[] = [];

        const result = doWhileAsync((state) => {
            if (state.iter === 0) {
                assert.equal(state.res, undefined, "The initial value should be undefined");
            } else {
                assert.equal(state.res, "@" + (state.iter - 1), "The initial value should be undefined");
            }

            if (state.iter < 10) {
                // Logs each iteration index
                // Logs 0, 1, 2, 3, 4, 5, 6, 7, 8, 9 calling the callback function synchronously
                sequence.push(state.iter);
                return createTimeoutPromise(1, true, "@" + state.iter);
            }
        }, (state) => {
            if (state.iter > 5) {
                throw new Error("callback error");
            }
        });

        // The result should still be a promise
        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        try {
            await result;
            assert.fail("Should have thrown an error");
        } catch (err) {
            assert.equal(err.message, "callback error", "The error message should be \"callback error\"");
        }

        // We should have still processed all the items in the sequence
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6], "The sequence should be [0, 1, 2, 3, 4, 5, 6]");
    });

    it("Handle synchronous function with an asynchronous done check function", async () => {
        let sequence: number[] = [];

        const result = doWhileAsync((state) => {
            if (state.iter < 10) {
                sequence.push(state.iter);
                return "@" + state.iter;
            }
        }, (state) => {
            if (state.iter > 5) {
                // return true to stop the loop
                return createTimeoutPromise(1, true, true);
            }

            // Just return false to continue
            return createTimeoutPromise(1, true, false);
        });

        // The result should still be a promise
        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "@6", "The result should be true");

        // We should have still processed all the items in the sequence
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6], "The sequence should be [0, 1, 2, 3, 4, 5, 6]");
    });

    it("Handle synchronous function with an asynchronous done check function that throws", async () => {
        let sequence: number[] = [];

        const result = doWhileAsync((state) => {
            if (state.iter < 10) {
                sequence.push(state.iter);
                return "@" + state.iter;
            }
        }, (state) => {
            if (state.iter > 5) {
                throw new Error("done error");
            }

            // Just return false to continue
            return createTimeoutPromise(1, true, false);
        });

        // The result should still be a promise
        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        try {
            await result;
            assert.fail("Should have thrown an error");
        } catch (err) {
            assert.equal(err.message, "done error", "The error message should be \"done error\"");
        }

        // We should have still processed all the items in the sequence
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6], "The sequence should be [0, 1, 2, 3, 4, 5, 6]");
    });

    it("Handle Asynchronous function that sets isDone to true with no done check function", async () => {
        let sequence: number[] = [];

        const result = doWhileAsync(async (state) => {
            
            sequence.push(state.iter);
                
            if (state.iter >= 10) {
                state.isDone = true;
            }

            return createTimeoutPromise(1, true, "@" + state.iter);
        });

        // The result should still be a promise
        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, "@10", "The result should be true");

        // We should have still processed all the items in the sequence
        assert.deepEqual(sequence, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "The sequence should be [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]");
    });

    it("calls a callback and a done check function that have their own call property without using it", () => {
        let thisArg = {};
        let callbackFn: any = function (this: any, state: IWhileState<number>) {
            assert.equal(this, thisArg, "Expected the callback to be called with the thisArg");
            return state.iter;
        };
        let isDoneFn: any = function (this: any, state: IWhileState<number>) {
            assert.equal(this, thisArg, "Expected the done check function to be called with the thisArg");
            return state.iter >= 3;
        };

        // e.g. a function with a static member named call, which a native function call (such as the callback of
        // Array.prototype.forEach) doesn't use
        callbackFn.call = function () {
            throw new Error("The call property of the callback was used");
        };
        isDoneFn.call = function () {
            throw new Error("The call property of the done check function was used");
        };

        const result = doWhileAsync<number>(callbackFn, isDoneFn, thisArg);

        assert.equal(isPromiseLike(result), false, "The result should not be a promise");
        assert.equal(result, 3, "The result should be the value of the last call of the callback");
    });

    it("reads the then property of a thenable that the callback or the done check function returns once", async () => {
        let reads: number[] = [];
        // A thenable whose then() doesn't return a promise, and counts the reads of its then property
        let createThenable = <T>(value: T): PromiseLike<T> => {
            let idx = reads.length;
            reads.push(0);
            return {
                get then(): any {
                    reads[idx]++;
                    return (resolve: (value: T) => void) => resolve(value);
                }
            } as any;
        };

        const result = doWhileAsync<number>((state) => createThenable(state.iter), (state) => createThenable(state.iter >= 2));

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, 2, "The result should be the value of the last thenable that the callback returns");
        assert.equal(reads.length, 6, "Expected the callback and the done check function to be called 3 times");
        assert.deepEqual(reads, [ 1, 1, 1, 1, 1, 1 ], "Expected the then property of each thenable to be read once");
    });

    it("waits for a thenable that the done check function returns, whose then() calls back later, as await does", async () => {
        let calls = 0;
        const result = doWhileAsync<number>((state) => {
            calls++;
            if (calls > 10) {
                throw new Error("The callback was called before the thenable of the done check function resolved");
            }

            return state.iter;
        }, (state) => {
            let isDone = state.iter >= 2;
            return {
                then: (resolve: (value: boolean) => void) => {
                    setTimeout(() => resolve(isDone), 1);
                }
            } as PromiseLike<boolean>;
        });

        assert.equal(isPromiseLike(result), true, "The result should be a promise");
        assert.equal(await result, 2, "Expected the value of the callback when the thenable resolved with true");
        assert.equal(calls, 3, "Expected the callback to be called again only once the thenable resolved with false");
    });

    it("doesn't overflow the stack when the callback returns thenables whose then() calls the callbacks synchronously", async () => {
        let count = 10000;
        let calls = 0;

        // Each thenable calls back before its then() returns, which returns undefined
        const result = doWhileAsync<number>((state) => {
            calls++;
            return {
                then: (resolve: (value: number) => void) => {
                    resolve(state.iter);
                }
            } as any;
        }, (state) => state.iter >= count);

        assert.equal(await result, count, "Expected the value of the last thenable");
        assert.equal(calls, count + 1, "Expected the callback to be called for every iteration");
    });

    it("rejects when reading the then property of a result of the callback or the done check function throws, as await does", async () => {
        let error = new Error("then getter");
        let createThrowing = (): PromiseLike<any> => {
            return {
                get then(): any {
                    throw error;
                }
            } as any;
        };

        let cbCalls = 0;
        let result = doWhileAsync<number>(() => {
            cbCalls++;
            return createThrowing();
        });

        assert.equal(isPromiseLike(result), true, "Expected a promise, as the result of the callback may be a thenable");
        let reason: any = null;
        try {
            await result;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the promise to be rejected with the error");
        assert.equal(cbCalls, 1, "Expected the loop to stop");

        let doneCalls = 0;
        result = doWhileAsync<number>((state) => state.iter, () => {
            doneCalls++;
            return createThrowing();
        });

        assert.equal(isPromiseLike(result), true, "Expected a promise, as the result of the done check function may be a thenable");
        reason = null;
        try {
            await result;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the promise to be rejected with the error");
        assert.equal(doneCalls, 1, "Expected the loop to stop");
    });

    it("uses a primitive value that the callback or the done check function returns as it is, even when its prototype has a then() function, as await does", () => {
        let numberProto: any = Number.prototype;
        let booleanProto: any = Boolean.prototype;
        let thenCalls = 0;

        numberProto.then = booleanProto.then = function (resolve: (value: any) => void) {
            thenCalls++;
            resolve("the value of then()");
        };

        try {
            let result = doWhileAsync<number>((state) => state.iter, (state) => state.iter >= 2);

            assert.equal(result, 2, "Expected the result synchronously, as the callback and the done check function return primitive values");
            assert.equal(thenCalls, 0, "Expected the then() of the prototypes not to be called");
        } finally {
            delete numberProto.then;
            delete booleanProto.then;
        }
    });
});

