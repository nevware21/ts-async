
<h1 align="center">@nevware21/ts-async</h1>
<h2 align="center">Promise support implementations and helpers for TypeScriptbuilt for minification</h2>

![GitHub Workflow Status (main)](https://img.shields.io/github/actions/workflow/status/nevware21/ts-async/ci.yml?branch=main)
[![codecov](https://codecov.io/gh/nevware21/ts-async/branch/main/graph/badge.svg?token=KA05820FMO)](https://codecov.io/gh/nevware21/ts-async)
[![npm version](https://badge.fury.io/js/%40nevware21%2Fts-async.svg)](https://badge.fury.io/js/%40nevware21%2Fts-async)
[![downloads](https://img.shields.io/npm/dt/%40nevware21/ts-async.svg)](https://www.npmjs.com/package/%40nevware21/ts-async)
[![downloads](https://img.shields.io/npm/dm/%40nevware21/ts-async.svg)](https://www.npmjs.com/package/%40nevware21/ts-async)

## Description

This library provides Promise implementations (synchronous, idle, asynchronous and native), helpers and aliases built and tested using TypeScript. Apart from providing idle and synchronous implementations the primary focus is on supporting the creation of production code that can be better minified (resulting in a smaller runtime payload).

Provided implementations:
- Idle processing
- Synchronous processing
- Asynchronous processing
- Native runtime wrapper

The primary helpers are
- `createPromise` - Uses the current promise implementation set via `setCreatePromiseImpl` (defaults to createNativePromise)
- `createNativePromise` - This is a wrapper around the runtime `Promise` class that adds a `status` property, so this is effectivly the same as `new Promise(...)` but as a non-namespaced function it can be heavily minified to something like `a(...)`
- `createAsyncPromise` - Implements the `Promise` contract and uses a microtask (or a timer, when a timeout above zero is provided) to process any chained promises (of any type)
- `createSyncPromise` - Also implements the `Promise` contract but will immediately execute any chained promises at the point of the original promise getting resolved or rejected, or if already resolved, rejected then at the point of registering the `then`, `catch` or `finally`
- `createIdlePromise` - Implements the `Promise` contract and will process any chained promises using the available `requestIdleCallback` (with no timeout by default - but can also be changes by `setDetaultIdlePromiseTimeout`). And when `requestIdleCallback` is not supported this will default to using a timeout via the [`scheduleIdleCallback` from `@nevware21/ts-utils`](https://nevware21.github.io/ts-utils/typedoc/functions/scheduleIdleCallback.html)
- `doAwait` - Helper which handles `await` "handling" via callback functions to avoid the TypeScript boilerplate code that is added for multiple branches. Has 3 callback options for `resolved`, `rejected` and `finally` cases all are optional.
- `doAwaitResponse` - Helper which handles `await` "handling" via a single callback where `resolved` and `rejected` cases are handled by the same callback, this receives an `AwaitResponse` object that provides the `value` or `reason` and a flag indicating whether the Promise was `rejected`)
- `doFinally` - Helper to provide `finally` handling for any promise using a callback implementation, analogous to using `try` / `finally` around an `await` function or using the `finally` on the promise directly

All promise implementations are validated using TypeScript with `async` / `await` and the internal helper functions `doAwait`, `doFinally` and `doAwaitResponse` helpers. Usage of the `doAwait` is recommended as this will avoids the additional boiler plate code that is added by TypeScript when handling the branches in an `async` / `await` functions, this does of course mean that your calling functions will also need to handle this `async` operations via callbacks rather than just causing the code path to "halt" at the `await` and can therefore may be a little more complex (depending on your implementation), however, you are not restricted to only using `await` or `doAwait` they can be used together.

Also of note is that all implementations will "emit/dispatch" the unhandled promise rejections event (if supported by the runtime) using the standard runtime mechanisms. So any existing handlers for native (`new Promise`) unhandled rejections will also receive them from the `idle`, `sync` and `async` implementations. The only exception to this is when the runtime (like IE) doesn't support this event in those cases "if" an `onunhandledrejection` function is registered it will be called or failing that it will logged to the console (if possible).

The provided polyfill wrapper is build around the `asynchronous` promise implementation which is tested and validated against the standard native (`Promise()`) implementations for node, browser and web-worker to ensure compatibility.

## Fake Timer Detection

**Where:** [`setDisableFakeTimersDetection`](https://nevware21.github.io/ts-async/typedoc/functions/setDisableFakeTimersDetection.html) (`lib/src/promise/itemProcessor.ts`), exported from the package root since `0.7.0`.

Internally, this library uses a microtask (`scheduleMicrotask` of `@nevware21/ts-utils`) to run the callbacks of `createAsyncPromise` without a timeout above zero, and the callbacks of a synchronous chain that the [`setMaxSyncPromiseChainDepth`](https://nevware21.github.io/ts-async/typedoc/functions/setMaxSyncPromiseChainDepth.html) guard defers ("deferred work" below). In the [ES2015 build](../README.md#using-the-es2015-build) the callbacks that this guard defers for a thenable (in `doAwait` and the other functions that wait for a value) run from a promise that `createPromise` creates instead. By default that is a native promise, which neither the detection nor a faked `queueMicrotask` changes, so `tick()` doesn't run these callbacks. `createAsyncPromise` with a timeout above zero always uses a timer, and `createIdlePromise` uses `requestIdleCallback`, or a timer when the runtime doesn't have it, so the detection doesn't change them.

As an affordance for unit tests, it can instead detect Sinon-style fake timers and use a `0ms` timer (`scheduleTimeout(fn, 0)`), so ticking the fake clock runs the work. This detection is a simple fingerprint (`(setTimeout as any).clock`), so it treats **any** code that patches the global `setTimeout` and also adds a `.clock` property to it -- not necessarily Sinon -- the same way. As only tests need it, it is off by default (`0.7.0` had it on by default).

`setDisableFakeTimersDetection(disable?: boolean): void` turns the detection on or off:

| Call | Effect |
|------|--------|
| `setDisableFakeTimersDetection(false)` | Enables the check -- while fake timers are active, deferred work uses a `0ms` timer instead of a microtask. |
| `setDisableFakeTimersDetection(true)` | Disables the check (same as the default) -- deferred work always uses a microtask, even if a patched `setTimeout.clock` is present. |
| `setDisableFakeTimersDetection()` / `setDisableFakeTimersDetection(undefined)` | Restores the default (detection disabled). |
| Any other value | The same as `true` when it is truthy and `false` when it is falsy, so e.g. `setDisableFakeTimersDetection(1)` behaves the same as passing `true`. |

**Testing with fake timers:**
- A test that uses fake timers must call `setBypassLazyCache(true)` (from `@nevware21/ts-utils`), as ts-utils otherwise keeps the `queueMicrotask` which it used first. If that was a faked one, deferred work that is scheduled after its clock is restored never runs.
- When the fake timers include `queueMicrotask` (as those of Sinon 19 and later do by default), `tick()` runs the deferred work, so the test only needs the detection when:
  - It expects each step of a promise chain to wait for its own `0ms` timer, as one `tick()` can otherwise run the whole chain.
  - A callback runs the clock itself (eg. it calls `tick()`). Sinon then runs the faked microtasks that it is already running again, including this callback, which can repeat until the memory runs out.
- When more than about 1000 faked microtasks run without the clock moving on (eg. one `tick()` runs a long promise chain), Sinon throws an error ("assuming an infinite loop"). Raise the `loopLimit` option of `sinon.useFakeTimers()` for such a test. The detection also avoids this error for `tick()`, but each step of a chain then waits for its own timer, so the same `tick()` can leave the chain unfinished.
- When they don't include it (as those of Sinon 18 and earlier by default, and of every version in a web worker, where Sinon can't fake it), the deferred work uses a real microtask, which `tick()`/`next()` calls don't run -- only draining the real microtask queue (eg. `await`ing a native `Promise`) does. Enable the detection when the test relies on the clock to run it.
- When a test ends without ticking the clock, the work that still waits for it never runs. This affects a promise that uses a timer (eg. `createAsyncPromise` with a timeout above zero), and deferred work when the detection is enabled or the fake timers include `queueMicrotask`.

**Side effects:**
- This is global, process/runtime-wide mutable state (a module-level flag), not scoped to a single Promise, chain, or scheduler -- calling it affects **all** subsequent deferred scheduling across the entire library until it is called again.
- It takes effect immediately for any future deferral decision; it does not retroactively change already-scheduled callbacks.
- If nothing patches `setTimeout` to expose a `.clock` property, calling this has no observable effect.

```ts
import * as sinon from "sinon";
import { setBypassLazyCache } from "@nevware21/ts-utils";
import { createAsyncPromise, setDisableFakeTimersDetection } from "@nevware21/ts-async";

// Use the current global functions instead of the cached ones
setBypassLazyCache(true);

// Only needed in the cases above, eg. when the fake timers don't include queueMicrotask (Sinon 18 and earlier)
setDisableFakeTimersDetection(false);

const clock = sinon.useFakeTimers();
createAsyncPromise<number>((resolve) => resolve(42)).then((value) => console.log(value));
clock.tick(1);      // Logs 42

// Restore the defaults
clock.restore();
setDisableFakeTimersDetection();
setBypassLazyCache(false);
```

## Documentation

Documentation [generated from source code](https://nevware21.github.io/ts-async/typedoc/index.html) via typedoc
