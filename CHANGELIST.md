# Unreleased

## Breaking changes

The types of the all, allSettled, race, any, resolved and rejected helpers now match the native `Promise` types (for the resolved helpers, those of TypeScript 4.9 and later, whose `Promise.resolve` also unwraps a promise of a promise), so code that compiled with v0.7.0 may need the same small changes it would need with the native `Promise` types. Some runtime behavior also changes, mostly to match the native behavior, each listed as a **Behavior change** in the changelog below; the two most likely to affect existing code, the handling of thenables and the results of the all helpers, are also listed here. In these examples `getCount()` returns an `IPromise<number>`.

- **Tuples**: an array literal passed to the all or allSettled helpers resolves to a tuple (`createAllPromise([ getCount(), "name" ])` is an `IPromise<[number, string]>` and `createAllPromise([])` is an `IPromise<[]>`), which can't be reassigned with an array or with a result of a different length.
- **Array literal elements**: a declared return type no longer types the elements of an array literal passed to the all, allSettled, race or any helpers (including `PolyPromise.all`, `PolyPromise.race` and `PolyPromise.any`). So `function load(): IPromise<number[]> { return createAllPromise([ createPromise((resolve) => resolve(1)) ]); }` and `function first(): IPromise<number> { return createRacePromise([ createPromise((resolve) => resolve(1)) ]); }` fail, as the element is an `IPromise<unknown>`. Pass the type explicitly with `createPromise<number>(...)`, or to the helper (e.g. `createAllPromise<number>(...)` or `createRacePromise<number>(...)`).
- **Array type arguments**: an explicit type argument that matches both the tuple and the iterable overloads (e.g. an array of `unknown`, `any` or `object`) now selects the tuple overload, so it is the type of the input instead of the type of an element. For an array `lists` of promises of arrays (e.g. an `IPromise<unknown[]>[]`), `createAllPromise<unknown[]>(lists)` is an `IPromise<unknown[]>` where it was an `IPromise<unknown[][]>`, and `createRacePromise<unknown[]>(lists)` (or `PolyPromise.race<unknown[]>(lists)`) is an `IPromise<unknown>` where it was an `IPromise<unknown[]>`. Pass the element type (e.g. `<unknown>`) or leave the type argument out.
- **Unions of arrays**: a union of array types passed to the all or allSettled helpers resolves to a union of arrays (e.g. `createAllPromise(values)` is an `IPromise<number[] | 1[]>` when `values` is an `IPromise<number>[] | IPromise<1>[]`, where it was an `IPromise<number[]>`), on which some array methods can't be called before TypeScript 5.2. An `Array` subclass, or an array intersected with other properties (e.g. `IPromise<number>[] & { tag: string }`), resolves to a mapped object type instead of an array.
- **Unwrapped promises**: the resolved and all helpers resolve a promise to its awaited type, so code typed against the previous nested result (e.g. `IPromise<IPromise<number>>`, or `IPromise<IPromise<number>[]>` from an all helper) must use the unwrapped type.
- **Overloaded helpers**: the resolved, all, allSettled, race and any helpers now have more than one published signature, so passing one directly as a callback (e.g. `values.map(createResolvedPromise)`, `lists.map(createRacePromise)` or `promise.then(createResolvedPromise)`) infers `unknown`. Use an arrow function such as `values.map((value) => createResolvedPromise(value))`, which also stops the array index being passed as the `timeout`. A mock typed as `typeof createResolvedPromise` must also accept being called with no arguments.
- **Rejected helpers**: without a type argument the rejected helpers return an `IPromise<never>`, as `Promise.reject` and `PolyPromise.reject` do, where they returned an `IPromise<unknown>`. So `createRacePromise([ createRejectedPromise(error), getCount() ])` is an `IPromise<number>` where it was an `IPromise<unknown>`, but a variable that is initialized with a rejected promise can't be assigned another promise (e.g. `let p = createRejectedPromise(error); p = getCount();` fails); declare the variable's type, or pass the type argument (e.g. `createRejectedPromise<number>(error)`).
- **Thenables**: the resolved helpers return a value unchanged only when it is a native `Promise` or an object or function with `then()`, `catch()` and `finally()` functions; any other thenable is now followed by a new promise, see the changelog below.
- **All helper results**: the all helpers keep every element of the input in its place, including a falsy value such as `0`, and reject with a `TypeError` for an input that isn't iterable, see [#588](https://github.com/nevware21/ts-async/issues/588).
- **Generic code**: while `T` is a type parameter the results are typed with the new `AwaitedValue<T>` type, a copy of the built-in `Awaited<T>` type as it is defined in TypeScript 4.9 and later (e.g. `createResolvedPromise(value)` is an `IPromise<AwaitedValue<T>>` where it was an `IPromise<T>`, and an `async` function returning `await createResolvedPromise(value)` returns a `Promise<AwaitedValue<T>>` where it returned a `Promise<T>`). An `AwaitedValue<T>` can be used where an `Awaited<T>` or a `T` is expected. As with `Promise.resolve`, a `T` can't be used where an `AwaitedValue<T>` is expected (e.g. `let p = createResolvedPromise(value); p = other;` fails when `other` is an `IPromise<T>`), and before TypeScript 4.9, where the built-in type is defined differently, neither can an `Awaited<T>`. With TypeScript before 4.1, where `AwaitedValue` unwraps only one level of promise, the result for a promise of `T` is an `IPromise<T>`, so a function that declares `IPromise<AwaitedValue<T>>` as that result doesn't compile there; declare `IPromise<T>` instead.
- **TypeScript before 4.5 with `skipLibCheck`**: with v0.7.0's types, which needed `skipLibCheck` on these versions, the results of the race and any helpers were `any`, and those of the allSettled helpers `IPromiseResult<any>[]`, as the built-in `Awaited` type that they used doesn't exist there. They now have their types, so code that used such a result as `any` can fail to compile (e.g. `createRacePromise(values).then((value) => value.length)` when `values` is an `IPromise<number>[]`), see [#589](https://github.com/nevware21/ts-async/issues/589).

## Changelog

- [#582](https://github.com/nevware21/ts-async/issues/582) [BUG] Type tuples in the all, allSettled, race and any helpers, and accept values in the all helpers ([#597](https://github.com/nevware21/ts-async/pull/597))
  - `createAllPromise`, `createAsyncAllPromise`, `createIdleAllPromise`, `createSyncAllPromise`, `createNativeAllPromise` and `PolyPromise.all` now type each element of a tuple, as `Promise.all` does (e.g. `createAllPromise([ getCount(), "name" ])` is an `IPromise<[number, string]>`), and accept values as well as promises: an array or iterable of `T | PromiseLike<T>` resolves to `AwaitedValue<T>[]`. As with the native `Promise` helpers, an iterable that isn't an array and whose elements are a union of promises and other values (e.g. a `Set<IPromise<number> | string>`) needs a type argument when it is passed to the all, allSettled, race or any helpers (e.g. `createAllPromise<number | string>(values)`).
  - The tuple overloads of the allSettled, race and any helpers of every variant are now published; previously only their iterable overloads were visible. `createAllSettledPromise([ getCount(), "name" ])` is an `IPromise<[IPromiseResult<number>, IPromiseResult<string>]>` and `createRacePromise([ getCount(), "name" ])` is an `IPromise<number | string>`. `PolyPromise` already had these overloads; `PolyPromise.race` and `PolyPromise.any` now try theirs before the iterable overload, as the helpers and the native `Promise` helpers do, so an explicit type argument that matches both overloads selects the tuple overload (e.g. `PolyPromise.race<unknown[]>(lists)` is an `IPromise<unknown>` for an `IPromise<unknown[]>[]`, where it was an `IPromise<unknown[]>`, see Breaking changes).
  - The result types of the helpers use the new exported `AwaitedValue<T>` type, a copy of TypeScript's built-in `Awaited<T>` type, instead of the built-in type. A project that returns a helper's result without declaring a return type emits `IPromise<AwaitedValue<T>>` in its declaration file, which also compiles on TypeScript before 4.5 (it reads `AwaitedValue` from `dist/types-ts4.4`, or before TypeScript 4.1 a one-level `AwaitedValue` from `dist/types-ts4.0`, see [#589](https://github.com/nevware21/ts-async/issues/589)), instead of `IPromise<Awaited<T>>`, which fails there with "Cannot find name 'Awaited'".
  - A union of arrays such as `IPromise<number>[] | IPromise<string>[]`, which was a compile error, can now be passed to the all helpers and resolves to an `IPromise<number[] | string[]>`.
  - `createAllPromise`, `createAsyncAllPromise`, `createIdleAllPromise` and `createSyncAllPromise` are now declared as functions with overloads, as `createNativeAllPromise` and the allSettled, race and any helpers already were, instead of constants that hold a function, and `PolyPromise.all` and `PolyPromise.allSettled` are typed as `typeof createAsyncAllPromise` and `typeof createAsyncAllSettledPromise` (the same overloads). A project's declaration file that refers to one of them (e.g. through an exported object literal that holds it) emits `typeof createAllPromise` (or `typeof createAsyncAllPromise`), which every supported TypeScript version reads. TypeScript 4.4 to 4.9 would otherwise copy the overloads into the declaration file with a renamed type parameter that the mapped result type doesn't use, which fails with "Cannot find name 'T'".
  - With TypeScript before 4.5 (which uses the `dist/types-ts4.4` types, or `dist/types-ts4.0` before 4.1) an `any` input to the all or allSettled helpers resolves to an array that also has a string index signature (`any[] & { [x: string]: any }` from the all helpers and `IPromiseResult<any>[] & { [x: string]: IPromiseResult<any> }` from the allSettled helpers), which can be used as an array, instead of an `any[]` or an `IPromiseResult<any>[]`, and before TypeScript 4.1 a promise of a promise is only unwrapped one level. In generic code, while the input's type is a type parameter, the result of these helpers is a conditional type whose elements have the same types as with later versions (so they are not `any`), and it can still be returned as the mapped type that later versions use.
  - In generic code a tuple result can't always be used as an array, also with the mapped type of TypeScript 4.5 and later: for the all helpers, with TypeScript 4.7 to 5.0 it can't be passed to another helper, assigned to a `readonly unknown[]` or have its array methods called, before 4.3 it can't be passed to another helper or have its generic methods (e.g. `map`) called, and before 4.4 it can't be assigned to a `readonly unknown[]`; for the allSettled helpers none of these work before TypeScript 5.1; and with every version it can't be assigned to an `unknown[]` or have its methods that take an element (e.g. `indexOf`) called. Constraining the type parameter to `readonly unknown[]` avoids this, see [TypeScript Type Definitions](./README.md#typescript-type-definitions).
- [#583](https://github.com/nevware21/ts-async/issues/583) [BUG] Allow the resolved helpers to be called without a value and type a promise passed to them as its awaited type ([#597](https://github.com/nevware21/ts-async/pull/597))
  - `createResolvedPromise`, `createAsyncResolvedPromise`, `createIdleResolvedPromise`, `createSyncResolvedPromise` and `createNativeResolvedPromise` can be called with no value (returning an `IPromise<void>`), and resolve to the awaited type of a promise or thenable instead of a promise of a promise: `createResolvedPromise(getCount())` is an `IPromise<number>`, and `createResolvedPromise(value)` is an `IPromise<string | number>` when `value` is a `string | IPromise<number>`, where it was an `IPromise<string | IPromise<number>>`.
  - `PolyPromise.resolve` (which could already be called with no value and unwrapped a promise) now accepts a union such as `string | IPromise<number>`, which was a compile error. A value whose type is a type parameter (e.g. `P extends PromiseLike<number>`) resolves to `AwaitedValue<P>`, as `Promise.resolve` does, where `PolyPromise.resolve` gave an `IPromise` of the awaited type of a `PromiseLike` constraint (`IPromise<number>`), and otherwise, as the resolved helpers did, an `IPromise<P>`.
  - `createNativeResolvedPromise` and `createNativeRejectedPromise` now return an `IPromise`, like the other helpers, instead of a `Promise`; as `IPromise` extends `Promise` they can still be used where a `Promise` is expected.
  - `createRejectedPromise`, `createAsyncRejectedPromise`, `createIdleRejectedPromise`, `createSyncRejectedPromise` and `createNativeRejectedPromise` return an `IPromise<never>` when called without a type argument, as `Promise.reject` does, instead of an `IPromise<unknown>`, so they don't change the result type of the all, race and any helpers (`createAllPromise([ createRejectedPromise(error), getCount() ])` is an `IPromise<[never, number]>`).
  - With TypeScript before 4.1 a promise of a promise is only unwrapped one level.
- [#584](https://github.com/nevware21/ts-async/issues/584) [BUG] Keep the `/*#__PURE__*/` and `/*#__NO_SIDE_EFFECTS__*/` tree-shaking annotations in the ES2015+ build (dist/es6) ([#592](https://github.com/nevware21/ts-async/pull/592))
  - The ES2015+ build (`dist/es6`) now keeps the `/*#__PURE__*/` and `/*#__NO_SIDE_EFFECTS__*/` annotations, as the ES5 build already did, so a bundler that resolves it can drop unused top-level code such as `PolyPromise`. With this fix alone, an esbuild bundle of `createPromise`, `createTimeoutPromise` and `createAllPromise` from the ES2015+ build went from 16,578 bytes minified (7,470 gzipped) to 12,948 (6,087).
- [#586](https://github.com/nevware21/ts-async/issues/586) [Feature] Name the type in the "executor is not a function" error instead of formatting the value, so a bundle that creates a promise doesn't need dumpObj ([#594](https://github.com/nevware21/ts-async/pull/594))
  - **Behavior change**: the `TypeError` that `createNativePromise` and the polyfill promise throw when the executor isn't a function now names the executor's type instead of formatting its value, e.g. `Promise: executor is not a function - string` where it was `Promise: executor is not a function - [object String]: "Hello World"`. So a bundle of the ES2015 build that creates one promise, which leaves out the polyfill promise (see [#590](https://github.com/nevware21/ts-async/issues/590)), doesn't need `dumpObj` (about 380 bytes minified).
- [#587](https://github.com/nevware21/ts-async/issues/587) [Feature] Add an `exports` map to `package.json`, so a bundler or Node can select the ES2015 build with the conditions of `@nevware21/ts-utils` (`es2015`, `es2020`, `es2022` and `esnext`) ([#614](https://github.com/nevware21/ts-async/pull/614))
  - The `exports` map, and a new `browser` field, have the same layout as those of `@nevware21/ts-utils` (from v0.21.2), so with the same conditions both packages use the same kind of module. Each of the `es2015`, `es2020`, `es2022` and `esnext` conditions selects the ES2015 build (`dist/es6`), as the code of this package is the same for ES2015 and later versions, so one condition selects a build of both packages. Without a condition the ES5 build is used, as before (`dist/es5`).
  - In each build `module` and `import` give the ES module build (`mod`), and `react-native`, `node` and the default the CommonJS (UMD) build (`main`), so Node uses the CommonJS build for both `require()` and `import`. `browser`, for a tool which sets it and none of `module`, `react-native` and `node`, gives an import `mod/browser.js` and a `require()` `main/browser.js`, which both load the CommonJS build (e.g. for Jest's ES module mode with jsdom), so an import and a `require()` get one copy, and the `browser` field replaces it with the ES module build for a bundler which reads the field (e.g. esbuild, Wrangler, and Metro for the web without `react-native`), which esbuild and Wrangler still tree-shake.
  - The folders of the ES module builds (`dist/es5/mod` and `dist/es6/mod`) have a `package.json` with `"type": "module"` (and `"sideEffects": false`, the package's version and its `dependencies`), so a tool which uses Node's rules to tell whether a `.js` file is an ES module (e.g. Jest's ES module mode) loads them as ES modules. The `dependencies` are there for Module Federation, as webpack before 5.97 reads from them which version of a shared ts-utils this package needs.
  - Each condition also selects the build of ts-utils for its version, which leaves out the polyfills of the functions which that version and the versions before it added, e.g. with this change alone (see [#590](https://github.com/nevware21/ts-async/issues/590) for the current sizes) an esbuild bundle that creates one promise with `createPromise` is 11,187 bytes minified with the `es2015` condition (5,378 gzipped), 11,190 with `es2020`, and 11,121 with `es2022` or `esnext`, instead of 12,570 bytes (5,779 gzipped) without a condition. The new "Using the ES2015 Build" section of the README gives the option for Vite, webpack, esbuild, Rollup and Metro.
  - **Behavior changes**:
    - A bundler which reads `exports` (e.g. Vite, webpack 5, esbuild and Rollup) ignores the main fields for this package, so a config with `esnext` first in its main fields now bundles the ES5 build, unless it adds one of these conditions.
    - A project which already sets one of these conditions now uses the ES2015 build, e.g. the Angular CLI's esbuild builder, which adds the `es2020` and `es2015` conditions.
    - esbuild bundles the ES5 module build (`dist/es5/mod`) for a `require()` and for its `node` platform, where it bundled the CommonJS build (`dist/es5/main`). So code which replaces a function on the result of a bundled `require()` (e.g. in a test) no longer works, as the exports of an ES module can't be replaced: the change is ignored, or throws in strict mode.
    - The ES module build has no default export, so a default import of the package (`import tsAsync from "@nevware21/ts-async"`) only works where the CommonJS build is used (e.g. Node). It now also fails with esbuild's `node` platform (`No matching export`) and in Jest's ES module mode with jsdom (`mod/browser.js` has no default export either), which used the CommonJS build. TypeScript doesn't report it when it allows such an import (e.g. with `esModuleInterop`), so use a named or a namespace import.
    - A tool which sets none of the `module`, `react-native`, `node` and `browser` conditions gives an import the ES module build and a `require()` the CommonJS build, so a bundle which does both has two copies of the package, unless `module` is added to its conditions: esbuild's `neutral` platform (which has no main fields by default, so it couldn't resolve the package before unless they were set), and Metro for iOS or Android without the `react-native` condition, where it used the `main` field for both.
    - Vite 6 and 7 with `browser` and not `module` in `resolve.conditions` (which replaces the default conditions) also include two copies, where they used the ES module build for both: they look for the `browser` field in the `package.json` nearest to the file which imports, so for an import (`mod/browser.js`) they find the one of the ES module build's folder, which doesn't have it, and use the CommonJS build. Keep `module` in the conditions (e.g. with `defaultClientConditions`).
    - Bun's `bun` target (`bun build --target=bun`), which sets the `node` condition, now bundles the CommonJS build, which isn't tree-shaken, where it bundled the ES module build: add `--conditions=module`.
    - A tool which makes an import map, so a browser loads the package as ES modules without a bundler, and which sets `browser` and not `module`, now needs to apply the package's `browser` field, which replaces the CommonJS build that `mod/browser.js` loads with the ES module build. `@jsenv/importmap-node-module`, which doesn't support an object `browser` field, mapped the package to `dist/es5/mod/ts-async.js` (from the `module` field) with its default conditions, and now maps it to `mod/browser.js`, which the browser can't load, as for ts-utils (from v0.21.2): add `module` to its conditions.
    - The `package.json` of the ES module builds' folders is the nearest one of their files, so a tool which reads it now treats them as files of an ES module package. The ts-utils 0.21.2 changelog lists the effects of its same change on webpack and Rspack (which treat the files as `javascript/esm`) and Nuxt's server build, and how to undo them. Its `javascript/auto` rule for `license-webpack-plugin`, which otherwise leaves the package out of its license file with webpack's production settings, only matches ts-utils: use `{ test: /@nevware21[\\/]ts-(async|utils)[\\/]dist[\\/].*\.js$/, type: "javascript/auto" }` for both packages. Vitest 1 and 2 (and 3 with Vite 5), which loaded the CommonJS build of this package with Node, now load its ES module build, which has no default export, so a default import of the package is `undefined` in their tests, as for ts-utils (`vi.spyOn()` on a namespace import of the package throws with both builds). A dependency which Node loads in these tests (a CommonJS or an ES module one) still uses the CommonJS build, as Node does for both `require()` and `import`, so it has its own copy of this package, e.g. a test's `setCreatePromiseImpl()` doesn't change it.
    - That `package.json` has no `name`, as for ts-utils, so a tool which looks for the name of the package in it doesn't find it: `@module-federation/enhanced` before 2.9.3 (e.g. 0.21.6) ignores the version of an `include` or `exclude` filter of a shared ts-async, and `esbuild-plugin-license` (1.2.3) leaves this package out of its report.
    - A file of the package can only be imported by its path with its extension (e.g. `@nevware21/ts-async/dist/es5/mod/ts-async.js`, or `@nevware21/ts-async/dist/types/ts-async.js` only for an `import type` in TypeScript, as there is no such `.js` file to run), as the `exports` map doesn't add the extension, and not with Node 12.17 to 12.19, 13 or 14.0 to 14.12, which read the `exports` map but not its `"./*"` entry, so import the package by its name (Node 13.0 and 13.1 can't load it by its name either, nor ts-utils, as they don't support conditions in an `exports` map).
  - The new `jsdelivr` field keeps the file which the jsDelivr CDN gives a script tag without a path (`https://cdn.jsdelivr.net/npm/@nevware21/ts-async`), `dist/es5/main/ts-async.js`: without the field jsDelivr uses the `browser` condition, whose `main/browser.js` a browser can't run as a script. This script needs ts-utils to be loaded before it, whose URL without a path (`https://cdn.jsdelivr.net/npm/@nevware21/ts-utils`) works again from v0.21.3, which adds the same field ([ts-utils#730](https://github.com/nevware21/ts-utils/issues/730)).
  - The new `esnext:module` field has the same file as the `esnext` field, `dist/es6/mod/ts-async.js`, as in ts-utils, so a tool which doesn't read `exports` and has `esnext:module` in its main fields uses the ES2015 build of both packages.
  - The ES2015 bundles (`bundle/es6`) now include the ES2015 build of ts-utils, where they included its ES5 build, as the Rollup config never selected the `esnext` main field for them (it compared the whole output path with `"es6"`), and a bundler ignores the main fields of ts-utils, which has an `exports` map since v0.21.0. So they no longer include ts-utils' polyfills of the ES2015 functions, e.g. with this change alone `bundle/es6/umd/ts-async.min.js` is 20,785 bytes instead of 21,745 bytes (9,038 instead of 9,456 gzipped). The minifier now also doesn't give the `let` variable of a loop the name of a parameter or variable of its function, which Safari 10 rejects ([ts-utils#732](https://github.com/nevware21/ts-utils/issues/732)), as these bundles now have such loops; none of them had this problem, and `npm run size-check` now checks for it.
  - The size checks (`npm run size`) are now in `.size-limit.cjs`, as the checks of the ES2015 build set the conditions of esbuild. The `es6-full` and `es6-zip` checks bundle the ES2015 build with the `es2015` condition, so with the ES2015 build of ts-utils, where they bundled the ES5 build of ts-utils (with this change alone 20,694 instead of 22,106 bytes minified, and 9,273 instead of 9,790 gzipped), so their limits are lowered from 22.5 kB and 10 kB to 21 kB and 9.5 kB. The new `es2020`, `es2022` and `esnext` checks bundle it with those conditions, with the same limits. The checks no longer run the bundles in headless Chrome to give a running time, which no limit used.
  - `npm run size-check` also runs `lib/test/package-exports-check.js`, which checks the `exports` map, the `browser` field and the files which the build adds for them, that the `@nevware21/ts-utils` dependency needs at least v0.21.2 and that the ES2015 build isn't a copy of the ES5 build, how Node (with each of these conditions and without one), Rollup and esbuild (for its browser, node and neutral platforms, with and without the `module` condition, and with `react-native`) resolve the package through them from a copy installed in `node_modules`, and which builds of each package a bundle includes (of an `import` with Rollup, and of an `import` and a `require()` with esbuild).
- [#590](https://github.com/nevware21/ts-async/issues/590) [Feature] Leave the polyfill promise out of a bundle of the ES2015 build that creates one promise, and check the size of such a bundle
  - The ES2015 build no longer includes the `createAsyncPromise` fallback of `createNativePromise`, the default of `createPromise`, as every ES2015 runtime has a `Promise` class. An esbuild bundle that creates one promise with `createPromise` is now 2,247 bytes minified with the `es2015` condition (1,169 gzipped) instead of 11,187 (5,378), and 2,250 with `es2020`, `es2022` or `esnext`. This also applies to `createNativePromise`, to the resolved and rejected helpers of both and to `createTimeoutPromise`. The other functions that create or wait for a promise (e.g. `createAllPromise`, `doAwait` and `createTaskScheduler`) still include this package's own promise implementation, so a bundle that uses one of them is about the same size as before (the bundles of the whole ES2015 build are about 90 bytes larger). See [Using the ES2015 Build](./README.md#using-the-es2015-build).
  - The ES5 build, which is used without a condition, keeps the fallback, so it still works on a runtime without a `Promise` class, and a bundle of it that creates one promise is about the same size as before (12,560 bytes minified, 5,760 gzipped).
  - **Behavior change**: on a runtime without a `Promise` class (or where the global `Promise` isn't a function) `createNativePromise` and each function that uses it now throw a `TypeError` (`Promise: not supported by this runtime`) in the ES2015 build (`dist/es6` and `bundle/es6`): the native helpers, the default helpers (e.g. `createPromise`), `createTimeoutPromise`, the `queue()` function of a task scheduler, and `arrForEachAsync`, `iterForOfAsync` and `doWhileAsync` as soon as they have to wait for a promise or another thenable (from the callback, the `isDone` function or the `next()` function of the iterator). Use the ES5 build there, or call `setCreatePromiseImpl(createAsyncPromise)` first, which changes all of these except `createNativePromise` and the native helpers. When a `Promise` class is added later (e.g. by a polyfill), the next call uses it.
  - On a runtime without a global object (no `globalThis`, `self`, `window` or `global`) the ES2015 build now uses the runtime's `Promise` class, and recognizes its promises (e.g. `createResolvedPromise` returns them unchanged), instead of the fallback that it no longer has. The ES5 build still uses its fallback there.
  - With both builds, a bundle that doesn't use `PolyPromise` no longer includes the lookup of its `Symbol.toStringTag`, which a bundler couldn't tell was unused, and the name of the unhandled rejection event is now a constant instead of the result of a call, which every bundle kept.
  - The build now preprocesses the source for each of its targets with `@nevware21/ts-preproc`, as ts-utils does, so code between `//#if ES_VERSION < 2015` and `//#endif` is only in the ES5 build. The preprocessor's `prod` definition, which was its default and was empty, is replaced with `es5` (now the default) and `es6`. The lint fix, which runs on the preprocessed source, no longer removes the trailing spaces of comments, which `ts-preproc` needs to restore the source.
  - The new `es5-create-promise` and `es6-create-promise` size checks, and their `-zip` versions, limit the size of a bundle that creates one promise for the ES5 build (12.75 kB, 6 kB gzipped) and the ES2015 build (2.5 kB, 1.25 kB gzipped), and `npm run size-check` runs the ES2015 bundles without a `Promise` class, and without a global object.
- [#615](https://github.com/nevware21/ts-async/issues/615) [Feature] Turn the detection of fake timers off by default, so only a test that needs it enables it
  - **Behavior change**: this library no longer checks for Sinon-style fake timers (a patched `setTimeout` with a `.clock` property) unless `setDisableFakeTimersDetection(false)` is called, which also works with v0.7.0. So `createAsyncPromise` without a timeout above zero (and a sync chain longer than `setMaxSyncPromiseChainDepth`) always runs its callbacks from a microtask, where it used a `0ms` timeout while `setTimeout.clock` existed, also when other code than a test added it. `setDisableFakeTimersDetection()` and `setDisableFakeTimersDetection(undefined)` now restore this new default. `createPromise` (with its default implementation) and `createNativePromise` only used the detection on a runtime without a `Promise` class.
  - A test with fake timers must now call `setBypassLazyCache(true)` from `@nevware21/ts-utils`, as this library's own tests do, so the current `queueMicrotask` is used. Without it, when a promise first uses a faked `queueMicrotask` (which Sinon 19 and later fake by default), the callbacks of later promises which run from a microtask never run once that clock is restored. The detection hid this. With it, `clock.tick()` runs the callbacks also without the detection, and can run a whole chain where each callback waited for its own timeout.
  - A test whose fake timers don't include `queueMicrotask` (Sinon 18 and earlier by default, and every version in a web worker), and which relies on `clock.tick()` to run the callbacks, must enable the detection. So must a test which expects each callback of a chain to wait for its own timeout, and one with a callback that runs the clock itself (e.g. it calls `clock.tick()`), as Sinon then runs its faked microtasks, including that callback, again and again. When more than about 1000 faked microtasks run without the clock moving on (e.g. one `clock.tick()` runs a long chain), Sinon throws an error, unless the test raises its `loopLimit` option.
  - A callback of `createAsyncPromise` without a timeout above zero that waited for a fake clock was lost when the test ended without ticking it, which made later tests hang (e.g. the offline channel tests of Application Insights with v0.6.0 and v0.7.0). This no longer happens unless `queueMicrotask` is also faked or the detection is enabled. See [Fake Timer Detection](./docs/README.md#fake-timer-detection).
  - The minimum `@nevware21/ts-utils` version is now 0.21.4, which no longer keeps a faked `queueMicrotask` once `setBypassLazyCache(false)` turns the bypass off ([ts-utils#738](https://github.com/nevware21/ts-utils/issues/738)): with 0.21.3 the callbacks which run from a microtask never ran after such a test.
  - The unhandled rejection event in Node is now emitted with the `getProcess()` function that ts-utils 0.21.4 adds, instead of the global `process` by its name. So webpack 4 and Browserify no longer add their `process` shim to a bundle because of this package (e.g. a webpack 4 bundle that uses `createAsyncPromise` is 29,484 bytes instead of 31,141), and the event is still emitted when the global `process` was removed after ts-utils first used it, where a `ReferenceError` was thrown from a timer. ts-utils keeps the `process` that it first used (unless `setBypassLazyCache(true)` is on), so one that replaces it later isn't used for the event. When ts-utils first uses it while a test has replaced or removed the global `process`, the test must call `getProcess(false)` and then `isNode(false)` of ts-utils after restoring it, while the bypass is off.
- [CHORE] Update the minimum `@nevware21/ts-utils` version from 0.21.0 to 0.21.3 ([#614](https://github.com/nevware21/ts-async/pull/614))
  - ts-utils 0.21.1 fixes the type of `arrEvery`, which ts-async doesn't use.
  - ts-utils 0.21.2 adds the `browser` condition and the `package.json` of its ES module builds' folders, which the `exports` of this package now matches (see #587), fixes the results of the functions annotated with `#__NO_SIDE_EFFECTS__` in a Rollup or Vite bundle, and its ES2015 and later builds no longer export the `poly*` functions, which ts-async doesn't use, so there are no ts-async source changes.
  - ts-utils 0.21.3 adds a `jsdelivr` field, as this package has (see #587), and its `exports` map and `browser` field are unchanged. This package now also loads when a page or another library has added a `get`, `set`, `value` or `writable` property to `Object.prototype`, where it threw while loading ([ts-utils#733](https://github.com/nevware21/ts-utils/issues/733)), but creating a promise still throws there with `value`, `writable` or a `set` that isn't a function (e.g. `1`), and with `get`, or a `set` that is a function, only `new PolyPromise()` does (which is also the `Promise` that the polyfills add).
  - The size checks of the ES5 build are 33 to 41 bytes smaller (e.g. `es5-full` is 23,164 bytes, was 23,197), except `es5-zip`, which is 13 bytes larger (9,814, was 9,801).
- [#588](https://github.com/nevware21/ts-async/issues/588) [BUG] Handle every element in the all, allSettled, race and any helpers, so `createAllPromise([ p, 0 ])` keeps the falsy value `0` as `Promise.all` does ([#593](https://github.com/nevware21/ts-async/pull/593))
  - **Behavior changes**:
    - The all helpers now keep every element of the input in its place, including a falsy value such as `0`, `""`, `false`, `null` or `undefined`: `createAllPromise([ p, 0 ])` resolves to `[ v, 0 ]`, as `Promise.all` does, where it resolved to `[ v ]`. The allSettled, race and any helpers read a hole in a sparse array as `undefined`, as the native helpers do, instead of skipping it ([#591](https://github.com/nevware21/ts-async/issues/591)).
    - The all helpers reject with a `TypeError` for an input that isn't iterable ("Input is not an iterable", or the runtime's own message when the native `Promise.all` is used), such as `undefined` or an iterator that isn't itself iterable, as `Promise.all` and the other helpers do, where they resolved to `[]` or walked the iterator ([#591](https://github.com/nevware21/ts-async/issues/591)).
- [#589](https://github.com/nevware21/ts-async/issues/589) [Feature] Support TypeScript versions before 4.5 in the published types ([#595](https://github.com/nevware21/ts-async/pull/595))
  - The published types now compile with TypeScript 3.6 and later, also with `skipLibCheck` off; previously TypeScript before 4.5 failed with "Cannot find name 'Awaited'". Through the `typesVersions` field in `package.json`, TypeScript 4.1 to 4.4 are given `dist/types-ts4.4/ts-async.d.ts` and earlier versions `dist/types-ts4.0/ts-async.d.ts`, copies of the types that resolve an `any` input to the all and allSettled helpers to an array; in the copy for TypeScript before 4.1, which can't read a recursive type, `AwaitedValue` unwraps one level of promise. See [TypeScript Type Definitions](./README.md#typescript-type-definitions) in the README.
  - With `skipLibCheck` on, which v0.7.0's types needed on these versions, the results of the race and any helpers were `any` (and those of the allSettled helpers `IPromiseResult<any>[]`); they now have their types, which can make code that used them as `any` fail to compile (see Breaking changes).
- [#591](https://github.com/nevware21/ts-async/issues/591) [BUG] Reject the any helpers with the runtime's `AggregateError` ([#598](https://github.com/nevware21/ts-async/pull/598))
  - **Behavior changes**:
    - When every promise passed to the any helpers (`createAnyPromise`, those of the async, idle and sync implementations, `PolyPromise.any`, and the native helper on a runtime without `Promise.any`) rejects, they now reject with the runtime's `AggregateError` when it has one, as `Promise.any` does (when creating one with it doesn't throw, as a page may have a global of that name that isn't a constructor, e.g. an element with this id in an older browser); previously they looked up a global named `AggregationError`, which no runtime defines, so they always rejected with the package's own error class, which is now also named `"AggregateError"` instead of `"AggregationError"`. As before, its `errors` property holds the rejection reasons.
    - The message of the error is now `"All promises were rejected"`, the message of `Promise.any` in V8, where it was the rejection reasons converted to a string (e.g. `"rejected1,rejected2"`). Converting them threw a `TypeError` for a reason that can't be converted to a string (e.g. an object created with `Object.create(null)`), so in most cases the promise never settled and the error was reported as an unhandled rejection; the package's own error class no longer converts them.
- [BUG] Write only ES5 syntax in the minified ES5 bundles, don't create globals in the minified bundles, and load and run the polyfill bundle on runtimes without a `Promise` ([#599](https://github.com/nevware21/ts-async/pull/599))
  - The minified ES5 bundles (`bundle/es5/umd/ts-async.min.js`, `bundle/es5/iife/ts-async.min.js` and `bundle/es5/ts-polyfills-async.min.js`) no longer contain arrow functions, which the minifier wrote as it read its input as an ES module, so they parse on ES5 runtimes. The unminified bundles and `dist/es5` were not affected.
  - **Behavior changes**:
    - The minifier also treated the top level of the bundles as module scope, so the minified bundles declared their internal variables as globals: v0.7.0's `bundle/es5/iife/ts-async.min.js` created 241 such globals and `bundle/es5/ts-polyfills-async.min.js` 172 (besides the globals that the unminified bundles also create), and the minified UMD bundles created `n` and `t` (`bundle/es5/umd/ts-async.min.js`) or `t` and `e` (`bundle/es6/umd/ts-async.min.js`). The minified bundles now only create the globals that the unminified bundles do, and keep their `"use strict"` directive.
    - The polyfill bundle (`bundle/es5/ts-polyfills-async.js` and `bundle/es5/ts-polyfills-async.min.js`) now loads on a runtime without a `Promise` class (e.g. Internet Explorer 11) and installs `PolyPromise` as the global `Promise` there; previously it threw a `ReferenceError` ("Promise is not defined") while loading, as it read the `Promise` name directly. As such a runtime also has no `queueMicrotask`, the polyfill also has the `scheduleMicrotask()` function of ts-utils schedule with a timer, which would otherwise schedule with the installed `PolyPromise` class, whose chained operations it schedules, so none of them would run. It does the same on a runtime whose `Promise` class has no `resolve`, where it adds its own `Promise.resolve`, which also schedules with `scheduleMicrotask()`. On a runtime without a global object (no `globalThis`, `self`, `window` or `global`) the polyfill reads the `Promise` class through its name: it adds the missing static functions to it, or, as it can't install `PolyPromise` without a global object, throws a `TypeError`; it threw a `ReferenceError` without a `Promise`.
    - On a runtime with a `Promise` class the polyfill bundle now adds `Promise.resolve` and `Promise.reject` when they are missing. It added them under the wrong names, `Promise.resolved` and `Promise.rejected`, to every `Promise` class (including a complete native one); these are no longer added.
    - The `state` property of each `PolyPromise` instance is now configurable, so an older copy of this package (e.g. v0.7.0, or v0.5.5, which Application Insights 3.4.1 bundles) works once the polyfill installs `PolyPromise` as the global `Promise`: its `createNativePromise` defines the `state` of each promise it creates, which threw a `TypeError` ("Cannot redefine property: state") from its `createPromise` and all helpers.
    - When the global `Promise` is a class whose promises already have their own `state` property, such as the `PolyPromise` class that the polyfill installs, `createNativePromise` (and so the native helpers, and the default helpers while they use the native implementation) returns its promises with their own `state`, where it threw a `TypeError` ("Cannot redefine property: state").
  - `npm run size-check` now also parses each file of the ES5 bundles and of `dist/es5` as ES5 and checks that its code doesn't use an ES2015+ function (e.g. `Object.assign` or `Array.prototype.includes`) or read an ES2015+ global (e.g. `Set`) without a `typeof` check of it, and loads each ES5 bundle on a runtime without the ES2015+ globals, including each minified ts-async bundle after the minified polyfill bundle and the polyfill bundle on a runtime whose `Promise` doesn't have `allSettled` or any static function or without a global object, and each ES2015+ bundle, checking that each bundle keeps its `"use strict"` directive, only adds its own globals and doesn't add a static function to the `Promise` class that the native class doesn't have.
- [BUG] Follow thenables in the resolved helpers, and wait for each element of the all, allSettled, race and any helpers, as the native helpers do ([#600](https://github.com/nevware21/ts-async/pull/600))
  - **Behavior changes**:
    - The resolved helpers return the value unchanged only when it is a promise, meaning a native `Promise` or an object or function with `then()`, `catch()` and `finally()` functions. Any other thenable, such as an object with only a `then()` function, is now followed by a new promise so the result has `catch()` and `finally()` (a new native promise, from the native helper or from the default helper while it uses the native implementation, only has `finally()` on ES2018 and later); previously the thenable itself was returned. A native promise is still returned unchanged on runtimes before ES2018, where it has no `finally()`, as `Promise.resolve()` does, and as with `Promise.resolve()` a primitive value is never returned unchanged, even when its prototype has these functions.
    - Following a thenable calls its `then()` function: within the call for the async, idle and sync helpers and `PolyPromise.resolve` (which the polyfill installs as the global `Promise` on runtimes without one), and in a microtask for the native helper and for the default helper while it uses the native implementation (its default), as `Promise.resolve()` does; without a native `Promise` the native helper also calls it within the call. So a thenable that starts its work when `then()` is called now starts it, and a thenable that rejects without a rejection handler now reports an unhandled rejection. When the native implementation follows a thenable, the `state` of the new promise is `"resolved"` from the start, as for any native promise resolved with a thenable, where the other implementations report `"resolving"` until the thenable settles.
    - To find out whether a value is a promise the resolved helpers read its `then`, `catch` and `finally` properties at most once each (none of them for a native `Promise`), and following a thenable reads `then` again, so the `then` of a thenable is read twice where `Promise.resolve()` reads it once; previously a thenable was returned after reading `then` once.
    - A value whose `then`, `catch` or `finally` property throws when read is resolved like any other value; previously the helper threw when reading `then` threw (`catch` and `finally` weren't read). Resolving it reads `then` again, so the new promise rejects with the thrown error when that read also throws (as `Promise.resolve()` does for a `then` property that throws), and otherwise follows the thenable (e.g. when only reading `catch` or `finally` throws).
    - A promise created by the async, idle or sync helpers or by `PolyPromise` now rejects with a `TypeError` ("Promise: chaining cycle detected") when a thenable it follows resolves it with a thenable that it is already following (e.g. a thenable whose `then()` resolves with the thenable itself), as Promises/A+ (3.6) encourages; previously following the thenable again recursed until the stack overflowed, or never settled when the thenable resolved later. The check compares the thenables by identity, once `then` has been read and is a function (so a thenable that removes its `then()` before resolving with itself is fulfilled with itself), and so it also rejects a thenable that is reached again but would resolve differently when it is followed again (e.g. one whose `then()` resolves with a value the second time it is called), which a native `Promise` follows again; the promise keeps the thenables it has followed until it settles, in a `Set` when the runtime has one (otherwise, or when the global `Set` isn't a working `Set`, e.g. a page's own function named `Set` that needs an argument or whose instances don't keep their values, in a polyfill with the `add` and `has` functions of a `Set`, which keeps them in an array; a `Set` that throws when a later thenable is added rejects the promise with its error), so that checking a long chain of thenables doesn't slow down as it grows. A native `Promise` (and so the native helper, and the default helper while it uses the native implementation) never settles in this case, and when the thenable's `then()` resolves it synchronously, the native `Promise` follows the thenable again in a new microtask each time, which blocks the event loop.
    - The all, allSettled, race and any helpers (the default helpers, those of the async, idle and sync implementations, `PolyPromise`, and the native helpers on a runtime without the native function) now wait for each element as the native helpers do with `Promise.resolve(element)`. Only the first call of the callbacks that an element's `then()` makes is used, where each call was counted, so `createAllPromise([ { then: (resolve) => { resolve(1); resolve(2); } }, slowPromise ])` resolved to `[ 2 ]` without waiting for `slowPromise`, and `createAnyPromise` rejected when an element rejected twice. An error thrown by an element's `then()`, or when reading its `then` property, rejects that element, where it rejected the helper's promise and stopped reading the input: the allSettled helpers report it as `{ status: "rejected" }` and the any helpers keep it in their `AggregateError`. As with the native helpers, which call the `then()` of a native `Promise` directly, an error from a native `Promise` element still rejects the helper's promise. A thenable that an element resolves with is also followed, so the all and allSettled helpers resolve to its value, where they kept the thenable (as with the native helpers, the value of a native `Promise` is used as it is).
      - The `then()` of an element is still called directly, while the input is read, so its result is used as soon as it settles, whichever implementation creates the helper's promise. So `createAsyncRacePromise([ { then: (resolve) => resolve(1) }, 2 ])` still resolves to `1`, where `Promise.race` resolves to `2` as it calls the `then()` of a thenable that isn't a native `Promise` in a later microtask. A thenable element that resolves with itself (or with a thenable that leads back to it) is rejected with a `TypeError`, where the all and allSettled helpers used the thenable as the value and `Promise.all` follows it forever.
    - An element that is a primitive value is used as it is, also when its prototype has a `then()` function, which the helpers called, so they waited for it.
    - An element that settles while the input is being read (a value, or a settled promise of the sync implementation) is used once the whole input has been read, so an error while reading the input (e.g. a generator that throws after yielding a value, or a native `Promise` element whose `then()` throws) rejects the promise, as with the native helpers, where the race and any helpers settled with the earlier element.
- [BUG] Set the `state` of a native promise from the call that settles it, and use the timeout and the fallback of the native helpers when there is no usable native `Promise` ([#601](https://github.com/nevware21/ts-async/pull/601))
  - **Behavior changes**:
    - On a runtime without a native `Promise`, `createNativePromise` and the native helpers now pass their `timeout` to the `createAsyncPromise` fallback, which uses it to schedule the chained operations as documented; previously the timeout was ignored there. This also applies to the default helpers (`createPromise`, `createResolvedPromise`, `createRejectedPromise`, `createAllPromise`, `createAllSettledPromise`, `createRacePromise` and `createAnyPromise`) while they use the native implementation, which is their default.
    - `createNativePromise` and the native helpers also use the `createAsyncPromise` fallback when the global `Promise` isn't a function (e.g. it was replaced with an object), where `createNativePromise` threw a `TypeError`, and the native all, allSettled, race and any helpers use their own implementation when the property of that name of the global `Promise` isn't a function, where they called it.
    - The `state` of a promise created by `createNativePromise` is set by the first call of its resolve or reject function, the only call that settles the promise, where each call set it (e.g. calling reject after resolve reported `"rejected"` for a fulfilled promise), and an executor that throws before settling the promise now reports `"rejected"`, where the state stayed `"pending"`.
- [BUG] Settle the promise of the native helpers with the native function, so the race and any helpers read the `then` property of their value once, as `Promise.race` and `Promise.any` do ([#601](https://github.com/nevware21/ts-async/pull/601), [#603](https://github.com/nevware21/ts-async/pull/603))
  - **Behavior changes**:
    - `createNativeRacePromise` and `createNativeAnyPromise` now read the `then` property of the value that they resolve with once, as the native functions do. They followed the native function's promise with a new promise, which read it again, so a value whose `then` getter only returns a function on a later read was followed as a thenable, where the native function resolves with the value itself.
    - `createNativeAllPromise`, `createNativeAllSettledPromise`, `createNativeRacePromise` and `createNativeAnyPromise` now call the native function with a constructor that creates its promise with `createNativePromise`, so the native function settles the promise that the helper returns, in the same microtask as its own promise would settle, where the helper's promise settled a microtask later. So the `state` of the promise for an empty input is already final when it is returned (e.g. `"resolved"` for `createNativeAllPromise([])`, as `Promise.all([])` is already fulfilled), where it was `"pending"` until a later microtask. When the global `Promise` class has functions that don't create their promise with the constructor that they are called with (e.g. `PolyPromise`, which the polyfill installs as the global `Promise` on a runtime without one), or that create it with an executor that doesn't take the resolve and reject functions and settle it themselves (e.g. `Promise.all` of es6-promise), or a function throws (also a falsy value, or when reading it throws), its promise or error is still followed by a new promise, so its `state` is still set. The constructor also has the class's `reject` function (e.g. lie's `Promise.all` rejects an input that isn't an array with it), and its `resolve` function calls the class's one, which is read once, as the native functions read it.
- [CHORE] Update the minimum `@nevware21/ts-utils` version from 0.20.1 to 0.21.0 ([#603](https://github.com/nevware21/ts-async/pull/603))
  - There are no ts-async source changes, and the bundle sizes change by less than 0.05 kB.
- [BUG] Call the executor of a promise, the creator of `createPromise` and the callbacks of `arrForEachAsync` and `doWhileAsync` without reading their `call` property ([#604](https://github.com/nevware21/ts-async/pull/604))
  - **Behavior changes**:
    - `createAsyncPromise`, `createIdlePromise`, `createSyncPromise` and `PolyPromise` now call their executor with the `fnCall()` function of ts-utils, which uses the runtime's `Function.prototype.call`, as a native `Promise` calls its executor. So an executor that has its own `call` property (e.g. a function with a static member named `call`) is called, where that property was called instead, and its result or error was used (e.g. its error rejected the promise).
    - `createPromise` calls the creator set with `setCreatePromiseImpl`, and `arrForEachAsync` and `doWhileAsync` call their callback and done check functions, in the same way. The `this` value of each call is unchanged.
- [BUG] Wait for a thenable in `doAwait`, `doFinally` and `finally()` as `await` does, reading its `then` property once ([#605](https://github.com/nevware21/ts-async/pull/605))
  - **Behavior changes**:
    - The `finally()` of the async, idle and sync promises and of `PolyPromise` now passes on the value (or throws the reason) of the promise when `onFinally` returns a thenable that isn't a promise (one without a `catch()` function) whose `then()` doesn't return a promise, or calls a callback before it returns (e.g. `{ then(resolve) { resolve(); } }`, or one whose `then()` returns itself), as the native `finally()` does; the promise was resolved with the result of that `then()` (e.g. `undefined`), so a rejected promise could be fulfilled, and its reason was thrown to the thenable.
    - When the `then()` of a thenable that isn't a promise (one without a `catch()` function, e.g. `{ then: (resolve) => resolve() }`) doesn't return a promise, or calls a callback before it returns, `doAwait` and `doFinally` (and so `doAwaitResponse`) now return a new promise, which calls the callbacks with the value or reason of the thenable (after waiting for a promise that it resolves with) and is settled with their result, as `await` does. They returned the result of its `then()`, e.g. `undefined` or the thenable itself, and an error from a callback was thrown to the thenable, so with the promise of a jQuery Deferred before 3.0, whose `then()` doesn't catch it, it was thrown to the caller of `resolve()` or `reject()` and the result never settled (or to their caller, when the Deferred had already settled). When its `then()` returns a promise (a native promise, or one with a `catch()` function), and no callback is called before it returns or while the properties of that promise are read, that promise is still the result and no new promise is created, and the callbacks return the result of `resolveFn` or `rejectFn` to it. Only the first call of its callbacks is used, where they were called each time its `then()` called them (also from within a callback), and an error that its `then()` throws before calling either now calls `rejectFn` (or rejects the promise that `doFinally` returns), where it was thrown to their caller, and one that it throws after calling one is ignored, as for `await`, where it was also thrown to their caller. Its `then()` always gets a reject callback, so without a `rejectFn` (or for a thenable that `onFinally` returns), calling it rejects the result with its reason, as for `await`, where it was passed `undefined`, so calling it threw a `TypeError`. A promise (a native promise, or an object or function with `then()` and `catch()` functions, such as a jQuery 3 Deferred or the promise of another library without `finally()`) is still waited for with its own `then()` (or its own `finally()`, for `doFinally`, which still simulates it with `then()` when it has none, and now also when its `finally` property is truthy but isn't a function, e.g. `1`, where it threw a `TypeError`). An object with `then()` and `finally()` but no `catch()` function is waited for with its `then()`, so `doFinally` no longer calls its `finally()`.
    - `doAwait`, `doFinally`, `finally()`, `doWhileAsync` and the task scheduler now read the `then` property of a value once to check whether it is a thenable and to call it, as `await` does, where they read it up to three times (five times in `doWhileAsync`, the task scheduler and `doAwait` with only a `finallyFn`, and more when its `then()` returns the thenable itself). When its `then()` returns the thenable itself, they read it a second time, to check whether that is a promise, where `await` reads it once. An error from reading it now calls `rejectFn` (or rejects the promise that `doAwait`, `doFinally` and `doWhileAsync` return), where it was thrown to their caller.
    - As for `await`, a primitive value is never a thenable for these functions and `iterForOfAsync`, even when its prototype has a `then()` function (e.g. `String.prototype.then`), so `doAwait("value", callback)` calls the callback synchronously with the value, and `iterForOfAsync` returns the value that stops it (e.g. `-1`) as it is, where it returned a promise that settled as that `then()` decided (e.g. with `undefined`, or never).
    - `doWhileAsync` waits for a thenable that isn't a promise when the `isDone` function returns one, where it used the result of its `then()` (e.g. `undefined`, so it took it as not done and kept calling the callback), and `iterForOfAsync` waits for one that the `next()` of the iterator returns, as `for await` does, where it returned `undefined` without waiting: when its `then()` called back later, after the first `next()` (calling the callback only with the first value, later), and when it called back at once, without waiting for a promise that the callback returned.
  - The new promise is a sync promise, so the callbacks are still called as the thenable calls them (before `doAwait` returns, when its `then()` calls them at once or throws), also on a runtime without a native `Promise`, unless the thenable resolves with a promise, which is waited for, or the sync promise chain is already at its maximum depth (see `setMaxSyncPromiseChainDepth`), where they are called in a microtask, or, only when the detection of fake timers is enabled and they are active, in a 0 ms timeout, which runs when the clock is advanced (see [#615](https://github.com/nevware21/ts-async/issues/615)). So a long chain of thenables that call them at once (e.g. in `doWhileAsync` or `iterForOfAsync`) no longer overflows the stack when about 2.5 kB of stack is free for each level of that depth, so about 500 kB for the default depth of 200 (about half of Node's default stack): in Node with its default stack, such a `doWhileAsync` loop completes 20000 iterations, where it overflowed after about 1250. With less free stack (e.g. when the chain starts deep in the stack), or with the guard disabled (`setMaxSyncPromiseChainDepth(0)`), the stack can still overflow, and the promise then stays pending, as the error is swallowed, as for a long chain of sync promises. When the result of `doAwait` for such a thenable isn't used and it rejects without a `rejectFn`, the new promise reports an unhandled rejection, as a native promise does. The minified bundles grow by about 0.5 kB (0.25 kB gzipped), and a bundle that only uses `doAwait`, `doAwaitResponse` or `doFinally` now includes that sync promise, which adds about 8.7 kB (3.9 kB gzipped).
- [BUG] Don't close an iterator in the minified bundles when reading the `value` of its result throws ([#614](https://github.com/nevware21/ts-async/pull/614))
  - With the minified bundles (the `umd` and `iife` `ts-async.min.js` of both `bundle/es5` and `bundle/es6`) the all, allSettled, race and any helpers (the native ones only where the runtime doesn't have the native function) rejected, but also called the `return()` of the iterator, which a native `Promise.all` and the unminified bundles don't do, as the minifier moved reading the `value`. So did the `Promise.all` and `Promise.allSettled` that `bundle/es5/ts-polyfills-async.min.js` adds to a `Promise` class without them. The minifier now takes reading a property as code that can have side effects, so it no longer moves reading the `value`, and `npm run size-check` checks that these bundles don't close such an iterator.

# v0.7.0 Dec 3rd, 2026

## Changelog

- [#527](https://github.com/nevware21/ts-async/pull/527) [Feature] Add `setMaxSyncPromiseChainDepth` to cap synchronous promise chain depth
  - New exported function `setMaxSyncPromiseChainDepth(maxDepth?: number)` allows configuring the maximum number of synchronous `.then()` continuations that may execute in a single turn before the chain is deferred via a microtask hop. Defaults to 200.
  - **Behavior change**: deep synchronous promise chains (longer than the configured max depth) will yield asynchronously once the limit is exceeded, meaning a `createSyncPromise`/`createSyncResolvedPromise` chain may remain pending temporarily for very deep/recursive chains.
  - Pass no argument (or `undefined`) to reset back to the default depth.
- [#528](https://github.com/nevware21/ts-async/pull/528) [BUG] Fix unbounded loop in timeout normalization and long-chain timeout propagation
  - `_normalizeTimeoutValue` unwrapped nested array timeout values with no iteration cap; a self-referential array (e.g. `const a: any[] = []; a[0] = a;`) passed as a timeout would loop forever. The unwrap loop is now capped at 5 iterations, falling back to the default timeout if no numeric value is found within that bound.
  - `createAsyncPromise` was re-wrapping the raw (potentially array) timeout as the chained promise's additional args on every `then()`/`catch()`/`finally()` link, growing an extra array-nesting level per link. Combined with the new depth cap this silently dropped an explicit timeout after ~5-6 chained calls. Fixed by normalizing the timeout once before it is stored, matching the existing `createIdlePromise` pattern, so nesting never exceeds one level regardless of chain length.
- [#532](https://github.com/nevware21/ts-async/pull/532) [Feature] Add `setDisableFakeTimersDetection` to allow opting out of Sinon fake-timer fingerprinting
  - New exported function `setDisableFakeTimersDetection(disable?: boolean)` allows a consumer to force the library's internal Sinon-fake-timer detection (a patched `setTimeout.clock` fingerprint used to decide whether deferred continuations use a `0ms` timeout or a microtask) to always report "not present", so deferred work always uses a real microtask.
  - Default behavior (detection enabled) is unchanged when never called, or called with `undefined`. Any other value is coerced via `!!`.
  - See [Fake Timer Detection](./docs/README.md#fake-timer-detection) for full details and side effects.
- [#577](https://github.com/nevware21/ts-async/issues/577) [BUG] Follow the Promises/A+ 2.3 resolution procedure when resolving thenables ([#579](https://github.com/nevware21/ts-async/pull/579))
  - Fixes async, idle and sync promises and `PolyPromise` never settling when a thenable's `then()` threw or when a promise was resolved with itself.
  - Resolving a promise with itself now rejects with a `TypeError` ("chaining cycle detected") instead of staying pending forever, this includes resolving a `PolyPromise` with itself.
  - A thenable whose `then` getter or `then()` call throws now rejects the promise with the thrown error, and `resolve()` no longer throws back to its caller.
  - The `then` property of a thenable is now read only once, and only the first call to the resolve or reject functions passed to a thenable's `then()` is used.
  - **Behavior change**: a rejection reason that is itself a thenable now passes unchanged through `then()` when there is no rejection handler, previously the thenable was adopted and the rejection could become a fulfillment.
  - **Behavior change**: a promise returned by `then()` that is following a promise returned from its handler now reports its `state` as "resolving" (an unsettled state that moves to "resolved" or "rejected") instead of "pending".
- [#580](https://github.com/nevware21/ts-async/pull/580) [CHORE] Update the minimum `@nevware21/ts-utils` version from 0.15.0 to 0.20.1
  - There are no ts-async source changes, but as ts-utils 0.20.x is larger the full zipped bundle grows by about 0.8 kB.

For full details see [v0.6.1...v0.7.0](https://github.com/nevware21/ts-async/compare/0.6.1...0.7.0)

# v0.6.1 May 31st, 2026

## Changelog

- [#517](https://github.com/nevware21/ts-async/pull/517) [CHORE] Address issues with `/*#__PURE__*/` annotations placed inside parens causing Rolldown/Vite 8 issues
  - /* #__PURE__*/ annotations in the published ESM/ES5 bundles are positioned inside the wrapping parentheses, between the open paren and the annotated expression. Rolldown, used by Vite 8 cannot associate the annotation with the expression that follows it, so the annotation is silently ignored and dead-code elimination does not kick in for the affected values.
- [#516](https://github.com/nevware21/ts-async/pull/516) [TASK] Update changelog

For full details see [v0.6.0...v0.6.1](https://github.com/nevware21/ts-async/compare/0.6.0...0.6.1)

# v0.6.0 May 30th, 2026

## Changelog

- [#508](https://github.com/nevware21/ts-async/pull/508) [Bug] Fix `IPromise.finally()` to await returned promises per ES2018 spec
  - `Promise.finally()` was ignoring the return value of the `onFinally` callback. Per the ES2018 specification (ECMA-262 §27.2.5.3), if `onFinally` returns a promise/thenable, the resulting promise must wait for it to settle before propagating the original value or reason. If the returned promise rejects, that rejection takes precedence.
- [#488](https://github.com/nevware21/ts-async/issues/488) [CHORE] Drop Node.js 16 from CI matrix and add Node.js 24
  - Node.js 16 is end-of-life and is no longer supported by key tooling dependencies (for example `puppeteer` and `@pnpm/error` require Node.js >= 18)
- [#499](https://github.com/nevware21/ts-async/issues/499) [BUG] Fix compilation errors for consumers using ES5-only TypeScript lib settings
  - Add `/// <reference lib="es2018" />` directive to published declaration file so consumers no longer need to manually add ES2018 libs to their tsconfig
  - Add `"lib": ["es2018", "dom"]` to build and test tsconfig files
  - Add post-processing script to restore reference directive stripped by api-extractor
- [#509](https://github.com/nevware21/ts-async/pull/509) [BUG] Fix `Promise.then()` behavior to ignore non-function handlers per Promises/A+ 2.2.1
- [#511](https://github.com/nevware21/ts-async/pull/511) [BUG] Fix `doFinally` fallback to await thenables returned by `onFinally`
- [#505](https://github.com/nevware21/ts-async/pull/505) [BUG] Ensure settled tasks are removed from scheduler queues when stale timeout is disabled
- [#514](https://github.com/nevware21/ts-async/pull/514) [REFACTOR] `setTimeout` used instead of microtask queue for promise resolution[#503](https://github.com/nevware21/ts-async/issues/503)
- [#450](https://github.com/nevware21/ts-async/pull/450) [CHORE] Bump `@nevware21` components to latest recommended versions
- [#430](https://github.com/nevware21/ts-async/pull/430) [TEST] Replace `chai` with `@nevware21/tripwire` for assertion testing

For full details see [v0.5.5...v0.6.0](https://github.com/nevware21/ts-async/compare/0.5.5...0.6.0)

# v0.5.5 Jan 5th, 2026

## Changelog

- [#420](https://github.com/nevware21/ts-async/issues/420) [REFACTOR] Fix signatures to use and return IPromise interface instead of Promise
  - Add isPlainObject validation to Promise tests to ensure different Promise implementations return expected object types
- [#363](https://github.com/nevware21/ts-async/issues/363) [BUG] Fix @sinonjs/samsam dependency compatibility issue
  - Downgrade sinon from v15.0.0 to v14.0.0 to resolve optional chaining syntax parsing error in browser tests
  - This fixes karma-typescript parser error: "Unexpected token (197:30)" in @sinonjs/samsam v8.0.3
  - Now uses @sinonjs/samsam v7.0.1 which is compatible with the karma-typescript parser

For full details see [v0.5.4...v0.5.5](https://github.com/nevware21/ts-async/compare/0.5.4...0.5.5)

# v0.5.4 Dec 14th, 2024

## Changelog

- [#241](https://github.com/nevware21/ts-async/issues/241) Update dependabot.yml
- [#242](https://github.com/nevware21/ts-async/issues/242) Bump actions/checkout from 2 to 4
- [#243](https://github.com/nevware21/ts-async/issues/243) Bump github/codeql-action from 2 to 3
- [#244](https://github.com/nevware21/ts-async/issues/244) Bump actions/configure-pages from 4 to 5
- [#247](https://github.com/nevware21/ts-async/issues/247) Bump rollup-plugin-istanbul from 4.0.0 to 5.0.0 in /lib
- [#246](https://github.com/nevware21/ts-async/issues/246) Bump @types/sinon from 10.0.20 to 17.0.3 in /lib
- [#249](https://github.com/nevware21/ts-async/issues/249) Bump nyc from 15.1.0 to 17.1.0 in /lib
- [#250](https://github.com/nevware21/ts-async/issues/250) Bump @rollup/plugin-typescript from 11.1.6 to 12.1.1 in /lib
- [#251](https://github.com/nevware21/ts-async/issues/251) Bump rollup from 3.29.5 to 4.26.0 in /lib
- [#245](https://github.com/nevware21/ts-async/issues/245) Bump codecov/codecov-action from 2 to 4
- [#254](https://github.com/nevware21/ts-async/issues/254) Bump @rollup/plugin-commonjs from 25.0.8 to 28.0.1 in /lib
- [#255](https://github.com/nevware21/ts-async/issues/255) Bump @microsoft/rush from 5.140.0 to 5.140.1
- [#257](https://github.com/nevware21/ts-async/issues/257) Update to use ts-build-tools instead of local
  - [#260](https://github.com/nevware21/ts-async/issues/260) Bump @nevware21/ts-build-tools to ^0.1.3
- [#259](https://github.com/nevware21/ts-async/issues/259) Bump codecov/codecov-action from 4 to 5
- [#267](https://github.com/nevware21/ts-async/issues/267) Create FUNDING.yml
  - [#268](https://github.com/nevware21/ts-async/issues/268) Update FUNDING.yml
- [#277](https://github.com/nevware21/ts-async/issues/277) [doc] TSDoc Error During Build
  - [#280](https://github.com/nevware21/ts-async/issues/280) [doc] TSDoc Error During Build #277
- [#281](https://github.com/nevware21/ts-async/issues/281) Bump @microsoft/rush from 5.140.1 to 5.147.0
- [#282](https://github.com/nevware21/ts-async/issues/282) Bump @nevware21/ts-utils from 0.11.5 to 0.11.6
- [#283](https://github.com/nevware21/ts-async/issues/283) Fixup rollup pure warnings


# v0.5.3 Oct 27th, 2024

## Changelog

- [#237](https://github.com/nevware21/ts-async/issues/237) [BUG] Sourcemap load errors in debugger from @nevware21 dependencies
  - Also Bumps ts-utils to 0.11.5
- [#218](https://github.com/nevware21/ts-async/pull/218) Bump @nevware21/grunt-ts-plugin from 0.4.5 to 0.4.6
- [#219](https://github.com/nevware21/ts-async/pull/219) Bump @nevware21/grunt-eslint-ts from 0.2.4 to 0.2.5
- [#220](https://github.com/nevware21/ts-async/pull/220) Bump @nevware/grunt-ts-plugin and grunt-es-plugin to 0.5.0
- [#229](https://github.com/nevware21/ts-async/pull/229) chore: Update codecov uploading
- [#230](https://github.com/nevware21/ts-async/pull/230) chore: Update to auto generate docs and remove typedoc from repo
- [#228](https://github.com/nevware21/ts-async/pull/228) chore: Update to ts-utils 0.11.4
- [#231](https://github.com/nevware21/ts-async/pull/231) Exclude typedoc folder
- [#232](https://github.com/nevware21/ts-async/pull/232) update @nevware21/grunt plugins from 0.5.0 to ^0.5.1
- [#233](https://github.com/nevware21/ts-async/pull/233) Update doAwait docs
- [#234](https://github.com/nevware21/ts-async/pull/234) Typeedoc: Fixup name issue
- [#235](https://github.com/nevware21/ts-async/pull/235) Bump puppeteer from 21.6.0 to 23.4.0
- [#236](https://github.com/nevware21/ts-async/pull/236) Bump @types/chai from 4.3.20 to 5.0.0

# v0.5.2 June 27th, 2024

## Changelog

- #173 Bump @microsoft/rush from 5.120.4 to 5.121.0
- #174 Bump @microsoft/rush from 5.121.0 to 5.122.0
- #183 Bump @microsoft/rush from 5.122.0 to 5.124.6
- #210 Update Copyright message to comply with LLC operating agreement
- #195 Bump nyc from 15.1.0 to 17.0.0
- #212 Bump @nevware21/ts-utils from 0.11.2 to 0.11.3
- #213 Bump typedoc from 0.25.13 to 0.26.2
- #214 Bump @microsoft/rush from 5.124.6 to 5.129.6

# v0.5.1 Apr 16th, 2024

## Changelog

- #165 Generate single unified es module for exports
  - Minification hints and optimizations for webpack using ts-utils 0.11.2
- #162 Bump @microsoft/rush from 5.118.7 to 5.120.0
- #164 Bump @microsoft/rush from 5.120.0 to 5.120.2
- #167 Bump @microsoft/rush from 5.120.2 to 5.120.4

# v0.5.0 Mar 29th, 2024

## Changelog

- #115 [Feature] Add size tests
- #116 [Bug] createAllPromise signature is different from native Promise.all
- #117 [Feature] Add Asynchronous helper functions
- #132 [Bug] Package sizes are too large
- #148 [Feature] Add Race and Any Promise support
- #149 Update rush.json to 5.118.1
- #119 Update generation for better Tree-Shaking

# v0.4.0 Dec 13th, 2023

## Changelog

- #108 [Bug] doAwaitResponse should return / handle any additional value returned by the callback function

# v0.3.0 Aug 17th, 2023

## Changelog

- #79 [Bug] remove typescript should not be a peer dependency
- #82 Bump @nevware21/ts-utils to minimum of 0.10.0
- #81 Bump @microsoft/rush to 5.102.0
- #74 Bump @typescript-eslint/eslint-plugin from 5.62.0 to 6.1.0

# v0.2.6 June 12th, 2023

## Changelog

- #65 [Bug] Dependency @nevware21/tools-pre-proc@0.1.0 cannot be resolved

# v0.2.5 June 11th, 2023

## Changelog

- #54 Add Pre-Processor to remove _debugLog from modules
  - This removes the debug / test code from the final generated packages (resulting in smaller production bundles)
- #57 Bump @rollup/plugin-commonjs from 24.1.0 to 25.0.0 in /lib
- #60 Bump @nevware21/ts-utils min version from 0.9.5 to 0.9.7
- #61 Bump @microsoft/rush from 5.98.0 to 5.99.0
- #62 Create SECURITY.md
- #63 Add Issue Templates

# v0.2.4 Apr 25th, 2023

## Changelog

- #50 [Bug] SCRIPT5009: 'Promise' is undefined
- #52 Update ts-utils to 0.9.5

# v0.2.3 Apr 24th, 2023

## Changelog

- #47 Add alias for Promise to avoid matching "new Promise"
- #46 Bump typedoc to ^0.24.4
- #45 Update release packaging and publishing steps
- #44 Bump @microsoft/rush from 5.97.0 to 5.97.1
- #39 Bump @microsoft/rush from 5.95.0 to 5.97.0

# v0.2.2 Mar 25th, 2023

## Changelog

- #36 [Packaging] The single module file is causing some packagere issues
  - Update ts-utils version to 0.9.3
  - Update rush to 5.95.0

# v0.2.1 Mar 2nd, 2023

## Changelog

- #27 [Bug] v0.2.0 of the scheduler is throwing an error when a waited task rejects
- #28 Update to ts-utils@0.8.1

# v0.2.0 Feb 26th, 2023

## Changelog

- #23 [Feature] Migrate Promise based Task Scheduler
  - Migrated the task scheduler from internal usage to public
  - Uses promises to sequence tasks

# v0.1.2 Feb 17th, 2023

## Changelog

- #18 [Bug] Version 0.1.1 does not support resolving a promise with a promise properly.
- #20 Update Packaging to create single rollup packages

# v0.1.1 Feb 5th, 2023

## Changelog

- #12 Update prep_release target to copy README.md to npm pack
- #13 Add root coverage config
- #14 Update npm pack to also copy LICENSE file
- #15 chore: Fix worker coverage reporting.

# v0.1.0 Jan 21st, 2023

## Changelog

- #1 Initial Implementation includes
