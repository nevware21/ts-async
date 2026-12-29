/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { arrForEach } from "@nevware21/ts-utils";
import { iterForOfAsync } from "../../../src/helpers/iterForOfAsync";
import { createRejectedPromise } from "../../../src/promise/promise";
import { createTimeoutPromise } from "../../../src/promise/timeoutPromise";

const UNHANDLED = "unhandledRejection";

describe("Validate that iterForOfAsync leaves no unhandled rejection, which ends a Node process by default", () => {
    let listeners: any[];
    let unhandled: any[];

    beforeEach(() => {
        // Replaces the listener of mocha, which doesn't fail the test
        unhandled = [];
        listeners = process.listeners(UNHANDLED);
        process.removeAllListeners(UNHANDLED);
        process.on(UNHANDLED, (reason: any) => {
            unhandled.push(reason);
        });
    });

    afterEach(() => {
        process.removeAllListeners(UNHANDLED);
        arrForEach(listeners, (listener) => {
            process.on(UNHANDLED, listener);
        });
    });

    async function _checkRejects(iter: any, callbackFn: () => any, expected: any) {
        let reason: any;
        try {
            await iterForOfAsync(iter, callbackFn);
        } catch (e) {
            reason = e;
        }

        // Node emits the event once the pending promise callbacks have run, the library after a timeout
        await createTimeoutPromise(50, true);

        assert.strictEqual(reason, expected, "Expected the original error");
        assert.deepEqual(unhandled, [], "Expected no other promise to be rejected");
    }

    async function* _generator(events: string[], iterError?: any, closeError?: any) {
        try {
            yield 1;
            if (iterError) {
                throw iterError;
            }

            yield 2;
        } finally {
            events.push("finally");
            if (closeError) {
                // eslint-disable-next-line no-unsafe-finally
                throw closeError;
            }
        }
    }

    // Unlike a generator, this iterator has no throw() function
    function _createIter(isAsync: boolean, returnFn: () => any): any {
        let theResult = { value: 1, done: false };

        return {
            next: () => isAsync ? Promise.resolve(theResult) : theResult,
            return: returnFn
        };
    }

    it("when an async generator fails", async () => {
        let events: string[] = [];
        let error = new Error("read failed");

        await _checkRejects(_generator(events, error), () => {}, error);
        assert.deepEqual(events, [ "finally" ]);
    });

    it("when the callback fails while looping over an async generator", async () => {
        let events: string[] = [];
        let error = new Error("callback failed");

        await _checkRejects(_generator(events), () => {
            throw error;
        }, error);
        await _checkRejects(_generator(events), () => createRejectedPromise(error), error);
        assert.deepEqual(events, [ "finally", "finally" ]);
    });

    it("when closing the async generator fails too", async () => {
        let events: string[] = [];
        let error = new Error("callback failed");

        await _checkRejects(_generator(events, null, new Error("closing failed")), () => {
            throw error;
        }, error);
        assert.deepEqual(events, [ "finally" ]);
    });

    it("when the callback stops the iteration and closing the async generator fails", async () => {
        let events: string[] = [];
        let error = new Error("closing failed");

        await _checkRejects(_generator(events, null, error), () => -1, error);
        assert.deepEqual(events, [ "finally" ]);
    });

    it("when the promise that the return() of an iterator returns rejects", async () => {
        let cbError = new Error("callback failed");
        let closeError = new Error("closing failed");
        let returned = 0;
        let returnFn = () => {
            returned++;
            return Promise.reject(closeError);
        };

        for (let lp = 0; lp < 2; lp++) {
            let isAsync = lp === 1;

            await _checkRejects(_createIter(isAsync, returnFn), () => {
                throw cbError;
            }, cbError);
            await _checkRejects(_createIter(isAsync, returnFn), () => createRejectedPromise(cbError), cbError);
            await _checkRejects(_createIter(isAsync, returnFn), () => -1, closeError);
        }

        assert.equal(returned, 6, "Expected the return() to be called once for each iteration");
    });
});
