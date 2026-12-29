/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import * as sinon from "sinon";
import { assert } from "@nevware21/tripwire";
import { setBypassLazyCache } from "@nevware21/ts-utils";
import * as sharedCopy from "../../../src/promise/itemProcessor";

// The other tests share one copy of the module and call setDisableFakeTimersDetection(), so only a new copy
// still has the initial value
describe("Validate the initial value of the fake timer detection", () => {
    let clock: sinon.SinonFakeTimers;

    beforeEach(() => {
        // Disable lazy caching, so the current (fake or real) functions are used
        setBypassLazyCache(true);

        // The microtasks are real, so only the detection can make a callback wait for the clock
        clock = sinon.useFakeTimers({ toFake: [ "setTimeout", "clearTimeout" ] });
    });

    afterEach(() => {
        clock.restore();

        // Re-Enable lazy caching
        setBypassLazyCache(false);
    });

    function _loadNewCopy(): typeof sharedCopy {
        let modulePath = require.resolve("../../../src/promise/itemProcessor");
        let cached = require.cache[modulePath];

        delete require.cache[modulePath];
        try {
            // eslint-disable-next-line @typescript-eslint/no-var-requires
            let newCopy = require("../../../src/promise/itemProcessor");
            assert.notEqual(newCopy.timeoutItemProcessor, sharedCopy.timeoutItemProcessor, "Expecting a new copy of the module");

            return newCopy;
        } finally {
            require.cache[modulePath] = cached;
        }
    }

    it("is disabled, so a callback doesn't wait for the clock", async () => {
        let called = false;

        _loadNewCopy().timeoutItemProcessor()([ () => {
            called = true;
        } ]);

        assert.equal(called, false, "Expecting the callback not to run synchronously");
        await Promise.resolve();
        assert.equal(called, true, "Expecting the callback to run from a real microtask");
    });

    it("can be enabled, so a callback waits for the clock", async () => {
        let called = false;
        let newCopy = _loadNewCopy();

        newCopy.setDisableFakeTimersDetection(false);
        newCopy.timeoutItemProcessor()([ () => {
            called = true;
        } ]);

        await Promise.resolve();
        assert.equal(called, false, "Expecting the callback to wait for the clock");
        clock.tick(0);
        assert.equal(called, true, "Expecting the callback to run when the clock is ticked");
    });
});
