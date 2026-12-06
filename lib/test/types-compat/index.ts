/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

// Compiled by lib/test/types-compat-check.js with the oldest and newest TypeScript versions that the
// published types support, with "skipLibCheck": false, so the build fails if they stop compiling on one
// of them. It imports the package by name, so TypeScript resolves the types as a consumer's project does,
// including the "typesVersions" field in lib/package.json. Each declaration also states its expected
// type, so a type that compiles but is wrong (e.g. a promise of a promise) fails too.

import {
    IPromise, IPromiseResult, PolyPromise, arrForEachAsync, createAllPromise, createAllSettledPromise,
    createAnyPromise, createAsyncAllSettledPromise, createAsyncPromise, createAsyncRacePromise, createIdleAnyPromise,
    createIdlePromise, createNativeAllSettledPromise, createNativeAnyPromise, createNativePromise, createNativeRacePromise,
    createPromise, createRacePromise, createRejectedPromise, createResolvedPromise, createSyncAllSettledPromise,
    createSyncAnyPromise, createSyncPromise, createSyncRacePromise, createTaskScheduler, createTimeoutPromise, doAwait,
    doAwaitResponse, doFinally
} from "@nevware21/ts-async";

declare function getCount(): IPromise<number>;

export const created: IPromise<number> = createPromise<number>((resolve) => resolve(1));
export const sync: IPromise<number> = createSyncPromise<number>((resolve) => resolve(1));
export const asyncPromise: IPromise<number> = createAsyncPromise<number>((resolve) => resolve(1), 10);
export const idle: IPromise<number> = createIdlePromise<number>((resolve) => resolve(1));
export const native: IPromise<number> = createNativePromise<number>((resolve) => resolve(1));

export const resolved: IPromise<string> = createResolvedPromise("value");
export const rejected: IPromise<number> = createRejectedPromise<number>(new Error("failed"));
export const timeout: IPromise<string> = createTimeoutPromise(10, true, "done");

export const all: IPromise<number[]> = createAllPromise([ getCount(), getCount() ]);

// The return types of the allSettled, race and any helpers use Awaited (TypeScript 4.5+)
export const allSettled: IPromise<IPromiseResult<number>[]> = createAllSettledPromise([ getCount(), getCount() ]);
export const race: IPromise<number> = createRacePromise([ getCount(), getCount() ]);
export const any: IPromise<number> = createAnyPromise([ getCount(), getCount() ]);
export const syncAllSettled: IPromise<IPromiseResult<number>[]> = createSyncAllSettledPromise([ getCount() ]);
export const syncRace: IPromise<number> = createSyncRacePromise([ getCount() ]);
export const syncAny: IPromise<number> = createSyncAnyPromise([ getCount() ]);
export const asyncAllSettled: IPromise<IPromiseResult<number>[]> = createAsyncAllSettledPromise([ getCount() ]);
export const asyncRace: IPromise<number> = createAsyncRacePromise([ getCount() ]);
export const idleAny: IPromise<number> = createIdleAnyPromise([ getCount() ]);
export const nativeAllSettled: IPromise<IPromiseResult<number>[]> = createNativeAllSettledPromise([ getCount() ]);
export const nativeRace: IPromise<number> = createNativeRacePromise([ getCount() ]);
export const nativeAny: IPromise<number> = createNativeAnyPromise([ getCount() ]);
export const polyAllSettled: IPromise<IPromiseResult<number>[]> = PolyPromise.allSettled([ getCount() ]);
export const polyRace: IPromise<number> = PolyPromise.race([ getCount() ]);
export const polyAny: IPromise<number> = PolyPromise.any([ getCount() ]);

export const awaited = doAwait(getCount(), (value) => value + 1);
export const response = doAwaitResponse(getCount(), (result) => result.rejected ? 0 : result.value);
export const finished = doFinally(getCount(), () => {});
export const looped = arrForEachAsync([ 1, 2, 3 ], (value) => value * 2);
export const queued = createTaskScheduler(createPromise, "compat").queue(() => getCount());
