/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import * as sinon from "sinon";
import { assert } from "@nevware21/tripwire";
import { getGlobal, isNode, objDefineProp, objGetOwnPropertyDescriptor } from "@nevware21/ts-utils";
import { createAsyncPromise } from "../../../src/promise/asyncPromise";

describe("Validate the unhandledRejection event of Node", () => {
    it("is emitted with the process of isNode(), also when the global process was removed after it", () => {
        let theProcess = process;
        let processDesc = objGetOwnPropertyDescriptor(getGlobal(), "process");

        // ts-utils keeps this result and the process that it used
        assert.equal(isNode(), true, "Expecting to run in Node");

        // Runs the event's timeout within this test, as mocha needs the global process
        let clock = sinon.useFakeTimers({ toFake: [ "setTimeout", "clearTimeout" ] });

        // Replaces emit() so mocha's own listener, which needs the global process that this test removes, is not called
        let emit = sinon.stub(theProcess, "emit");
        let promise: any;
        try {
            promise = createAsyncPromise((resolve, reject) => reject("rejected"));

            delete (getGlobal() as any).process;
            clock.tick(100);
        } finally {
            objDefineProp(getGlobal(), "process", processDesc);
            emit.restore();
            clock.restore();
        }

        assert.equal(process, theProcess, "Expecting the global process to be restored");
        assert.equal(emit.callCount, 1, "Expecting one event");
        assert.deepEqual(emit.firstCall.args.slice(0, 2) as any[], [ "unhandledRejection", "rejected" ], "Expecting the name of the event and the reason");
        assert.equal((emit.firstCall.args as any[])[2], promise, "Expecting the rejected promise");
    });
});
