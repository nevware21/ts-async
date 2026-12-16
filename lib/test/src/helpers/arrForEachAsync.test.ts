/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2023 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEachAsync } from "../../../src/helpers/arrForEachAsync";
import { arrSlice } from "@nevware21/ts-utils";
import { isPromiseLike } from "@nevware21/ts-utils";
import { createTimeoutPromise } from "../../../src/promise/timeoutPromise";
import { doAwait } from "../../../src/promise/await";

describe("Validate forEachAsync", () => {
    it ("null array", () => {
        let result = arrForEachAsync(null as any, (value, index) => {
            assert.fail("Should not be called");
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");
    });

    it ("undefined array", () => {
        let result = arrForEachAsync(undefined as any, (value, index) => {
            assert.fail("Should not be called");
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");
    });

    it ("empty array", () => {
        let result = arrForEachAsync([], (value, index) => {
            assert.fail("Should not be called");
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");
    });

    it("Synchronous example", () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = arrForEachAsync(items, (value, index) => {
            copyItems.push(value);
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, undefined, "The forEach loop was not canceled");

        assert.equal(copyItems.length, items.length, "The forEach loop did not iterate over all items");
        assert.deepEqual(copyItems, items);
    });

    it("Synchronous example", () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = arrForEachAsync(items, (value, index) => {
            copyItems.push(value);
            if (index === 5) {
                return -1; // Stop the iteration
            }
        });

        assert.equal(isPromiseLike(result), false, "The forEach loop did not return a promise");
        assert.equal(result, -1, "The forEach loop was canceled");
        
        assert.equal(copyItems.length, 6, "The forEach loop did not iterate over all items");
        assert.deepEqual(copyItems, arrSlice(items, 0, 6));
    });

    it("Asynchronous example using doAwait", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = arrForEachAsync(items, (value, index) => {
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

    it("Asynchronous example using doAwait stopping the iteration", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = arrForEachAsync(items, (value, index) => {
            copyItems.push(value);
            if (index === 5) {
                return -1; // Stop the iteration
            }

            return createTimeoutPromise(10, true);
        });

        assert.equal(isPromiseLike(result), true, "The forEach loop did not return a promise");
        return doAwait(result, (res) => {
            assert.equal(res, -1, "The forEach loop was not canceled");

            assert.equal(copyItems.length, 6, "The forEach loop did not iterate over all items");
            assert.deepEqual(copyItems, arrSlice(items, 0, 6));
        });

    });

    it("Asynchronous example using await", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = arrForEachAsync(items, (value, index) => {
            copyItems.push(value);
            return createTimeoutPromise(10, true);
        });

        assert.equal(isPromiseLike(result), true, "The forEach loop did not return a promise");
        let res = await result;

        assert.equal(res, undefined, "The forEach loop was not canceled");

        assert.equal(copyItems.length, items.length, "The forEach loop did not iterate over all items");
        assert.deepEqual(copyItems, items);
    });

    it("Asynchronous example using await and stopping iteration", async () => {
        const items = ["item1", "item2", "item3", "item4", "item5", "item6", "item7", "item8", "item9", "item10"];
        const copyItems: Array<string> = [];
        
        let result = arrForEachAsync(items, (value, index) => {
            copyItems.push(value);
            if (index === 5) {
                return -1; // Stop the iteration
            }

            return createTimeoutPromise(10, true);
        });

        assert.equal(isPromiseLike(result), true, "The forEach loop did not return a promise");
        let res = await result;
        
        assert.equal(res, -1, "The forEach loop was not canceled");

        assert.equal(copyItems.length, 6, "The forEach loop did not iterate over all items");
        assert.deepEqual(copyItems, arrSlice(items, 0, 6));
    });

    it("calls a callback that has its own call property without using it", () => {
        const items = ["item1", "item2", "item3"];
        const thisArg = {};
        let copyItems: Array<string> = [];
        let expectedThis: any;
        let callbackFn: any = function (this: any, value: string, index: number, array: string[]) {
            assert.equal(this, expectedThis, "Expected the callback to be called with the thisArg, or the array without one");
            assert.equal(array, items, "Expected the callback to be passed the array");
            copyItems.push(value);
        };

        // e.g. a function with a static member named call, which Array.prototype.forEach doesn't use
        callbackFn.call = function () {
            throw new Error("The call property of the callback was used");
        };

        expectedThis = items;
        assert.equal(arrForEachAsync(items, callbackFn), undefined, "The forEach loop was not canceled");
        assert.deepEqual(copyItems, items);

        copyItems = [];
        expectedThis = thisArg;
        assert.equal(arrForEachAsync(items, callbackFn, thisArg), undefined, "The forEach loop was not canceled");
        assert.deepEqual(copyItems, items);
    });
});
