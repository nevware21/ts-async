/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2024 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { createIdleAllPromise, createIdleAllSettledPromise, createIdleAnyPromise, createIdlePromise, createIdleRacePromise, setDefaultIdlePromiseTimeout } from "../../../src/promise/idlePromise";
import { getGlobal, setBypassLazyCache } from "@nevware21/ts-utils";
import { setPromiseDebugState } from "../../../src/promise/debug";
import { createAllPromise, createAnyPromise, createRacePromise, setCreatePromiseImpl } from "../../../src/promise/promise";

describe("createIdlePromise", () => {
    beforeEach(() => {
        setDefaultIdlePromiseTimeout();
        setBypassLazyCache(true);
    });

    afterEach(() => {
        setBypassLazyCache(false);
    });

    it("should create a new idle promise with timeout from parameter", async () => {
        let orgRequestIdleCallback: any = (getGlobal() as any).requestIdleCallback;
        if (orgRequestIdleCallback) {
            try {
                let theOptions: any;
                (getGlobal() as any).requestIdleCallback = (callback: any, options: any) => {
                    theOptions = options;
                    orgRequestIdleCallback(callback, options);
                };
                
                await createIdlePromise((resolve, reject) => {
                    resolve(void 0);
                }, 100).then(() => {
                    assert.isTrue(theOptions.timeout === 100);
                });

                await createIdlePromise((resolve, reject) => {
                    resolve(void 0);
                }, 50).then(() => {
                    assert.isTrue(theOptions.timeout === 50);
                });
            } finally {
                (getGlobal() as any).requestIdleCallback = orgRequestIdleCallback;
            }
        } else {
            assert.ok(true, "Test skipped, requestIdleCallback not supported");
        }
    });

    it("should create a new idle promise with timeout from default", async () => {
        let orgRequestIdleCallback: any = (getGlobal() as any).requestIdleCallback;
        if (orgRequestIdleCallback) {
            try {
                let theOptions: any;
                (getGlobal() as any).requestIdleCallback = (callback: any, options: any) => {
                    theOptions = options;
                    orgRequestIdleCallback(callback, options);
                };

                setDefaultIdlePromiseTimeout(99);
                await createIdlePromise((resolve, reject) => {
                    resolve(void 0);
                }).then(() => {
                    assert.isTrue(theOptions.timeout === 99);
                });

                setDefaultIdlePromiseTimeout(50);
                await createIdlePromise((resolve, reject) => {
                    resolve(void 0);
                }).then(() => {
                    assert.isTrue(theOptions.timeout === 50);
                });
            } finally {
                (getGlobal() as any).requestIdleCallback = orgRequestIdleCallback;
            }
        } else {
            assert.ok(true, "Test skipped, requestIdleCallback not supported");
        }
    });

    it("Check toString with no debug state", () => {
        setPromiseDebugState(false);
        let idlePromise = createIdlePromise((resolve, reject) => {
            resolve(void 0);
        });

        assert.isTrue(idlePromise.toString().startsWith("IPromise "), idlePromise.toString());
        assert.isTrue(idlePromise.toString().includes(" resolved"), idlePromise.toString());

        idlePromise = createIdlePromise((resolve, reject) => {
            reject(void 0);
        });
        
        idlePromise.catch(() => {
            // ignore (unhandled promise rejection)
        });

        assert.isTrue(idlePromise.toString().startsWith("IPromise "), idlePromise.toString());
        assert.isTrue(idlePromise.toString().includes(" rejected"), idlePromise.toString());

        idlePromise = createIdlePromise((resolve, reject) => {
        });

        assert.isTrue(idlePromise.toString().startsWith("IPromise "), idlePromise.toString());
        assert.isTrue(idlePromise.toString().includes(" pending"), idlePromise.toString());
    });

    it("Check toString with debug state", () => {
        setPromiseDebugState(true);
        let idlePromise = createIdlePromise((resolve, reject) => {
            resolve(void 0);
        });

        assert.isTrue(idlePromise.toString().startsWith("IPromise["), idlePromise.toString());
        assert.isTrue(idlePromise.toString().includes(" resolved"), idlePromise.toString());

        idlePromise = createIdlePromise((resolve, reject) => {
            reject(void 0);
        });

        idlePromise.catch(() => {
            // ignore (unhandled promise rejection)
        });

        assert.isTrue(idlePromise.toString().startsWith("IPromise["), idlePromise.toString());
        assert.isTrue(idlePromise.toString().includes(" rejected"), idlePromise.toString());

        idlePromise = createIdlePromise((resolve, reject) => {
        });

        assert.isTrue(idlePromise.toString().startsWith("IPromise["), idlePromise.toString());
        assert.isTrue(idlePromise.toString().includes(" pending"), idlePromise.toString());

        // return "IPromise" + (_promiseDebugEnabled ? "[" + _id + (!isUndefined(_parentId) ? (":" + _parentId) : "") + "]" : "") + " " + _strState() + (_hasResolved ? (" - " + dumpFnObj(_settledValue)) : "");

    });

    /**
     * Creates a thenable that settles at once, and a native promise that settles later
     * @param isRejected - Whether the items are rejected
     * @param isNested - Whether the thenable resolves with another thenable, which then settles at once
     */
    function _createItems(isRejected: boolean, isNested: boolean): any[] {
        let thenable: any = {
            then: (resolve: any, reject: any) => {
                (isRejected ? reject : resolve)("thenable");
            }
        };

        return [
            isNested ? { then: (resolve: any) => resolve(thenable) } : thenable,
            new Promise<any>((resolve, reject) => {
                setTimeout(() => (isRejected ? reject : resolve)("later"), 20);
            })
        ];
    }

    async function _checkFirstResult(all: (input: any) => PromiseLike<any>, race: (input: any) => PromiseLike<any>, any: (input: any) => PromiseLike<any>) {
        // Start (and follow) all of them before waiting, as each takes until the runtime is idle
        let results: { [desc: string]: PromiseLike<any> } = {};
        for (let isNested of [ false, true ]) {
            let desc = isNested ? " with a nested thenable" : "";
            results["race" + desc] = Promise.resolve(race(_createItems(false, isNested)));
            results["any" + desc] = Promise.resolve(any(_createItems(false, isNested)));
            results["all" + desc] = Promise.resolve(all(_createItems(true, isNested))).then(null, (reason) => reason);
        }

        for (let desc in results) {
            assert.equal(await results[desc], "thenable", "Expected the first result for " + desc);
        }
    }

    /**
     * Runs the test with a stand-in for the idle callback, which Node doesn't have
     * @param idleDelay - The time until the runtime is idle, or null to run it without the idle callback functions
     * @param timeouts - The timeout of each request is added to this array
     * @param theTest - The test to run
     */
    async function _withIdleCallback(idleDelay: number | null, timeouts: any[], theTest: () => Promise<void>) {
        let globalObj: any = getGlobal();
        let names = [ "requestIdleCallback", "cancelIdleCallback" ];
        let orgDescs = names.map((name) => Object.getOwnPropertyDescriptor(globalObj, name));

        Object.defineProperty(globalObj, "requestIdleCallback", {
            value: idleDelay === null ? undefined : (callback: any, options: any) => {
                timeouts.push(options && options.timeout);
                return setTimeout(() => {
                    callback({
                        didTimeout: false,
                        timeRemaining: () => 50
                    });
                }, idleDelay);
            },
            configurable: true,
            writable: true
        });
        Object.defineProperty(globalObj, "cancelIdleCallback", {
            value: idleDelay === null ? undefined : (id: any) => {
                clearTimeout(id);
            },
            configurable: true,
            writable: true
        });

        try {
            await theTest();
        } finally {
            names.forEach((name, idx) => {
                if (orgDescs[idx]) {
                    Object.defineProperty(globalObj, name, orgDescs[idx]);
                } else {
                    delete globalObj[name];
                }
            });
        }
    }

    it("the all, allSettled, race and any helpers should use the timeout from parameter", async () => {
        let timeouts: any[] = [];

        await _withIdleCallback(0, timeouts, async () => {
            let helpers: { [name: string]: (input: any, timeout?: number) => PromiseLike<any> } = {
                createIdleAllPromise: createIdleAllPromise,
                createIdleAllSettledPromise: createIdleAllSettledPromise,
                createIdleRacePromise: createIdleRacePromise,
                createIdleAnyPromise: createIdleAnyPromise
            };

            for (let name in helpers) {
                timeouts.length = 0;
                await helpers[name]([ 1 ], 75);
                assert.ok(timeouts.length > 0, "Expected " + name + " to request an idle callback");
                for (let lp = 0; lp < timeouts.length; lp++) {
                    assert.equal(timeouts[lp], 75, "Expected " + name + " to request the idle callback with its timeout");
                }
            }
        });
    });

    it("the all, race and any helpers should use the result of a thenable while the runtime isn't idle", async () => {
        // The later item settles before the runtime is idle
        await _withIdleCallback(60, [], () => _checkFirstResult(createIdleAllPromise, createIdleRacePromise, createIdleAnyPromise));
    });

    it("the default helpers should use the result of a thenable first with createIdlePromise", async () => {
        setCreatePromiseImpl(createIdlePromise);
        try {
            // The later item settles before the runtime is idle
            await _withIdleCallback(60, [], () => _checkFirstResult(createAllPromise, createRacePromise, createAnyPromise));

            // Without requestIdleCallback the idle promises are processed after the default idle timeout (100ms)
            await _withIdleCallback(null, [], () => _checkFirstResult(createAllPromise, createRacePromise, createAnyPromise));
        } finally {
            setCreatePromiseImpl(null as any);
        }
    });

    it("the all, allSettled, race and any helpers should not wait for the runtime to be idle to follow a thenable", async function () {
        // Each helper is awaited in turn and each waits for the stand-in idle callback, which takes longer on a heavily
        // loaded machine or CI runner
        this.timeout(10000);

        let timeouts: any[] = [];
        let helpers: { [name: string]: (input: any) => PromiseLike<any> } = {
            createIdleAllPromise: createIdleAllPromise,
            createIdleAllSettledPromise: createIdleAllSettledPromise,
            createIdleRacePromise: createIdleRacePromise,
            createIdleAnyPromise: createIdleAnyPromise
        };

        await _withIdleCallback(0, timeouts, async () => {
            for (let name in helpers) {
                timeouts.length = 0;
                await helpers[name]([ "value" ]);
                let expected = timeouts.length;

                for (let isNested of [ false, true ]) {
                    timeouts.length = 0;
                    await helpers[name]([ _createItems(false, isNested)[0] ]);
                    assert.equal(timeouts.length, expected, "Expected " + name + " to request as many idle callbacks as for a value");
                }
            }
        });
    });
});