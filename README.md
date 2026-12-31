<h1 align="center">@nevware21/ts-async</h1>
<h2 align="center">Promise support implementations and helpers for TypeScript built for minification</h2>

![GitHub Workflow Status (main)](https://img.shields.io/github/actions/workflow/status/nevware21/ts-async/ci.yml?branch=main)
[![codecov](https://codecov.io/gh/nevware21/ts-async/branch/main/graph/badge.svg?token=KA05820FMO)](https://codecov.io/gh/nevware21/ts-async)
[![npm version](https://badge.fury.io/js/%40nevware21%2Fts-async.svg)](https://badge.fury.io/js/%40nevware21%2Fts-async)
[![downloads](https://img.shields.io/npm/dt/%40nevware21/ts-async.svg)](https://www.npmjs.com/package/%40nevware21/ts-async)
[![downloads](https://img.shields.io/npm/dm/%40nevware21/ts-async.svg)](https://www.npmjs.com/package/%40nevware21/ts-async)

## Description

This package provides support for asynchronous development with a Promise based task Scheduler, several different Promise implementations (synchronous, idle, asynchronous and native runtime wrappers), await helpers, and aliases all built and tested using TypeScript.
One of the primary focuses of this package is to provide support for the creation of code that can be better minified, resulting in a smaller runtime payload which can directly assist with Page Load performance.

The Promise based Task Scheduler supports the serialized execution of tasks using promises to control when the next task should be executed (after the previous task completes), this leverages the supplied Promise implementations so that you can easily create an Idle Task Scheduler which executes the tasks using `requestIdleCallback` when using the `createIdlePromise` implementation.

> All of the provided Promise implementations support usage patterns via either `await` or with the included helper functions (`doAwait`, `doFinally`, `doAwaitresponse`), you can also mix and match them (use both helper and `await`) as required by your use cases.

### Test Environments 
- Node (18, 20, 22, 24)
- Browser (Chromium - headless)
- Web Worker (Chromium - headless)

### Documentation and details

See the documentation [generated from source code](https://nevware21.github.io/ts-async/typedoc/index.html) via typedoc for a full list and details of all of the available types, functions, interfaces with included examples.

See [Browser Support](#browser-support) for details on the supported browser environments.


| Type / Function       | Since | Details
|-----------------------|-------|-----------------------
| **Promise based Scheduler**
| [`createTaskScheduler`](https://nevware21.github.io/ts-async/typedoc/functions/createTaskScheduler.html) | |Create a Task Scheduler using the optional promise implementation and scheduler name. The newPromise can be any value promise creation function, where the execution of the queued tasks will be processed based on how the promise implementation processes it's chained promises (asynchrounsly; synchronously; idle processing, etc)<br />There is no limit on the number of schedulers that you can create, when using more than one scheduler it is recommended that you provide a `name` to each scheduler to help identify / group promises during debugging.
| [`ITaskScheduler`](https://nevware21.github.io/ts-async/typedoc/interfaces/ITaskScheduler.html) | 0.2.0 |Defines a Task Scheduler that uses IPromise implementations to serialize the execution of the tasks. Each added task will not get executed until the previous task has completed.
| [`StartQueuedTaskFn`](https://nevware21.github.io/ts-async/typedoc/types/StartQueuedTaskFn.html) | 0.2.0 | Identifies the function to call to start and execute the task when its ready to be executed.
| **Interfaces**
| [`IPromise`](https://nevware21.github.io/ts-async/typedoc/interfaces/IPromise.html) | |This package uses and exports the `IPromise<T>` interface which extends both the `PromiseLike<T>` and `Promise<T>` to provide type compatibility when passing the Promises created with this package to any function that expects a `Promise` (including returning from an `async function`). As part of it's definition it exposes an [optional] string `status` to represent the current state of the `Promise`. These values include `pending`, `resolved` `rejected` and `resolving` which is a special case when a Promise is being `resolved` via another Promise returned via the `thenable` onResolved / onRejected functions.
| [`AwaitResponse`](https://nevware21.github.io/ts-async/typedoc/interfaces/AwaitResponse.html) | |This interface is used to represent the result whether resolved or rejected when using the [`doAwaitResponse`](https://nevware21.github.io/ts-async/typedoc/functions/doAwaitResponse.html), this function is useful when you want to avoid creating both a `resolved` and `rejected` functions, as this function only requires a single callback function to be used which will receive an object that conforms to this interface.
| [`IWhileState`](https://nevware21.github.io/ts-async/typedoc/interfaces/IWhileState.html) | 0.5.0| The current state of the while loop while processing the callback function, this is passed to the callback function.
| [`IPromiseResult`](https://nevware21.github.io/ts-async/typedoc/interfaces/IPromiseResult.html) | 0.5.0 |The result of a promise. It can either be fulfilled with a value, or rejected with a reason.
| **Types**
| [`AwaitedValue`](https://nevware21.github.io/ts-async/typedoc/types/AwaitedValue.html) | 0.8.0 |The type that a promise of `T` resolves to, a copy of TypeScript's built-in `Awaited<T>` type that the result types of the helpers use, so a project's declaration file that refers to a helper's result also compiles with TypeScript before 4.5, see [TypeScript Type Definitions](#typescript-type-definitions).
| **Alias**
| [`createPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createPromise.html)<br/> [`createAllPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAllPromise.html) <br/> [`createAllSettledPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAllSettledPromise.html) <br/> [`createAnyPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAnyPromise.html) <br/> [`createRacePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createRacePromise.html) <br/> [`createRejectedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createRejectedPromise.html) <br/> [`createResolvedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createResolvedPromise.html) <br /> <br/> [`setCreatePromiseImpl`](https://nevware21.github.io/ts-async/typedoc/functions/setCreatePromiseImpl.html) | <br /> <br /> 0.5.0 <br /> 0.5.0 <br /> 0.5.0 <br /> <br /> <br /> <br /> <br /> | These function use the current promise creator implementation that can be set via <code>[`setCreatePromiseImpl`](https://nevware21.github.io/ts-async/typedoc/functions/setCreatePromiseImpl.html)(creator: &lt;T&gt;(executor: PromiseExecutor&lt;T&gt;, timeout?: number) => IPromise&lt;T&gt;): void</code> <br/>Unless otherwise set this defaults to the `createNativePromise` implementation, to provide a simplified wrapper around any native runtime Promise support. <br/>Available implementation: <ul><li>[`createNativePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativePromise.html) <li>[`createAsyncPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncPromise.html) <li>[`createSyncPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncPromise.html) <li>[`createIdlePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdlePromise.html) </ul> By using these aliases, it's possible to switch between any of these implementations as needed without duplicating your code. This will not change any existing promises, it only affects new promises. 
| [`createNativePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativePromise.html) <br/> [`createNativeAllPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativeAllPromise.html) <br/> [`createNativeAllSettledPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativeAllSettledPromise.html) <br/> [`createNativeAnyPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativeAnyPromise.html) <br/> [`createNativeRacePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativeRacePromise.html) <br/> [`createNativeRejectedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativeRejectedPromise.html) <br/> [`createNativeResolvedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createNativeResolvedPromise.html) | <br /> <br /> 0.5.0 <br /> 0.5.0 <br /> 0.5.0 <br /> <br /> <br /> | These are effectively wrappers around the runtime `Promise` class, so this is effectively the same as `new Promise(...)` but as a non-global class name it can be heavily minified to something like `a(...)`. These wrappers also add an accessible `status` property for identifying the current status of this promise. However, the `status` property is NOT available on any returned chained Promise (from calling `then`, `catch` or `finally`)
| **Asynchronous Promise**
| [`createAsyncPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncPromise.html) <br/> [`createAsyncAllPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncAllPromise.html) <br/> [`createAsyncAllSettledPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncAllSettledPromise.html) <br/> [`createAsyncAnyPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncAnyPromise.html) <br/> [`createAsyncRacePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncRacePromise.html) <br/> [`createAsyncRejectedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncRejectedPromise.html) <br/> [`createAsyncResolvedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createAsyncResolvedPromise.html) | <br /> <br /> 0.5.0 <br /> 0.5.0 <br /> 0.5.0 <br /> <br /> <br /> | Provides an implementation of the `Promise` contract that uses a microtask to process any chained promises (returned by `then(...)`, `catch(...)`, `finally(...)`), when creating the initial promise you can also provide a timeout above zero to further delay the execution of the chained Promises, which then uses a timer.
| **Synchronous Promise**
| [`createSyncPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncPromise.html) <br/> [`createSyncAllPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncAllPromise.html) <br/> [`createSyncAllSettledPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncAllSettledPromise.html) <br/> [`createSyncAnyPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncAnyPromise.html) <br/> [`createSyncRacePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncRacePromise.html) <br/> [`createSyncRejectedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncRejectedPromise.html) <br/> [`createSyncResolvedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createSyncResolvedPromise.html)  | <br /> <br /> 0.5.0 <br /> 0.5.0 <br /> 0.5.0 <br /> <br /> <br /> | Also implements the `Promise` contract but will immediately execute any chained promises at the point of the original promise getting resolved or rejected, or if already resolved, rejected then at the point of registering the `then`, `catch` or `finally`
| **Idle Promise**
| [`createIdlePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdlePromise.html) <br/> [`createIdleAllPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdleAllPromise.html) <br/> [`createIdleAllSettledPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdleAllSettledPromise.html) <br/> [`createIdleAnyPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdleAnyPromise.html) <br/> [`createIdleRacePromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdleRacePromise.html) <br/> [`createIdleRejectedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdleRejectedPromise.html) <br/> [`createIdleResolvedPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createIdleResolvedPromise.html)  | <br /> <br /> 0.5.0 <br /> 0.5.0 <br /> 0.5.0 <br /> <br /> <br /> | Implements the `Promise` contract and will process any chained promises using the available `requestIdleCallback` (with no timeout by default - but can also be changes by `setDetaultIdlePromiseTimeout`). And when `requestIdleCallback` is not supported this will default to using a timeout via the [`scheduleIdleCallback` from `@nevware21/ts-utils`](https://nevware21.github.io/ts-utils/typedoc/functions/scheduleIdleCallback.html)
| **Timeout**
| [`createTimeoutPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createTimeoutPromise.html) | | Creates a Promise instance that resolve or reject after the specified timeout.
| **Helpers**
| [`createTimeoutPromise`](https://nevware21.github.io/ts-async/typedoc/functions/createTimeoutPromise.html) | 0.5.0 | Creates a Promise instance that resolve or reject after the specified timeout.
| [`doAwait`](https://nevware21.github.io/ts-async/typedoc/functions/doAwait.html)             | | Helper which handles `await` "handling" via callback functions to avoid the TypeScript boilerplate code that is added for multiple branches. Internal it handles being passed an `IPromise` or a result value so you avoid needing to test whether the result you have is also a `Promise`.<br />It takes three (3) optional callback functions for `resolved`, `rejected` and `finally`.
| [`doAwaitResponse`](https://nevware21.github.io/ts-async/typedoc/functions/doAwaitResponse.html)     | | Helper which handles `await` "handling" via a single callback where `resolved` and `rejected` cases are handled by the same callback, this receives an `AwaitResponse` object that provides the `value` or `reason` and a flag indicating whether the Promise was `rejected`
| [`doFinally`](https://nevware21.github.io/ts-async/typedoc/functions/doFinally.html)           | | Helper to provide `finally` handling for any promise using a callback implementation, analogous to using `try` / `finally` around an `await` function or using the `finally` on the promise directly
| [`arrForEachAsync`](https://nevware21.github.io/ts-async/typedoc/functions/arrForEachAsync.html) | 0.5.0 | Performs an asynchronous for loop where the calling function may return an [`IPromise`](https://nevware21.github.io/ts-async/typedoc/interfaces/IPromise.html) which must be fulfilled before the next iteration is called.
| [`doWhileAsync`](https://nevware21.github.io/ts-async/typedoc/functions/doWhileAsync.html) | 0.5.0          | Performs a while loop where the calling function may return an [`IPromise`](https://nevware21.github.io/ts-async/typedoc/interfaces/IPromise.html) which must be fulfilled before the next iteration is called.
| [`iterForOfAsync`](https://nevware21.github.io/ts-async/typedoc/functions/iterForOfAsync.html) | 0.5.0           | Iterates over the iterator where the calling function may return an [`IPromise`](https://nevware21.github.io/ts-async/typedoc/interfaces/IPromise.html) which must be fulfilled before the next iteration is called.
| **Polyfill**
| [`PolyPromise`](https://nevware21.github.io/ts-async/typedoc/classes/PolyPromise.html) | 0.5.0 | A full polyfill for the Promise class

All promise implementations are validated using TypeScript with `async` / `await` and the internal helper functions `doAwait`, `doFinally` and `doAwaitResponse` helpers. Usage of the `doAwait` or `doAwaitResponse` is recommended as this avoids the additional boiler plate code that is added by TypeScript when handling the branches in an `async` / `await` operations, this does however, mean that your calling functions will also need to handle this `async` operations via callbacks rather than just causing the code path to "halt" at the `await` and can therefore may be a little more complex (depending on your implementation).
> However, you are NOT restricted to only using `await` OR `doAwait` they can be used together. For example your public API can still be defined as asynchronous, but internally you could use `doAwait`
```ts
async function myApi() 
{
    await doAwait(thePromise, (result) => { ... }, (reason) => { ... });
}
```

### Fake Timer Detection

A test that uses Sinon-style fake timers must call `setBypassLazyCache(true)` (from `@nevware21/ts-utils`), so the
current `queueMicrotask` is used instead of a cached one. `clock.tick()` then runs the deferred/queued continuations
(e.g. of `createAsyncPromise`) when the fake timers include `queueMicrotask`, as those of Sinon 19 and later do by
default (except in a web worker). For other fake timers a test can call
[`setDisableFakeTimersDetection(false)`](./docs/README.md#fake-timer-detection), so this library detects them (a patched
global `setTimeout` exposing a `.clock` property) and uses a `0ms` timeout instead of a microtask. This detection is
off by default (v0.7.0 had it on by default). See [Fake Timer Detection](./docs/README.md#fake-timer-detection) for full
details and side effects.

### Unhandled Promise Rejection Event

All implementations will "emit/dispatch" the unhandled promise rejections event (`unhandledRejection` (node) or `unhandledrejection`) (if supported by the runtime) using the standard runtime mechanisms. So any existing handlers for native (`new Promise`) unhandled rejections will also receive them from the `idle`, `sync` and `async` implementations. The only exception to this is when the runtime (like IE) doesn't support this event in those cases "if" an `onunhandledrejection` function is registered it will be called and if that also doesn't exist it will logged to the console (if possible).

### Polyfill

The package provides a simple polyfill wrapper which is built around the `asynchronous` promise implementation which is tested and validated against the standard native (`Promise()`) implementations for node, browser and web-worker to ensure compatibility.

To use it on a runtime without a `Promise` class (e.g. IE), load one of the polyfill bundles before any code that uses `Promise`. It adds `PolyPromise` as the global `Promise` class, or when there already is one, only its missing `all`, `allSettled`, `resolve` and `reject` functions.

This needs v0.8.0 or later, as the polyfill bundles of v0.7.0 throw an error on a runtime without a `Promise` class.

With a bundler, import it first in the entry file of your app:

```js
import "@nevware21/ts-async/bundle/es5/ts-polyfills-async.js";
```

If your bundler splits the app into several chunks, a shared chunk can run before the entry file, so load the polyfill with its own script tag instead.

Without a bundler, load it with a script tag before your other scripts:

```html
<script src="https://cdn.jsdelivr.net/npm/@nevware21/ts-async/bundle/es5/ts-polyfills-async.min.js"></script>
```

In production, use a fixed version in the URL (`@nevware21/ts-async@<version>/...`), as this one always loads the latest release.

If your app also uses this package, load the polyfill before it. The polyfill bundle has its own copy of the promise implementation, so using both can duplicate it:

- For ES5 runtimes (e.g. IE) keep the default (ES5) build. It works without a `Promise` class, so you only need the polyfill when other code uses the global `Promise`.
- If all your runtimes can run ES2015 code, use the [ES2015 build](#using-the-es2015-build). You then only need the polyfill in the rare case that a runtime has no `Promise` class, or when other code uses one of the functions it adds (e.g. `allSettled`). A bundle with the polyfill that only uses `createPromise` is then ~18 KB instead of ~29 KB, and one that also uses `createAllPromise` and `doAwait` is ~23 KB instead of ~31 KB.

## Language ECMAScript Support

### ES5

This library plans to maintain ES5 compatibility for all versions of v0.x and v1.x releases

### Using the ES2015 Build

The package includes an ES5 build, which bundlers and Node use by default, and an ES2015 build (`dist/es6` and `bundle/es6`). If you don't need to support ES5 runtimes (e.g. IE), you can select the ES2015 build by adding one of the conditions of `@nevware21/ts-utils` to your bundler's conditions, which also selects the build of ts-utils for that condition. In the ES2015 build of this package `createPromise` has no fallback for a runtime without a `Promise` class, so a bundle only includes this package's own promise implementation when it uses it, and the builds of ts-utils for these conditions leave out the polyfills of the functions which their version and the versions before it added. This makes the bundle smaller:

| Condition | Build of this package | Build of ts-utils | Bundle that creates one promise with `createPromise` |
|-----------|-----------------------|-------------------|------------------------------------------------------|
| None (the default) | ES5 | ES5 | ~12.6 KB |
| `es2015` | ES2015 | ES2015 | ~2.3 KB |
| `es2020` | ES2015 | ES2020 | ~2.3 KB |
| `es2022` | ES2015 | ES2022 | ~2.3 KB |
| `esnext` | ES2015 | ESNext | ~2.3 KB |

The code of this package is the same for ES2015 and later versions, so it doesn't have later builds, and each of these conditions selects its ES2015 build, so one condition selects a build of both packages. The bundles are minified with esbuild; the later builds of ts-utils leave out the polyfills of only a few of the functions which this package uses, so they make little difference to its size.

Most of the ~12.6 KB is this package's own promise implementation. The ES5 build needs it because `createNativePromise`, the default of `createPromise`, uses `createAsyncPromise` when the runtime doesn't have a `Promise` class. The ES2015 build doesn't have this fallback, as every ES2015 runtime has a `Promise` class, so with one of these conditions:

- A bundle that only uses `createPromise`, `createNativePromise`, their resolved and rejected helpers (e.g. `createResolvedPromise`) or `createTimeoutPromise` doesn't include that implementation: it is ~2.2 to ~3.4 KB with one of them, and ~4 KB with all of them.
- A bundle that uses a function that waits for a promise doesn't include it either: it is ~4.3 to ~5.8 KB with `doAwait`, `doAwaitResponse`, `doFinally`, `arrForEachAsync`, `iterForOfAsync` or `doWhileAsync`, ~5.9 to ~7 KB with one of the all, allSettled, race and any helpers (the default or the native ones), and ~8.5 to ~8.6 KB with `createTaskScheduler`. With the ES5 build these are ~12.2 to ~16.1 KB.
- Only the functions that create a promise with that implementation include it, so a bundle that uses one of them is at least ~10.4 KB: the `createAsync*`, `createSync*` and `createIdle*` functions, and `PolyPromise`.
- When `doAwait`, `doAwaitResponse` or `doFinally` has to create a promise, for a thenable whose `then()` doesn't return one (or calls a callback before it returns), it uses `createPromise`, where the ES5 build creates a sync promise. So the callbacks that you add to the promise that they return, and the `finallyFn` of `doAwait`, are called later (by default in a microtask), as after an `await`. The other callbacks that you pass to them are called at the same time as with the ES5 build. The callbacks of `iterForOfAsync`, `doWhileAsync` and `arrForEachAsync` are also called later when these functions wait for a promise that was created like this (e.g. when the `next()` of an iterator returns such a thenable). In `createRacePromise` or `createAnyPromise` another item that is ready at once, such as a plain value, can win before a promise that was created like this, as it can before any native promise. When a promise that `doAwait`, `doAwaitResponse` or `doFinally` creates like this rejects and nothing handles it, by default that ends a Node process, as for any native promise, where the sync promise of the ES5 build only emits the `unhandledRejection` event. A native promise also only has `finally()` when the runtime does (ES2018 and later), so use `doFinally` if you support an earlier one.
- Without a `Promise` class `createNativePromise`, and each function that uses it, throws a `TypeError` (`Promise: not supported by this runtime`), until one is added (e.g. by a polyfill). By default that includes `createPromise` and the other default helpers, `createTimeoutPromise`, the `queue()` function of a task scheduler, and `arrForEachAsync`, `iterForOfAsync` and `doWhileAsync` as soon as they have to wait for a promise or another thenable (e.g. one that the callback returns), and `doAwait`, `doAwaitResponse` and `doFinally` when they have to create a promise (see above). If you need the ES2015 build on such a runtime, call `setCreatePromiseImpl(createAsyncPromise)` first, so these use this package's own implementation (the native helpers still throw).

A library that publishes its own bundle with this package in it can set the condition when it creates that bundle, if every runtime that the library supports has the functions of the condition's version, which include the `Promise` class (see the notes below). A bundle for ES5 runtimes keeps the default build, and its size.

For example, for the `es2015` condition (use `es2020`, `es2022` or `esnext` to also select that build of ts-utils):

| Bundler | Option |
|---------|--------|
| Vite | `resolve: { conditions: ["es2015", ...defaultClientConditions] }` (with `import { defaultClientConditions } from "vite"`, as the option replaces the default conditions). Before Vite 6 use `conditions: ["es2015"]`, which adds to the default conditions |
| webpack | `resolve: { conditionNames: ["es2015", "..."] }` (`"..."` keeps the default conditions) |
| esbuild | `conditions: ["es2015", "module"]` (keep `module`, as esbuild only adds it when no conditions are set, from v0.16, and never for the `neutral` platform: without it a `neutral` bundle which both imports and requires the package includes two copies of it, and a `node` bundle uses the CommonJS build, which isn't tree-shaken, see the note on one copy below) |
| Rollup | `nodeResolve({ exportConditions: ["es2015"] })` (with `@rollup/plugin-node-resolve`) |
| Metro | `resolver: { unstable_conditionNames: ["react-native", "es2015"] }` (this replaces React Native's default `["react-native"]`, and without `react-native` a bundle for iOS or Android which both imports and requires the package includes two copies of it, see the note on one copy below; with Expo, which adds `react-native` for iOS and Android and `browser` for the web itself, use `["es2015"]`; Metro reads `exports` by default from v0.82, React Native 0.79, so before it also set `unstable_enablePackageExports: true`, and before v0.81.3, the first version which adds `require` and `import` itself, keep them in the list: `["require", "import", "react-native", "es2015"]`, or without `react-native` for Expo) |

> Notes:
> - Select a condition only when all of your target runtimes have the functions of its version, as for `@nevware21/ts-utils`: the `es2015` condition needs at least Chrome 49, Edge 14, Firefox 51, Safari 10 or Node 6, and the [ts-utils README](https://github.com/nevware21/ts-utils#using-the-es2015-and-later-builds) gives the versions which the later conditions need.
> - When more than one of these conditions is set, ts-utils uses its latest build and this package its ES2015 build, e.g. the Angular CLI's esbuild builder adds the `es2020` and `es2015` conditions.
> - A condition also selects the entry of every other package in your bundle that has it, so check that your target runtimes support the result.
> - The `exports` map and the `browser` field have the same layout as those of `@nevware21/ts-utils`, so with the same conditions both packages use the same kind of module, and an import and a `require()` of the package get one copy of it (and of its settings, e.g. `setCreatePromiseImpl`): with `module` both use the ES module build (e.g. Vite, webpack, Rollup and esbuild with their defaults), with `react-native` or `node`, and not `module`, both use the CommonJS build (e.g. React Native, Node and Jest's node environment), and with `browser` and none of these both use the CommonJS build (e.g. Jest with jsdom), or the ES module build when the tool also reads the package's `browser` field (e.g. esbuild, Wrangler, Vite, and Metro for the web without `react-native`). A tool which sets none of these conditions (e.g. esbuild's `neutral` platform, Vite 6 and later with your own `conditions` which have neither `browser` nor `module`, or Metro for iOS or Android without `react-native`) gives an import the ES module build and a `require()` the CommonJS build, so a bundle which does both includes two copies: add `module` (or for Metro `react-native`) to its conditions. A server (SSR) build of Vite for Node which bundles the package, and the `neutral` platform of esbuild and Rolldown, don't read the `browser` field, so when you set `browser` for one of these keep `module` too: without it an `import()` of the package doesn't have its functions (with esbuild only when you set `splitting: true`). Also keep `module` in your own conditions for esbuild's `node` platform when you set `splitting: true`, as an `import()` has the same problem there. See [How a Bundler Selects a Build](https://nevware21.github.io/ts-utils/build-selection.html) for ts-utils.
> - The folders of the ES module builds (`dist/es5/mod` and `dist/es6/mod`) have a `package.json` with `"type": "module"`, so a tool which uses Node's rules to tell whether a `.js` file is an ES module (e.g. Jest's ES module mode) loads them as ES modules.
> - A tool which makes an import map, so a browser loads the package as ES modules without a bundler, and which sets `browser` and not `module`, must also apply the package's `browser` field, which replaces the CommonJS build that `mod/browser.js` loads with the ES module build. `@jsenv/importmap-node-module` doesn't support an object `browser` field, so with its default conditions the browser can't load the package: add `module` to its conditions. This is the same for ts-utils (from v0.21.2).
> - For Vite this only changes the browser build, a server (SSR) build still uses the ES5 build, except that before Vite 6 the option also applies to a package which a server build bundles (e.g. with `ssr.noExternal`).
> - These options were checked with Vite 8.4 (and 5.4 for the option before Vite 6), webpack 5.114, esbuild 0.28, Rollup 4 (with `@rollup/plugin-node-resolve` 16) and Metro 0.82 to 0.88.
> - A bundler which doesn't read the package's `exports` (e.g. webpack 4) uses the `esnext` main field instead, e.g. `resolve: { mainFields: ["esnext", "browser", "module", "main"] }`, which changes every package in your bundle that has an `esnext` field. Bundlers which read `exports` ignore the main fields for this package.
> - Node uses the ES5 CommonJS build for both `require()` and `import`, so both give the same module (and settings, e.g. `setCreatePromiseImpl`), or the ES2015 one with one of these conditions, e.g. `node --conditions=es2015`, which needs Node 14.9 or later (or 12.19 or a later 12.x).
> - Every build has the same types (`dist/types/ts-async.d.ts`), so selecting a build doesn't change type checking.
> - Import the package by its name. A file of the package can still be imported by its path with its extension (e.g. `@nevware21/ts-async/dist/es5/mod/ts-async.js`), but not without it, as the `exports` map doesn't add the extension, and not with Node 12.17 to 12.19, 13 or 14.0 to 14.12, which read the `exports` map but not its `"./*"` entry. Node 13.0 and 13.1 can't load the package by its name either, nor ts-utils, as they don't support conditions in an `exports` map. Use `@nevware21/ts-async/dist/types/ts-async.js` only for an `import type` in TypeScript, which reads the types from `dist/types/ts-async.d.ts`: there is no such `.js` file, so any other import of it compiles and then fails when it runs.

### Bundles Which Import and `require()` the Package

Some bundles which have both an `import` and a `require()` of this package fail when they run, e.g. with `objDefineProp is not a function`, `arrSlice is not a function` (or a short name in a minified bundle) or `init_ts_async is not defined`. The `require()` is often in a CommonJS dependency, and the bundle can fail even when that `require()` is never called, as the bundler doesn't run the ES module of the package before the code which uses it. This happens with esbuild (also in Wrangler), Rolldown and Vite 8, not with webpack, Rspack or Rollup. Vite 6 and 7 had another problem, which is also listed here:

| Bundle | Versions of this package | What to do |
|--------|--------------------------|------------|
| esbuild with your own `conditions` without `module`, `node` or `react-native`, or before esbuild v0.16, and Wrangler, which sets its own | v0.8.0 | Update this package, which then also needs ts-utils v0.21.5 or later, or add `module` to the conditions: for Wrangler set the `WRANGLER_BUILD_CONDITIONS` environment variable (e.g. in a `.env` file) to `workerd,worker,browser,module` |
| esbuild with `splitting: true` and your own `conditions` without `module`, `node` or `react-native`, or before esbuild v0.16, when a file (of your application or of another package) calls a function of this package while it loads | v0.8.0 and later | Add `module` to the conditions. If it's a file of your application you can instead make `load-ts-async.cjs` (see [below](#imports-through-another-file)) the first `import` of that file. Only making it the first one of the entry files doesn't fix this, and can make a bundle which works fail |
| Rolldown or Vite 8 with your own conditions without `module` (for Vite with `browser`) | v0.8.0 | Update this package, or add `module` to the conditions (for Vite keep `defaultClientConditions`) |
| Vite 6 or 7 with your own conditions with `browser` and without `module`, also without a `require()`: an `import()` of the package doesn't have its functions, e.g. `createPromise is not a function` | v0.8.0 | Update this package, or keep `defaultClientConditions` |
| esbuild, Wrangler, Rolldown or Vite 8 with an `import` through another file which re-exports this package, also with the default conditions | All | See [below](#imports-through-another-file) |
| Rolldown or Vite 8 with a bundle which is split into chunks, with CommonJS output, or with any output before Rolldown v1.1.2 (Vite v8.1.0) | All | See [below](#split-bundles-with-rolldown-and-vite-8) |

`@nevware21/ts-utils` v0.21.2 to v0.21.4 has the same problems. With later versions an import of it through another file, a split Rolldown or Vite 8 bundle which also has a `require()` of it, and a split esbuild bundle which also has one and where a file calls a function of it while it loads (with the conditions in the table), can still fail. Its [One Copy for an Import and a `require()`](https://nevware21.github.io/ts-utils/build-selection.html#one-copy-for-an-import-and-a-require) section has more details, e.g. an esbuild plugin. For CommonJS output use the advice below.

#### Imports Through Another File

Whether such an `import` fails depends on the bundler's version and on how the other file (of another package, or of your application) re-exports this package. With esbuild and Wrangler it is mostly an `import` by name from a file with `export * from "@nevware21/ts-async"` whose `package.json` has `"sideEffects": false`. If you can change the `import` or that file, do one of these:

- Import from `@nevware21/ts-async` itself
- Use `export * from "@nevware21/ts-async"` in that file, not the names of the exports. If its `package.json` sets `sideEffects` to `false` or to a list, also list every file there which re-exports this package, directly or through another of these files, e.g. `"sideEffects": ["./index.js", "./async.js"]`

If you can't (e.g. it's in another package), use one of these:

- With esbuild and Wrangler add a CommonJS file to your application which requires this package, and make it the first `import` of each of your entry files, so the ES module of the package runs before the code which uses it. This needs no option of the bundler, and adds almost nothing to a bundle which already has a `require()` of the package

  ```js
  // load-ts-async.cjs
  require("@nevware21/ts-async");
  ```

  ```js
  // The first line of each entry file
  import "./load-ts-async.cjs";
  ```

  If the `package.json` of your application sets `sideEffects`, add this file to the list (instead of `false` use `["./load-ts-async.cjs"]`), as otherwise esbuild leaves it out. With `splitting: true` and without the `module` condition also make it the first `import` of each file which uses the package while it loads, as esbuild can move that file to a chunk which runs before your entry file (Wrangler doesn't split the bundle). If one of these files is in another package, add `module` to the conditions instead
- With esbuild you can set `ignoreAnnotations: true` (`--ignore-annotations`) instead, which can make the bundle larger, as esbuild then ignores the `sideEffects` and `/* @__PURE__ */` comments of every package. Wrangler doesn't have this option
- With Rolldown and Vite 8 set `strictExecutionOrder: true` in the `output` options, e.g. `build: { rolldownOptions: { output: { strictExecutionOrder: true } } }` for Vite, but not for CommonJS output which is split into chunks before Rolldown v1.2.1 (Vite v8.2.1), see below

#### Split Bundles with Rolldown and Vite 8

A bundle which is split into chunks and also has a `require()` of this package can fail, e.g. with `init_ts_async is not defined`, or with `createResolvedPromise is not a function` in a chunk which is loaded with `import()`:

- With ES module output this only happens before Rolldown v1.1.2 (Vite v8.1.0). Update it, or set `strictExecutionOrder: true` in the `output` options
- With CommonJS output (`format: "cjs"`) update to Rolldown v1.2.1 (Vite v8.2.1) or later and set `strictExecutionOrder: true`. If you can't update don't set it, as more of these bundles fail with it before v1.2.1. Instead keep `module` in the conditions, import from `@nevware21/ts-async` itself, and make `load-ts-async.cjs` (see above) the first `import` of each entry file. An entry file which re-exports this package must name the exports, e.g. `export { createPromise } from "@nevware21/ts-async"`, as before v1.2.1 one with `export * from "@nevware21/ts-async"` still fails

These were checked with esbuild 0.15, 0.27 and 0.28, Wrangler 4.177, Rolldown 1.0.1 to 1.6.0 and Vite 8.0.13 to 8.4.6.

### TypeScript Type Definitions

The published type definitions support TypeScript 3.6 and later.

The result types of the helpers use `AwaitedValue`, this package's copy of TypeScript's built-in `Awaited` type (added in TypeScript 4.5), instead of the built-in type. So when a project's function returns a helper's result without a declared return type, the declaration file the project emits refers to `AwaitedValue` (e.g. `IPromise<AwaitedValue<T>>`) instead of `Awaited`, so it also compiles with TypeScript 3.6 to 4.4, as this package's types do.

TypeScript 4.5 and later use `dist/types/ts-async.d.ts`. Earlier versions are given a copy of these types through the `typesVersions` field in `package.json`, in which an `any` input to the all or allSettled helpers resolves to an array that also has a string index signature (e.g. `any[] & { [x: string]: any }` from the all helpers) instead of an array (`any[]`): TypeScript 4.1 to 4.4 use `dist/types-ts4.4/ts-async.d.ts`, and TypeScript 3.6 to 4.0 use `dist/types-ts4.0/ts-async.d.ts`, in which `AwaitedValue` also unwraps only one level of promise, as these versions can't read its recursive definition. So with TypeScript before 4.1 `AwaitedValue<PromiseLike<T>>` is `T` in generic code, and a function that declares `IPromise<AwaitedValue<T>>` as the result for an `IPromise<T>` (e.g. `function load<T>(value: IPromise<T>): IPromise<AwaitedValue<T>> { return createResolvedPromise(value); }`) doesn't compile; declare `IPromise<T>` instead, which compiles with every supported version. The header of [`lib/scripts/createTs44Types.js`](./lib/scripts/createTs44Types.js) lists the differences these make.

In generic code, while the input of the all or allSettled helpers is a type parameter, the result is a mapped type of that parameter (before TypeScript 4.5, a conditional type that checks for an `any` input and has the mapped type in both branches). Depending on the TypeScript version such a result can't always be used as an array. For the all helpers, with TypeScript 4.7 to 5.0 it can't be passed to another helper, assigned to a `readonly unknown[]` or have its array methods called; before TypeScript 4.3 it can't be passed to another helper or have its generic methods (e.g. `map`) called (with 4.2 they can be called when the callback's parameters have types), and before 4.4 it can't be assigned to a `readonly unknown[]`. For the allSettled helpers none of these work before TypeScript 5.1. With every version it can't be assigned to an `unknown[]`, and its methods that take an element (e.g. `indexOf` or `includes`) can't be called, as their parameter is `never`. Declare the type you need (e.g. with a type assertion), or constrain the type parameter to `readonly unknown[]` instead of `readonly unknown[] | []`, which avoids these errors with every supported version, but infers an array instead of a tuple for an array literal unless it is passed `as const`. A library that is built with TypeScript before 4.5 copies the conditional type into its own declaration files, which still compile with every supported version, but in generic code the generic methods (e.g. `map`) of such a result can't be called with TypeScript 4.7 and later, nor before 4.2 for the all helpers or with any version for the allSettled helpers, unless the type parameter is constrained to `readonly unknown[]`. A library that is built with TypeScript before 4.1 also copies the results of the one-level `AwaitedValue` (e.g. `IPromise<IPromise<T>>` from a resolved helper given an `IPromise<IPromise<T>>` in generic code), which its users then read with every version.

The published type definitions (`.d.ts`) include a `/// <reference lib="es2018" />` directive. This means TypeScript will automatically load ES2018 type definitions when consuming this package. This is a **type-level requirement only** — no ES2018 runtime features are needed because the library provides its own internal polyfills/shims for environments that lack them.

If your project explicitly sets `"lib"` in `tsconfig.json`, ensure it includes at least `"es2018"` (or the individual libs `"es2015.promise"` and `"es2018.asynciterable"`):

```json
{
  "compilerOptions": {
    "lib": ["es2018", "dom"]
  }
}
```

> Projects that omit the `"lib"` field entirely (defaulting to the libs implied by `"target"`) may need to add it explicitly if targeting ES5.

### ES(future [6 next, etc])

Future versions of this library starting at version 2.x are planned to lift and remove the internal polyfills to support the new targetted baseline once it is defined.
ie. It may or may not be ES6 depending on the runtime landscape and requests received.

When we release v2.x the supported browser matrix will also shift as required to match the defined language level supported at that time. 

## Quickstart

Install the npm packare: `npm install @nevware21/ts-async --save`

> It is suggested / recommended that you use the following definition in your `package.json` so that you are compatible with any future releases as they become available
> we do not intend to make ANY known breaking changes moving forward until v2.x 
> ```json
> "@nevware21/ts-async": ">= 0.8.0 < 2.x"
> ```

And then just import the helpers and use them.

### Simple Examples

#### Using Task Scheduler

```ts
import { createTaskScheduler } from "@nevware21/ts-async";
import { scheduleTimeout } from "@nevware21/ts-utils";

let scheduler = createTaskScheduler();

// Schedule (and start) task 1 using native promise
// Because this is a new scheduler there are no other
// pending tasks so this will be started synchronously
let task1 = scheduler.queue(() => {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(42);
    }, 100);
  });
});

// task1.status; => "pending" (and running)

// Schedule task 2 using helper function
// The startTask function for task2 will not be called
// until task1 has completed
let task2 = scheduler.queue(() => {
  return createPromise((resolve) => {
    scheduleTimeout(() => {
      resolve(21);
    }, 100);
  });
});

// task2.status; => "pending" (not running)

await task1;
// task1.status => "resolved"
// task2.status => "pending" (but running)
```

#### Using Promise Helpers

```ts
import { createPromise } from "@nevware21/ts-async";
import { scheduleTimeout } from "@nevware21/ts-utils";

const myPromise = createPromise((resolve, reject) => {
    scheduleTimeout(() => {
        resolve("foo");
    }, 300);
});

myPromise
  .then(handleFulfilledA, handleRejectedA)
  .then(handleFulfilledB, handleRejectedB)
  .then(handleFulfilledC, handleRejectedC)
  .catch(handleRejectedAny);

// Create a new promise that resolves with an inner promise that will auto resolve after 1 second
createPromise((resolveOuter) => {
  resolveOuter(
    createPromise((resolveInner) => {
      scheduleTimeout(resolveInner, 1000);
    })
  );
});

doAwait(myPromise, (result) => {
    // Handle the result this would normally be
    // let result = await myPromise;
}, (reason) => {
    // Handle cases when the `myPromise` is rejected
    // Using await you would handle this via try / catch
});
```

While the examples above are using the `createPromise` you can directly use the `createSyncPromise`, `createAsyncPromise`, `createIdlePromise` or `createNativePromise`, you can also mix and match them (ie. they don't all have to be the same implementation). The `createPromise` alias is provided to enable switching the underlying Promise implementation without changing any of your code.

## Release Notes

- [Releases](https://github.com/nevware21/ts-async/releases)
- [Changelist Notes](./CHANGELIST.md)

## Browser Support

General support is currently set to ES5 supported runtimes and higher.

Internal polyfills are used to backfill ES5 functionality which is not provided by older browsers.

![Chrome](https://raw.githubusercontent.com/alrra/browser-logos/master/src/chrome/chrome_48x48.png) | ![Firefox](https://raw.githubusercontent.com/alrra/browser-logos/master/src/firefox/firefox_48x48.png) | ![IE](https://raw.githubusercontent.com/alrra/browser-logos/master/src/edge/edge_48x48.png) | ![Opera](https://raw.githubusercontent.com/alrra/browser-logos/master/src/opera/opera_48x48.png) | ![Safari](https://raw.githubusercontent.com/alrra/browser-logos/master/src/safari/safari_48x48.png)
--- | --- | --- | --- | --- |
Latest ✔ | Latest ✔ | <center>9+ ✔</center> | Latest ✔ | Latest ✔ |

> Note: A PolyFill `PolyPromise` provides the standard promise implementations for IE and ES5+ environments.

## Contributing

Read our [contributing guide](./CONTRIBUTING.md) to learn about our development process, how to propose bugfixes and improvements, and how to build and test your changes.
