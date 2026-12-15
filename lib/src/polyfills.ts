/// <reference lib="es2018" />
/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { createAsyncAllPromise, createAsyncAllSettledPromise, createAsyncRejectedPromise, createAsyncResolvedPromise } from "./promise/asyncPromise";
import { getGlobal, objForEachKey, setMicroTaskFallbackOptions } from "@nevware21/ts-utils";
import { PolyPromise } from "./polyfills/promise";
import { STR_PROMISE } from "./internal/constants";

(function () {
    const promisePolyfills = {
        "all": createAsyncAllPromise,
        "resolve": createAsyncResolvedPromise,
        "reject": createAsyncRejectedPromise,
        "allSettled": createAsyncAllSettledPromise
    };

    // Read and set the Promise class through the global object: a runtime without a Promise class (e.g. an ES5
    // runtime) has no "Promise" binding, so reading or assigning the name would throw a ReferenceError. Without a
    // global object (no globalThis, self, window or global) the class can only be read through its name
    let gbl: any = getGlobal();
    let PromiseClass = gbl ? gbl[STR_PROMISE] : (typeof Promise !== "undefined" ? Promise : null);
    if (!PromiseClass || !PromiseClass.resolve) {
        // Without queueMicrotask, scheduleMicrotask() schedules with the resolve() of the global Promise class, which is
        // now the one added below, whose promises schedule their own chained operations with scheduleMicrotask(), so
        // neither would ever run: schedule them with a timer instead
        setMicroTaskFallbackOptions({ useTimeout: true });
    }

    if (!PromiseClass) {
        // Without a global object the class can't be installed, so this throws a TypeError
        gbl[STR_PROMISE] = PolyPromise;
    } else {
        // Add Object polyfills
        objForEachKey(promisePolyfills, (key, value) => {
            if (!PromiseClass[key]) {
                PromiseClass[key] = value;
            }
        });
    }
})();
