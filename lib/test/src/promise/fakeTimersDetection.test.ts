/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import * as sinon from "sinon";
import { assert } from "@nevware21/tripwire";
import { getGlobal, objHasOwn, setBypassLazyCache } from "@nevware21/ts-utils";
import { IPromise } from "../../../src/interfaces/IPromise";
import { createAsyncPromise } from "../../../src/promise/asyncPromise";
import { createSyncResolvedPromise } from "../../../src/promise/syncPromise";
import { setDisableFakeTimersDetection, setMaxSyncPromiseChainDepth } from "../../../src/promise/itemProcessor";

describe("Validate setDisableFakeTimersDetection()", () => {
    let clock: sinon.SinonFakeTimers | null;

    beforeEach(() => {
        // Disable lazy caching, so the current (fake or real) functions are used
        setBypassLazyCache(true);

        // Force the synchronous chain guard to trip quickly so a deferred "hop" is always needed
        setMaxSyncPromiseChainDepth(3);
        clock = null;
    });

    afterEach(() => {
        setMaxSyncPromiseChainDepth();
        setDisableFakeTimersDetection();

        if (clock) {
            clock.restore();
            clock = null;
        }

        // Re-Enable lazy caching
        setBypassLazyCache(false);
    });

    // Only fakes the timeouts, as Sinon before v19 does by default for the functions which are used here, so the
    // microtasks are real and only the detection can make a callback wait for the clock
    function _useFakeTimeouts() {
        return sinon.useFakeTimers({ toFake: [ "setTimeout", "clearTimeout" ] });
    }

    // Also fakes queueMicrotask, or skips the test in a web worker, where Sinon can't fake it: unlike setTimeout, it
    // only fakes it when it is a property of the global object itself, which inherits it there
    function _useFakeMicrotasks(test: Mocha.Context) {
        if (!objHasOwn(getGlobal(), "queueMicrotask")) {
            test.skip();
        }

        return sinon.useFakeTimers({ toFake: [ "setTimeout", "clearTimeout", "queueMicrotask" ] });
    }

    // Same "recursive thenable" pattern used by syncChainDepth.test.ts -- each link resolves via
    // a new chained (already resolved) sync promise, which will trip the guard once deep enough.
    function _recursiveChain(value: number, remaining: number, log: number[]): IPromise<number> {
        return createSyncResolvedPromise(value).then((v) => {
            log.push(v);
            if (remaining <= 0) {
                return v;
            }

            return _recursiveChain(v + 1, remaining - 1, log);
        });
    }

    // Expects the callbacks to run from real microtasks, so without ticking the clock
    async function _checkMicrotasks(message: string) {
        assert.ok((setTimeout as any).clock, "Expecting the fake timers to be active");

        let log: number[] = [];
        let result = await _recursiveChain(0, 20, log);

        assert.equal(result, 20, "Expecting the final value to be the last resolved value - " + message);
        assert.equal(log.length, 21, "Expecting every link in the chain to have run - " + message);
        assert.equal(await createAsyncPromise<number>((resolve) => resolve(42)), 42, "Expecting the async promise to resolve - " + message);
    }

    // Expects the callbacks to wait for the fake clock, from a 0ms timeout or a faked microtask
    async function _checkTimeouts(theClock: sinon.SinonFakeTimers, message: string) {
        let log: number[] = [];
        let asyncValue: number | null = null;
        let promise = _recursiveChain(0, 20, log) as IPromise<number>;
        createAsyncPromise<number>((resolve) => resolve(42)).then((value) => {
            asyncValue = value;
        });

        // Draining real microtasks should NOT progress the chain -- the deferred continuation
        // was scheduled via the (fake) setTimeout or queueMicrotask, which only runs it once the clock is ticked.
        await Promise.resolve();
        await Promise.resolve();
        // The chain is still waiting, either "pending" or "resolving" (following the next link in the chain)
        assert.oneOf(promise.state, ["pending", "resolving"], "Expecting the chain to still be waiting on the fake timer - " + message);
        assert.equal(asyncValue, null, "Expecting the async promise to still be waiting on the fake timer - " + message);

        // Drain every (possibly repeatedly re-scheduled) fake hop
        theClock.runAll();

        assert.equal(promise.state, "resolved", "Expecting the chain to resolve once the fake timer has ticked - " + message);
        assert.equal(log.length, 21, "Expecting every link in the chain to have run - " + message);
        assert.equal(asyncValue, 42, "Expecting the async promise to resolve once the fake timer has ticked - " + message);
    }

    it("defers via a microtask by default, also when fake timers are active", async () => {
        clock = _useFakeTimeouts();

        await _checkMicrotasks("never called");
    });

    it("runs the callbacks when the clock is ticked by default, when queueMicrotask is also faked", async function () {
        clock = _useFakeMicrotasks(this);

        await _checkTimeouts(clock, "faked microtask");
    });

    it("runs a whole chain with one tick by default, each callback only waits for its own timeout with the detection", function () {
        clock = _useFakeMicrotasks(this);

        function _startChain() {
            let steps: number[] = [];
            let nextStep = (value: number) => {
                steps.push(value);
                return value + 1;
            };

            createAsyncPromise<number>((resolve) => resolve(1)).then(nextStep).then(nextStep).then(nextStep);

            return steps;
        }

        let steps = _startChain();
        assert.deepEqual(steps, [], "Expecting no callback to run before the clock is ticked");
        clock.tick(0);
        assert.deepEqual(steps, [ 1, 2, 3 ], "Expecting one tick to run every callback");

        setDisableFakeTimersDetection(false);
        steps = _startChain();
        clock.tick(0);
        assert.deepEqual(steps, [ 1 ], "Expecting the tick to only run the first callback when the detection is enabled");
        clock.runAll();
        assert.deepEqual(steps, [ 1, 2, 3 ], "Expecting every callback to run once each timeout has elapsed");
    });

    it("uses the real queueMicrotask again once the clock is restored and the lazy cache is enabled", async function () {
        clock = _useFakeMicrotasks(this);

        let values: number[] = [];
        let addValue = (value: number) => {
            values.push(value);
        };

        createAsyncPromise<number>((resolve) => resolve(1)).then(addValue);
        clock.tick(0);
        assert.deepEqual(values, [ 1 ], "Expecting the tick to run the callback from the faked microtask");

        // As a test does when it ends, without anything reading the real function while the bypass is still on
        clock.restore();
        clock = null;
        setBypassLazyCache(false);

        createAsyncPromise<number>((resolve) => resolve(2)).then(addValue);
        await Promise.resolve();
        await Promise.resolve();
        assert.deepEqual(values, [ 1, 2 ], "Expecting the later callback to run from a real microtask");
    });

    it("defers via a fake 0ms timeout (requiring an explicit clock tick) when the detection is enabled", async () => {
        clock = _useFakeTimeouts();
        setDisableFakeTimersDetection(false);

        await _checkTimeouts(clock, "enabled");
    });

    it("defers via a microtask when the detection is enabled without fake timers", async () => {
        setDisableFakeTimersDetection(false);

        let resolved = false;
        createAsyncPromise<void>((resolve) => resolve()).then(() => {
            resolved = true;
        });

        assert.equal(resolved, false, "Expecting the callback not to run synchronously");
        await Promise.resolve();
        assert.equal(resolved, true, "Expecting the callback to run in the next microtask");
    });

    it("always defers via a microtask when the detection is disabled", async () => {
        clock = _useFakeTimeouts();
        setDisableFakeTimersDetection(false);
        setDisableFakeTimersDetection(true);

        await _checkMicrotasks("disabled");
    });

    it("restores the default (detection disabled) when called with undefined", async () => {
        clock = _useFakeTimeouts();
        setDisableFakeTimersDetection(false);
        setDisableFakeTimersDetection();

        await _checkMicrotasks("no argument");

        setDisableFakeTimersDetection(false);
        setDisableFakeTimersDetection(undefined);

        await _checkMicrotasks("undefined");
    });

    it("treats any other truthy/falsy value the same as true/false", async () => {
        clock = _useFakeTimeouts();

        setDisableFakeTimersDetection(0 as any);
        await _checkTimeouts(clock, "0");

        setDisableFakeTimersDetection(1 as any);
        await _checkMicrotasks("1");

        setDisableFakeTimersDetection(null as any);
        await _checkTimeouts(clock, "null");
    });
});
