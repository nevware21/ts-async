/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2023 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { iterForOfAsync } from "../../../src/helpers/iterForOfAsync";
import { CreateIteratorContext, arrSlice, createArrayIterator, createIterator, createRangeIterator, isFunction, isPromiseLike, objKeys } from "@nevware21/ts-utils";
import { createTimeoutPromise } from "../../../src/promise/timeoutPromise";
import { doAwait } from "../../../src/promise/await";
import { createRejectedPromise, createResolvedPromise } from "../../../src/promise/promise";

describe("Validate iterForOfAsync", () => {
    it ("null iter", () => {
        let result = iterForOfAsync(null as any, (value, index) => {
            assert.fail("Should not be called");
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");
    });

    it ("undefined iter", () => {
        let result = iterForOfAsync(undefined as any, (value, index) => {
            assert.fail("Should not be called");
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");
    });

    it("Synchronous example using an array as the iterator", () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = iterForOfAsync(items, (value, index) => {
            copyItems.push(value);
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");

        assert.equal(copyItems.length, items.length, "The forEach loop did not iterate over all items");
        assert.deepEqual(copyItems, items);
    });

    it("Synchronous example using an array as the iterator limiting length", () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = iterForOfAsync(items, (value, index) => {
            copyItems.push(value);
            if (index === 5) {
                return -1; // Stop the iteration
            }
        });

        assert.equal(isPromiseLike(result), false, "The interation loop did not return a promise");
        assert.equal(result, -1, "The interation loop was canceled");
        
        assert.equal(copyItems.length, 6, "The interation loop did not iterate over all items");
        assert.deepEqual(copyItems, arrSlice(items, 0, 6));
    });

    it("Synchronous With simple iterable values", () => {
        let cnt = 0;
        iterForOfAsync([], (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterators should have occurred");

        cnt = 0;
        let values: number[] = [];
        iterForOfAsync([1], (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 1, "One iteration should have occurred");
        assert.equal(values[0], 1, "First value should be correct");

        cnt = 0;
        values = [];
        iterForOfAsync([10, 20, 5, 15], (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 4, "4 iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
        assert.equal(values[2], 5);
        assert.equal(values[3], 15);

        cnt = 0;
        let testObj = {};
        iterForOfAsync(objKeys(testObj), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });
        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        testObj = {
            item1: "value1",
            item2: "value2",
            item3: "value3"
        };
        
        let strValues: string[] = [];
        iterForOfAsync(objKeys(testObj), (value) => {
            strValues.push(value);
            cnt++;
        });
        assert.equal(cnt, 3, "3 iterations should have occurred");
        assert.equal(strValues[0], "item1");
        assert.equal(strValues[1], "item2");
        assert.equal(strValues[2], "item3");

        cnt = 0;
        iterForOfAsync({} as any, (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });
        assert.equal(cnt, 0, "No iterations should have occurred");
    });

    it("Synchronous With iterator values", () => {
        let cnt = 0;
        iterForOfAsync(createArrayIterator([]), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        iterForOfAsync(createArrayIterator(null as any), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        iterForOfAsync(createArrayIterator(undefined as any), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        let values: number[] = [];
        iterForOfAsync(createArrayIterator([1]), (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 1, "1 iterations should have occurred");
        assert.equal(values[0], 1, "First value should be correct");

        cnt = 0;
        values = [];
        iterForOfAsync(createArrayIterator([10, 20, 5, 15]), (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 4, "4 iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
        assert.equal(values[2], 5);
        assert.equal(values[3], 15);
    });

    it("ASynchronous example using an array as the iterator using await", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = iterForOfAsync(items, (value, index) => {
            copyItems.push(value);
            return createTimeoutPromise(10, true);
        });

        assert.equal(isPromiseLike(result), true, "The forEach loop did not return a promise");
        assert.equal(await result, undefined, "The forEach loop was not canceled");

        assert.equal(copyItems.length, items.length, "The forEach loop did not iterate over all items");
        assert.deepEqual(copyItems, items);
    });

    it("ASynchronous example using an array as the iterator using doAwait", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = iterForOfAsync(items, (value, index) => {
            copyItems.push(value);
            return createTimeoutPromise(10, true);
        });

        assert.equal(isPromiseLike(result), true, "The forEach loop did not return a promise");
        return doAwait(result, (res) => {
            assert.equal(res, undefined, "The forEach loop was not canceled");

            assert.equal(copyItems.length, items.length, "The forEach loop did not iterate over all items");
            assert.deepEqual(copyItems, items);
        });
    });

    it("ASynchronous example using an array as the iterator using await", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = iterForOfAsync(items, (value, index) => {
            copyItems.push(value);
            if (index === 5) {
                return -1; // Stop the iteration
            }
        });

        assert.equal(isPromiseLike(result), false, "The interation loop did not return a promise");
        assert.equal(await result, -1, "The interation loop was canceled");
        
        assert.equal(copyItems.length, 6, "The interation loop did not iterate over all items");
        assert.deepEqual(copyItems, arrSlice(items, 0, 6));
    });

    it("ASynchronous example using an array as the iterator using doAwait", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = iterForOfAsync(items, (value, index) => {
            copyItems.push(value);
            if (index === 5) {
                return -1; // Stop the iteration
            }
        });

        assert.equal(isPromiseLike(result), false, "The interation loop did not return a promise");
        return doAwait(result, (res) => {
            assert.equal(res, -1, "The interation loop was canceled");
        
            assert.equal(copyItems.length, 6, "The interation loop did not iterate over all items");
            assert.deepEqual(copyItems, arrSlice(items, 0, 6));
        });
    });

    it("ASynchronous With simple iterable values using await", async () => {
        let cnt = 0;
        await iterForOfAsync([], (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterators should have occurred");

        cnt = 0;
        let values: number[] = [];
        await iterForOfAsync([1], (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 1, "One iteration should have occurred");
        assert.equal(values[0], 1, "First value should be correct");

        cnt = 0;
        values = [];
        await iterForOfAsync([10, 20, 5, 15], (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 4, "4 iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
        assert.equal(values[2], 5);
        assert.equal(values[3], 15);

        cnt = 0;
        let testObj = {};
        await iterForOfAsync(objKeys(testObj), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });
        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        testObj = {
            item1: "value1",
            item2: "value2",
            item3: "value3"
        };
        
        let strValues: string[] = [];
        await iterForOfAsync(objKeys(testObj), (value) => {
            strValues.push(value);
            cnt++;
        });
        assert.equal(cnt, 3, "3 iterations should have occurred");
        assert.equal(strValues[0], "item1");
        assert.equal(strValues[1], "item2");
        assert.equal(strValues[2], "item3");

        cnt = 0;
        await iterForOfAsync({} as any, (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });
        assert.equal(cnt, 0, "No iterations should have occurred");
    });

    it("ASynchronous With iterator values using await", async () => {
        let cnt = 0;
        await iterForOfAsync(createArrayIterator([]), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        await iterForOfAsync(createArrayIterator(null as any), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        await iterForOfAsync(createArrayIterator(undefined as any), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        });

        assert.equal(cnt, 0, "No iterations should have occurred");

        cnt = 0;
        let values: number[] = [];
        await iterForOfAsync(createArrayIterator([1]), (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 1, "1 iterations should have occurred");
        assert.equal(values[0], 1, "First value should be correct");

        cnt = 0;
        values = [];
        await iterForOfAsync(createArrayIterator([10, 20, 5, 15]), (value) => {
            cnt++;
            values.push(value);
        });

        assert.equal(cnt, 4, "4 iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
        assert.equal(values[2], 5);
        assert.equal(values[3], 15);
    });

    it("ASynchronous With iterator values using doAwait", async () => {
        let cnt = 0;
        return doAwait(iterForOfAsync(createArrayIterator([]), (value) => {
            assert.ok(false, "There should be no elements")
            cnt++;
        }), (res) => {
            assert.equal(cnt, 0, "No iterations should have occurred");

            cnt = 0;
            return doAwait(iterForOfAsync(createArrayIterator(null as any), (value) => {
                assert.ok(false, "There should be no elements")
                cnt++;
            }), (res) => {
                assert.equal(cnt, 0, "No iterations should have occurred");

                cnt = 0;
                return doAwait(iterForOfAsync(createArrayIterator(undefined as any), (value) => {
                    assert.ok(false, "There should be no elements")
                    cnt++;
                }), (res) => {
                    assert.equal(cnt, 0, "No iterations should have occurred");

                    cnt = 0;
                    let values: number[] = [];
                    return doAwait(iterForOfAsync(createArrayIterator([1]), (value) => {
                        cnt++;
                        values.push(value);
                    }), (res) => {
                        assert.equal(cnt, 1, "1 iterations should have occurred");
                        assert.equal(values[0], 1, "First value should be correct");

                        cnt = 0;
                        values = [];
                        return doAwait(iterForOfAsync(createArrayIterator([10, 20, 5, 15]), (value) => {
                            cnt++;
                            values.push(value);
                        }), (res) => {
                            assert.equal(cnt, 4, "4 iterations should have occurred");
                            assert.equal(values[0], 10);
                            assert.equal(values[1], 20);
                            assert.equal(values[2], 5);
                            assert.equal(values[3], 15);
                        });
                    });
                });
            });
        });
    });

    it("Synchronous stop processing", () => {
        let cnt = 0;
        let values: number[] = [];
        iterForOfAsync(createArrayIterator([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), (value) => {
            cnt++;
            values.push(value);
            if (cnt == 2) {
                return -1;
            }
        });

        assert.equal(cnt, 2, "2 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);

        cnt = 0;
        values = [];
        iterForOfAsync(createRangeIterator(10, 2000, 10), (value) => {
            cnt++;
            values.push(value);
            if (cnt == 2) {
                return -1;
            }
        });

        assert.equal(cnt, 2, "No iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
    });

    it("ASynchronous stop processing with await", async () => {
        let cnt = 0;
        let values: number[] = [];
        await iterForOfAsync(createArrayIterator([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), (value) => {
            cnt++;
            values.push(value);
            if (cnt == 2) {
                return -1;
            }
        });

        assert.equal(cnt, 2, "2 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);

        cnt = 0;
        values = [];
        await iterForOfAsync(createRangeIterator(10, 2000, 10), (value) => {
            cnt++;
            values.push(value);
            if (cnt == 2) {
                return -1;
            }
        });

        assert.equal(cnt, 2, "No iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
    });

    it("ASynchronous stop processing with doAwait", async () => {
        let cnt = 0;
        let values: number[] = [];
        return doAwait(iterForOfAsync(createArrayIterator([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), (value) => {
            cnt++;
            values.push(value);
            if (cnt == 2) {
                return -1;
            }
        }), (res) => {
            assert.equal(cnt, 2, "2 iterations should have occurred");
            assert.equal(values[0], 0);
            assert.equal(values[1], 1);

            cnt = 0;
            values = [];
            return doAwait(iterForOfAsync(createRangeIterator(10, 2000, 10), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    return -1;
                }
            }), (res) => {
                assert.equal(cnt, 2, "No iterations should have occurred");
                assert.equal(values[0], 10);
                assert.equal(values[1], 20);
            });
        });
    });

    it("Synchronous with error", () => {
        let cnt = 0;
        let values: number[] = [];
        let err = new Error("Test Error");
        try {
            iterForOfAsync(createArrayIterator([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    throw err;
                }
            });
            assert.ok(false, "Should not get here");
        } catch (e) {
            assert.equal(e, err, "Error should be correct");
        }

        assert.equal(cnt, 2, "2 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);

        cnt = 0;
        values = [];
        err = new Error("Test Error");
        try {
            iterForOfAsync(createRangeIterator(10, 2000, 10), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    throw err;
                }
            });
            assert.ok(false, "Should not get here");
        } catch (e) {
            assert.equal(e, err, "Error should be correct");
        }

        assert.equal(cnt, 2, "No iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
    });

    it("Synchronous with error with throw func", () => {
        let cnt = 0;
        let values: number[] = [];
        let err = new Error("Test Error");
        let current = 0;
        let next = 1;
        let done = false;
        let thrown = false;

        let fibCtx: CreateIteratorContext<number> = {
            n: function() {
                fibCtx.v = current;
                current = next;
                next = fibCtx.v + next;

                // Return not done
                return false;
            },
            r: function(value) {
                done = true;
                return value;
            },
            t: function (value) {
                thrown = true;
                return value;
            }
        };

        try {
            iterForOfAsync(createIterator(fibCtx), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    throw err;
                }
            });
            assert.ok(false, "Should not get here");
        } catch (e) {
            assert.equal(e, err, "Error should be correct");
        }

        assert.equal(cnt, 2, "2 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);
        assert.equal(done, true, "Done should be true, as the return() of the iterator closes it");
        assert.equal(thrown, false, "Thrown should be false, as the throw() of the iterator isn't called");
    });

    it("ASynchronous with error using await", async () => {
        let cnt = 0;
        let values: number[] = [];
        let err = new Error("Test Error");
        try {
            await iterForOfAsync(createArrayIterator([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    throw err;
                }
            });
            assert.ok(false, "Should not get here");
        } catch (e) {
            assert.equal(e, err, "Error should be correct");
        }

        assert.equal(cnt, 2, "2 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);

        cnt = 0;
        values = [];
        err = new Error("Test Error");
        try {
            await iterForOfAsync(createRangeIterator(10, 2000, 10), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    throw err;
                }
            });
            assert.ok(false, "Should not get here");
        } catch (e) {
            assert.equal(e, err, "Error should be correct");
        }

        assert.equal(cnt, 2, "No iterations should have occurred");
        assert.equal(values[0], 10);
        assert.equal(values[1], 20);
    });

    it("ASynchronous with error using doAwait", async () => {
        let cnt = 0;
        let values: number[] = [];
        let err = new Error("Test Error");
        return doAwait(iterForOfAsync(createArrayIterator([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]), (value) => {
            cnt++;
            values.push(value);
            if (cnt == 2) {
                throw err;
            }

            return createTimeoutPromise(10, true);
        }), (res) => {
            assert.ok(false, "Should not get here");
        }, (e) => {
            assert.equal(e, err, "Error should be correct");

            assert.equal(cnt, 2, "2 iterations should have occurred");
            assert.equal(values[0], 0);
            assert.equal(values[1], 1);

            cnt = 0;
            values = [];
            err = new Error("Test Error");
            return doAwait(iterForOfAsync(createRangeIterator(10, 2000, 10), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 2) {
                    throw err;
                }

                return createTimeoutPromise(10, true);
            }), (res) => {
                assert.ok(false, "Should not get here");
            }, (e) => {
                assert.equal(e, err, "Error should be correct");

                assert.equal(cnt, 2, "No iterations should have occurred");
                assert.equal(values[0], 10);
                assert.equal(values[1], 20);
            });
        });
    });

    it("ASynchronous with error using await", async () => {
        let cnt = 0;
        let values: number[] = [];
        let err = new Error("Test Error");
        let current = 0;
        let next = 1;
        let done = false;
        let thrown = false;

        let fibCtx: CreateIteratorContext<number> = {
            n: function() {
                fibCtx.v = current;
                current = next;
                next = fibCtx.v + next;

                // Return not done
                return false;
            },
            r: function(value) {
                done = true;
                return value;
            },
            t: function (value) {
                thrown = true;
                return value;
            }
        };

        try {
            await iterForOfAsync(createIterator(fibCtx), (value) => {
                cnt++;
                values.push(value);
                if (cnt == 6) {
                    throw err;
                }
            });
            assert.ok(false, "Should not get here");
        } catch (e) {
            assert.equal(e, err, "Error should be correct");
        }

        assert.equal(cnt, 6, "6 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);
        assert.equal(values[2], 1);
        assert.equal(values[3], 2);
        assert.equal(values[4], 3);
        assert.equal(values[5], 5);
        assert.equal(done, true, "Done should be true, as the return() of the iterator closes it");
        assert.equal(thrown, false, "Thrown should be false, as the throw() of the iterator isn't called");
    });

    it("ASynchronous with return fn iterator using await", async () => {
        let cnt = 0;
        let values: number[] = [];
        let current = 0;
        let next = 1;
        let done = false;
        let thrown = false;

        let fibCtx: CreateIteratorContext<number> = {
            n: function() {
                fibCtx.v = current;
                current = next;
                next = fibCtx.v + next;

                // Return not done
                return false;
            },
            r: function(value) {
                done = true;
                return value;
            },
            t: function (value) {
                thrown = true;
                return value;
            }
        };

        await iterForOfAsync(createIterator(fibCtx), (value) => {
            cnt++;
            values.push(value);

            if (cnt == 6) {
                return -1;
            }
        });
        assert.equal(cnt, 6, "6 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);
        assert.equal(values[2], 1);
        assert.equal(values[3], 2);
        assert.equal(values[4], 3);
        assert.equal(values[5], 5);
        assert.equal(done, true, "Done should be true");
        assert.equal(thrown, false, "Thrown should be false");
    });

    it("Using an async generator function", async () => {
        let cnt = 0;
        let values: number[] = [];

        await iterForOfAsync((async function* () {
            yield 0;
            yield 1;
            yield 1;
            yield 2;
            yield 3;
            yield 5;
            yield 8;
            yield 13;
        })(), (value) => {
            cnt++;
            values.push(value);

            if (cnt == 6) {
                return -1;
            }
        });

        assert.equal(cnt, 6, "6 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);
        assert.equal(values[2], 1);
        assert.equal(values[3], 2);
        assert.equal(values[4], 3);
        assert.equal(values[5], 5);
    });

    it ("Using an AsyncIterableIterator", async () => {
        let cnt = 0;
        let values: number[] = [];

        await iterForOfAsync({
            [Symbol.asyncIterator]() {
                return {
                    i: 0,
                    next() {
                        return createResolvedPromise({ value: this.i++, done: false });
                    }
                };
            }
        }, (value) => {
            cnt++;
            values.push(value);

            if (cnt == 2) {
                return -1;
            }
        });

        assert.equal(cnt, 2, "2 iterations should have occurred");
        assert.equal(values[0], 0);
        assert.equal(values[1], 1);
    });

    it("waits for a thenable that the next() of the iterator returns, whose then() calls back later, as for await does", async () => {
        let values: number[] = [];

        let result = await iterForOfAsync<number>({
            [Symbol.asyncIterator]() {
                let idx = 0;
                return {
                    next() {
                        let value = idx++;
                        if (value > 10) {
                            throw new Error("next() was called before the thenable that it returned resolved");
                        }

                        return {
                            then: (resolve: (result: IteratorResult<number>) => void) => {
                                setTimeout(() => resolve(value < 3 ? { value: value, done: false } : { value: undefined, done: true }), 1);
                            }
                        };
                    }
                };
            }
        } as any, (value) => {
            values.push(value);
        });

        assert.equal(result, undefined, "Expected the result to be undefined once the iterator is done");
        assert.deepEqual(values, [ 0, 1, 2 ], "Expected the callback to be called with the value of each thenable");
    });

    it("doesn't overflow the stack when the callback returns thenables whose then() calls the callbacks synchronously", async () => {
        let items: number[] = [];
        let calls = 0;
        for (let lp = 0; lp < 5000; lp++) {
            items.push(lp);
        }

        // Each thenable calls back before its then() returns, which returns undefined
        let result = iterForOfAsync(items, () => {
            return {
                then: (resolve: () => void) => {
                    calls++;
                    resolve();
                }
            } as any;
        });

        assert.equal(isPromiseLike(result), true, "Expected a promise, as the callback returns thenables");
        assert.equal(await result, undefined, "Expected the iteration to complete");
        assert.equal(calls, items.length, "Expected every item to be processed");
    });

    it("rejects with the reason of a thenable whose then() doesn't return a promise that the callback returns, after calling the return() of the iterator", async () => {
        let values: number[] = [];
        let events: string[] = [];
        let error = new Error("rejected");
        let ctx: CreateIteratorContext<number> = {
            n: function() {
                ctx.v = values.length;
                return false;
            },
            r: function (value) {
                events.push("return");
                return value;
            },
            t: function (value) {
                events.push("throw");
                return value;
            }
        };

        let result = iterForOfAsync(createIterator(ctx), (value) => {
            values.push(value);
            return {
                then: (resolve: () => void, reject: (reason: any) => void) => {
                    setTimeout(() => value < 2 ? resolve() : reject(error), 1);
                }
            } as any;
        });

        let reason: any = null;
        try {
            await result;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the reason of the thenable");
        assert.deepEqual(values, [ 0, 1, 2 ], "Expected the iteration to stop at the rejected thenable");
        assert.deepEqual(events, [ "return" ], "Expected the return() of the iterator to be called once, and its throw() not to be called");
    });

    it("doesn't call the return() of the iterator while it waits for a promise that the callback returns", async () => {
        let events: string[] = [];
        let items = [ 1, 2, 3 ];
        let ctx: CreateIteratorContext<number> = {
            n: function() {
                if (items.length) {
                    ctx.v = items.shift();
                    return false;
                }

                return true;
            },
            r: function (value) {
                events.push("return");
                return value;
            }
        };

        let result = iterForOfAsync(createIterator(ctx), (value) => {
            events.push("callback " + value);
            return createTimeoutPromise(1, true);
        });

        events.push("iterForOfAsync returned");
        assert.equal(isPromiseLike(result), true, "Expected a promise, as the callback returns a promise");
        assert.equal(await result, undefined, "Expected the iteration to complete");
        assert.deepEqual(events, [ "callback 1", "iterForOfAsync returned", "callback 2", "callback 3" ], "Expected every item to be processed, and return() not to be called, as the iteration completed");
    });

    it("calls the return() of an iterator without throw() once when a promise that the callback returns rejects", async () => {
        let values: number[] = [];
        let returned = 0;
        let error = new Error("rejected");
        let ctx: CreateIteratorContext<number> = {
            n: function() {
                ctx.v = values.length;
                return false;
            },
            r: function (value) {
                returned++;
                return value;
            }
        };

        let result = iterForOfAsync(createIterator(ctx), (value) => {
            values.push(value);
            return value < 2 ? createTimeoutPromise(1, true) : createTimeoutPromise<any>(1, false, error);
        });

        let reason: any = null;
        try {
            await result;
            assert.fail("Expected the promise to be rejected");
        } catch (e) {
            reason = e;
        }

        assert.equal(reason, error, "Expected the reason of the rejected promise");
        assert.deepEqual(values, [ 0, 1, 2 ], "Expected the iteration to stop at the rejected promise");
        assert.equal(returned, 1, "Expected the return() of the iterator to be called once");
    });

    it("doesn't read the then property of the primitive value that stops the iteration, as await doesn't", () => {
        let reads = 0;

        Object.defineProperty(Number.prototype, "then", {
            configurable: true,
            get: function () {
                reads++;
                return undefined;
            }
        });

        try {
            let result = iterForOfAsync([ 1, 2, 3 ], () => -1);

            assert.equal(result, -1, "Expected the value that stopped the iteration, synchronously");
            assert.equal(reads, 0, "Expected the then property of the prototype not to be read");
        } finally {
            delete (Number.prototype as any).then;
        }
    });

    it("returns the primitive value that stops the iteration as it is, even when its prototype has a then() function, as await does", () => {
        let proto: any = Number.prototype;
        let thenCalls = 0;
        let values: number[] = [];

        proto.then = function (resolve: (value: any) => void) {
            thenCalls++;
            resolve("the value of then()");
        };

        try {
            let result = iterForOfAsync([ 1, 2, 3 ], (value) => {
                values.push(value);
                return -1;
            });

            assert.equal(result, -1, "Expected the value that stopped the iteration, synchronously");
            assert.deepEqual(values, [ 1 ], "Expected the iteration to stop");
            assert.equal(thenCalls, 0, "Expected the then() of the prototype not to be called");
        } finally {
            delete proto.then;
        }
    });

    describe("closes the iterator as for await does", () => {
        type IterStep = IteratorResult<number> | Error | (() => any);

        /**
         * Creates an iterator that logs the calls of its functions, which is async unless its steps are functions that return a result
         * @param events - The log to add each call to
         * @param steps - What each call of next() gives: a result, an error that it rejects with, or a function to call
         * @param returnFn - The return() function of the iterator
         */
        function _createIter(events: string[], steps: IterStep[], returnFn: () => any): any {
            let idx = 0;
            let theIter: any = {
                next: () => {
                    let step = steps[idx++];
                    events.push("next");

                    return step instanceof Error ? createRejectedPromise(step) : (isFunction(step) ? step() : createResolvedPromise(step));
                },
                return: function (this: any) {
                    // Logs a call with an argument (also undefined), or without the iterator as this, which a native generator needs
                    events.push("return(" + (arguments.length ? arguments.length + " arguments" : "") + ")" + (this === theIter ? "" : " without the iterator as this"));
                    return returnFn();
                },
                throw: () => {
                    events.push("throw");
                    return createResolvedPromise({ value: undefined, done: true });
                }
            };

            return theIter;
        }

        /**
         * Waits for the iteration to reject, node/iterForOfAsync.test.ts checks that no other promise rejects
         * @param startFn - Starts the iteration
         * @returns The reason that it rejected with
         */
        async function _getReason(startFn: () => any): Promise<any> {
            let result: any;
            let reason: any;
            try {
                result = startFn();
            } catch (e) {
                assert.fail("Expected a rejected promise, but the function threw " + e);
            }

            try {
                await result;
            } catch (e) {
                reason = { e: e };
            }

            assert.ok(reason, "Expected the promise to be rejected");

            return reason.e;
        }

        function _getThrown(startFn: () => any): any {
            let thrown: any;
            try {
                startFn();
            } catch (e) {
                thrown = { e: e };
            }

            assert.ok(thrown, "Expected the error to be thrown synchronously");

            return thrown.e;
        }

        const theValue: IteratorResult<number> = { value: 1, done: false };
        const cbError = new Error("callback failed");
        const iterError = new Error("iterator failed");
        const closeError = new Error("return() failed");
        const closed = () => createResolvedPromise({ value: undefined as any, done: true });
        const failingReturnFns: Array<() => any> = [
            () => {
                throw closeError;
            },
            () => createRejectedPromise(closeError),
            () => createTimeoutPromise(1, false, closeError)
        ];

        it("throws the error of a sync generator that fails, as it is", () => {
            let events: string[] = [];
            let thrown = _getThrown(() => iterForOfAsync((function* () {
                try {
                    yield 1;
                    throw iterError;
                } finally {
                    events.push("finally");
                }
            })(), (value) => {
                events.push("callback " + value);
            }));

            assert.strictEqual(thrown, iterError, "Expected the error of the generator");
            assert.deepEqual(events, [ "callback 1", "finally" ]);
        });

        it("throws the error of a sync callback as it is, after closing a sync generator", () => {
            let events: string[] = [];
            let thrown = _getThrown(() => iterForOfAsync((function* () {
                try {
                    yield 1;
                    events.push("resumed");
                    yield 2;
                } finally {
                    events.push("finally");
                }
            })(), () => {
                throw cbError;
            }));

            assert.strictEqual(thrown, cbError, "Expected the error of the callback");
            assert.deepEqual(events, [ "finally" ]);
        });

        it("throws the error of a sync callback when closing a sync generator fails too", () => {
            let events: string[] = [];
            let thrown = _getThrown(() => iterForOfAsync((function* () {
                try {
                    yield 1;
                } finally {
                    events.push("finally");
                    // eslint-disable-next-line no-unsafe-finally
                    throw closeError;
                }
            })(), () => {
                throw cbError;
            }));

            assert.strictEqual(thrown, cbError, "Expected the error of the callback");
            assert.deepEqual(events, [ "finally" ], "Expected the generator to be closed");
        });

        it("throws the error of closing a sync generator when the callback stops the iteration", () => {
            let thrown = _getThrown(() => iterForOfAsync((function* () {
                try {
                    yield 1;
                } finally {
                    // eslint-disable-next-line no-unsafe-finally
                    throw closeError;
                }
            })(), () => -1));

            assert.strictEqual(thrown, closeError, "Expected the error of the generator");
        });

        it("rejects with the error of an async generator that fails", async () => {
            let events: string[] = [];
            let reason = await _getReason(() => iterForOfAsync((async function* () {
                try {
                    yield 1;
                    throw iterError;
                } finally {
                    events.push("finally");
                }
            })(), (value) => {
                events.push("callback " + value);
            }));

            assert.strictEqual(reason, iterError, "Expected the error of the generator");
            assert.deepEqual(events, [ "callback 1", "finally" ]);
        });

        it("closes an async generator that catches the errors around its yield", async () => {
            let events: string[] = [];
            let create = async function* () {
                try {
                    try {
                        yield 1;
                    } catch (e) {
                        events.push("caught");
                    }

                    yield 2;
                } finally {
                    events.push("finally");
                }
            };

            assert.strictEqual(await _getReason(() => iterForOfAsync(create(), () => {
                throw cbError;
            })), cbError, "Expected the error that the callback throws");
            assert.deepEqual(events, [ "finally" ], "Expected the generator to be closed, without the error being thrown at its yield");

            events = [];
            assert.strictEqual(await _getReason(() => iterForOfAsync(create(), () => {
                return createRejectedPromise(cbError);
            })), cbError, "Expected the reason of the promise that the callback returns");
            assert.deepEqual(events, [ "finally" ], "Expected the generator to be closed, without the error being thrown at its yield");
        });

        it("waits for an async generator to close, before it rejects with the error of the callback", async () => {
            let events: string[] = [];
            let reason = await _getReason(() => iterForOfAsync((async function* () {
                try {
                    yield 1;
                } finally {
                    await createTimeoutPromise(5, true);
                    events.push("finally");
                }
            })(), () => {
                throw cbError;
            }));

            events.push("rejected");
            assert.strictEqual(reason, cbError, "Expected the error of the callback");
            assert.deepEqual(events, [ "finally", "rejected" ]);
        });

        it("waits for an async generator to close, before it resolves when the callback stops the iteration", async () => {
            let events: string[] = [];
            let result = await iterForOfAsync((async function* () {
                try {
                    yield 1;
                } finally {
                    await createTimeoutPromise(5, true);
                    events.push("finally");
                }
            })(), () => -1);

            events.push("resolved");
            assert.equal(result, -1, "Expected the value that stopped the iteration");
            assert.deepEqual(events, [ "finally", "resolved" ]);
        });

        it("calls only return(), once and without an argument, when the callback fails", async () => {
            let callbacks: Array<() => any> = [
                () => {
                    throw cbError;
                },
                () => createRejectedPromise(cbError),
                () => createTimeoutPromise(1, false, cbError)
            ];

            for (let lp = 0; lp < callbacks.length; lp++) {
                let events: string[] = [];

                assert.strictEqual(await _getReason(() => iterForOfAsync(_createIter(events, [ theValue, theValue ], closed), callbacks[lp])), cbError, "Expected the error of callback " + lp);
                assert.deepEqual(events, [ "next", "return()" ], "Unexpected calls for callback " + lp);
            }
        });

        it("calls the return() once, without an argument, when the callback stops the iteration", async () => {
            let events: string[] = [];

            assert.equal(await iterForOfAsync(_createIter(events, [ theValue, theValue ], closed), () => -1), -1);
            assert.deepEqual(events, [ "next", "return()" ]);

            events = [];
            assert.equal(await iterForOfAsync(_createIter(events, [ theValue, theValue ], closed), () => createTimeoutPromise(1, true, -1)), -1);
            assert.deepEqual(events, [ "next", "return()" ]);
        });

        it("rejects with the error of the callback when the return() fails too", async () => {
            for (let lp = 0; lp < failingReturnFns.length; lp++) {
                let events: string[] = [];

                assert.strictEqual(await _getReason(() => iterForOfAsync(_createIter(events, [ theValue ], failingReturnFns[lp]), () => {
                    throw cbError;
                })), cbError, "Expected the error of the callback with return() " + lp);
                assert.deepEqual(events, [ "next", "return()" ], "Unexpected calls with return() " + lp);
            }
        });

        it("rejects with the error of the return() when the callback stops the iteration", async () => {
            for (let lp = 0; lp < failingReturnFns.length; lp++) {
                let events: string[] = [];

                assert.strictEqual(await _getReason(() => iterForOfAsync(_createIter(events, [ theValue ], failingReturnFns[lp]), () => -1)), closeError, "Expected the error of return() " + lp);
                assert.deepEqual(events, [ "next", "return()" ], "Expected return() " + lp + " to be called once");
            }
        });

        it("doesn't close an iterator that fails itself", async () => {
            let steps: { [name: string]: IterStep } = {
                "next() rejects": iterError,
                "next() throws": () => {
                    throw iterError;
                },
                "reading done throws": () => createResolvedPromise({
                    get done(): boolean {
                        throw iterError;
                    },
                    value: 1
                }),
                "reading value throws": () => createResolvedPromise({
                    done: false,
                    get value(): number {
                        throw iterError;
                    }
                })
            };

            let names = objKeys(steps);
            for (let lp = 0; lp < names.length; lp++) {
                let name = names[lp];
                let events: string[] = [];
                let values: number[] = [];

                assert.strictEqual(await _getReason(() => iterForOfAsync(_createIter(events, [ theValue, steps[name] ], closed), (value) => {
                    values.push(value);
                })), iterError, "Expected the error of the iterator when " + name);
                assert.deepEqual(events, [ "next", "next" ], "Expected neither return() nor throw() to be called when " + name);
                assert.deepEqual(values, [ 1 ], "Expected only the first value when " + name);
            }
        });

        it("doesn't close a sync iterator that fails itself", () => {
            let steps: { [name: string]: () => any } = {
                "next() throws": () => {
                    throw iterError;
                },
                "reading done throws": () => ({
                    get done(): boolean {
                        throw iterError;
                    },
                    value: 1
                }),
                "reading value throws": () => ({
                    done: false,
                    get value(): number {
                        throw iterError;
                    }
                })
            };

            let names = objKeys(steps);
            for (let lp = 0; lp < names.length; lp++) {
                let name = names[lp];
                let events: string[] = [];
                let values: number[] = [];

                // The first result is given synchronously, so the callback is called with it before the iterator fails
                assert.strictEqual(_getThrown(() => iterForOfAsync(_createIter(events, [ () => theValue, steps[name] ], closed), (value) => {
                    values.push(value);
                })), iterError, "Expected the error of the iterator when " + name);
                assert.deepEqual(events, [ "next", "next" ], "Expected neither return() nor throw() to be called when " + name);
                assert.deepEqual(values, [ 1 ], "Expected only the first value when " + name);
            }
        });

        it("doesn't close an iterator that completes", async () => {
            let events: string[] = [];

            assert.equal(await iterForOfAsync(_createIter(events, [ theValue, { value: undefined, done: true } ], closed), () => {}), undefined);
            assert.deepEqual(events, [ "next", "next" ]);
        });

        it("rejects with the error of a sync callback when the return() of a sync iterator returns a promise", async () => {
            let events: string[] = [];
            let result = _getReason(() => iterForOfAsync({
                next: () => theValue,
                return: () => createTimeoutPromise(1, true).then(() => {
                    events.push("closed");
                })
            } as any, () => {
                throw cbError;
            }));

            assert.strictEqual(await result, cbError, "Expected the error of the callback");
            assert.deepEqual(events, [ "closed" ], "Expected it to wait for the promise of return()");
        });

        it("returns the value that stops the iteration synchronously, after closing a sync iterator once", () => {
            let events: string[] = [];
            let result = iterForOfAsync(_createIter(events, [ () => theValue ], () => ({ value: undefined, done: true })), () => -1);

            assert.equal(isPromiseLike(result), false, "Expected no promise, as neither the iterator nor the callback returned one");
            assert.equal(result, -1, "Expected the value that stopped the iteration");
            assert.deepEqual(events, [ "next", "return()" ]);
        });

        it("waits for the promise that the return() of a sync iterator returns when a sync callback stops the iteration", async () => {
            let events: string[] = [];
            let result = iterForOfAsync(_createIter(events, [ () => theValue ], () => createTimeoutPromise(1, true).then(() => {
                events.push("closed");
            })), () => -1);

            assert.equal(isPromiseLike(result), true, "Expected a promise, as the return() of the iterator returns one");
            assert.equal(await result, -1, "Expected the value that stopped the iteration");
            assert.deepEqual(events, [ "next", "return()", "closed" ], "Expected it to wait for the promise of return()");

            events = [];
            assert.strictEqual(await _getReason(() => iterForOfAsync(_createIter(events, [ () => theValue ], () => createTimeoutPromise(1, false, closeError)), () => -1)), closeError, "Expected the reason of the promise of return()");
            assert.deepEqual(events, [ "next", "return()" ]);
        });

        it("reads the return property once, and only uses an error from reading it when the callback stops the iteration", () => {
            let reads = 0;
            let theIter: any = {
                next: () => theValue,
                get return(): any {
                    reads++;
                    throw closeError;
                }
            };

            assert.strictEqual(_getThrown(() => iterForOfAsync(theIter, () => {
                throw cbError;
            })), cbError, "Expected the error of the callback");
            assert.equal(reads, 1, "Expected the return property to be read once when the callback fails");

            reads = 0;
            assert.strictEqual(_getThrown(() => iterForOfAsync(theIter, () => -1)), closeError, "Expected the error from reading the return property");
            assert.equal(reads, 1, "Expected the return property to be read once when the callback stops the iteration");
        });
    });
});
