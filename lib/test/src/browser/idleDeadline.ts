/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { setDefaultIdlePromiseTimeout } from "../../../src/promise/idlePromise";

// Give the idle promises that are created without a timeout a deadline in every browser test. Without one the browser
// can delay their requestIdleCallback() callbacks for as long as it isn't idle, and a headless Chrome sometimes stops
// running them during a test run, so each test that waits for an idle promise then times out. The setDefaultIdleTimeout()
// of ts-utils doesn't set this deadline, as it is only used on a runtime without requestIdleCallback
beforeEach(() => {
    setDefaultIdlePromiseTimeout(100);
});
