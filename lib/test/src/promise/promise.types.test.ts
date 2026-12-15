/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { CreateIteratorContext, createIterable } from "@nevware21/ts-utils";
import { PolyPromise } from "../../../src/polyfills/promise";
import {
    createAsyncAllPromise, createAsyncAllSettledPromise, createAsyncAnyPromise, createAsyncPromise, createAsyncRacePromise,
    createAsyncRejectedPromise, createAsyncResolvedPromise
} from "../../../src/promise/asyncPromise";
import {
    createIdleAllPromise, createIdleAllSettledPromise, createIdleAnyPromise, createIdleRacePromise, createIdleRejectedPromise,
    createIdleResolvedPromise
} from "../../../src/promise/idlePromise";
import { IPromise } from "../../../src/interfaces/IPromise";
import { IPromiseResult } from "../../../src/interfaces/IPromiseResult";
import { AwaitedValue } from "../../../src/interfaces/types";
import {
    createNativeAllPromise, createNativeAllSettledPromise, createNativeAnyPromise, createNativeRacePromise, createNativeRejectedPromise,
    createNativeResolvedPromise
} from "../../../src/promise/nativePromise";
import {
    createSyncAllPromise, createSyncAllSettledPromise, createSyncAnyPromise, createSyncRacePromise, createSyncRejectedPromise,
    createSyncResolvedPromise
} from "../../../src/promise/syncPromise";
import {
    createAllPromise, createAllSettledPromise, createAnyPromise, createRacePromise, createRejectedPromise, createResolvedPromise
} from "../../../src/promise/promise";

// These tests are mostly checked by the compiler: the test build ("grunt ts_async-test", which "npm run test" runs)
// compiles them with tsc and fails on any error. Each _expectType() call fails to compile when the inferred type is
// not exactly the expected type, so a type which is still assignable but is wrong (e.g. any, a promise of a promise
// or an array instead of a tuple) is also caught. Running this file directly with ts-mocha only checks the types
// when type checking is turned on (e.g. with --type-check), as ts-mocha only transpiles the file by default.

/**
 * Resolves to true only when A and B are the identical type
 */
type _IsExact<A, B> = (<X>() => X extends A ? 1 : 2) extends (<X>() => X extends B ? 1 : 2) ? true : false;

function _expectType<E>() {
    return function <A>(value: A, _check: _IsExact<A, E>) {
        return value;
    };
}

function _getCount(value: number): IPromise<number> {
    return createAsyncPromise<number>((resolve) => {
        resolve(value);
    });
}

function _getName(value: string): IPromise<string> {
    return createAsyncPromise<string>((resolve) => {
        resolve(value);
    });
}

function _getPromiseUnion(): IPromise<number> | IPromise<string> {
    return _getCount(1);
}

function _getMixedUnion(): string | IPromise<number> {
    return "a";
}

function _getArrayUnion(): IPromise<number>[] | IPromise<string>[] {
    return [ _getName("a"), _getName("b") ];
}

describe("Promise helper types", () => {
    describe("all helpers with a tuple", () => {
        it("createAllPromise keeps the type of each element", async () => {
            let promise = _expectType<IPromise<[number, string, boolean]>>()(createAllPromise([ _getCount(1), _getName("a"), true ]), true);
            assert.deepEqual(await promise, [ 1, "a", true ]);
        });

        it("createAllPromise with an array uses the awaited element type", async () => {
            let values: IPromise<number>[] = [ _getCount(1), _getCount(2) ];
            let promise = _expectType<IPromise<number[]>>()(createAllPromise(values), true);
            assert.deepEqual(await promise, [ 1, 2 ]);
        });

        it("createAllPromise with an iterable uses the awaited element type", async () => {
            let promise = _expectType<IPromise<number[]>>()(createAllPromise(new Set([ _getCount(1), 2 ])), true);
            assert.deepEqual(await promise, [ 1, 2 ]);

            let count = 0;
            let ctx: CreateIteratorContext<IPromise<string>> = {
                n: function () {
                    ctx.v = _getName("x");

                    // Stop after 2 values
                    return ++count > 2;
                }
            };

            let iterable = createIterable(ctx);

            let promise2 = _expectType<IPromise<string[]>>()(createAllPromise(iterable), true);
            assert.deepEqual(await promise2, [ "x", "x" ]);
        });

        it("each implementation resolves a union of arrays to a union of arrays", async () => {
            // Returned by a function, as an assignment would narrow the declared type to the assigned array
            let values = _getArrayUnion();

            assert.deepEqual(await _expectType<IPromise<number[] | string[]>>()(createAllPromise(values), true), [ "a", "b" ]);
            assert.deepEqual(await _expectType<IPromise<number[] | string[]>>()(createSyncAllPromise(values), true), [ "a", "b" ]);
            assert.deepEqual(await _expectType<IPromise<number[] | string[]>>()(createAsyncAllPromise(values), true), [ "a", "b" ]);
            assert.deepEqual(await _expectType<IPromise<number[] | string[]>>()(createIdleAllPromise(values), true), [ "a", "b" ]);
            assert.deepEqual(await _expectType<IPromise<number[] | string[]>>()(createNativeAllPromise(values), true), [ "a", "b" ]);
            assert.deepEqual(await _expectType<IPromise<number[] | string[]>>()(PolyPromise.all(values), true), [ "a", "b" ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<number>[] | IPromiseResult<string>[]>>()(createAllSettledPromise(values), true),
                [ { status: "fulfilled", value: "a" }, { status: "fulfilled", value: "b" } ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<number>[] | IPromiseResult<string>[]>>()(PolyPromise.allSettled(values), true),
                [ { status: "fulfilled", value: "a" }, { status: "fulfilled", value: "b" } ]);
            assert.equal(await _expectType<IPromise<number | string>>()(createRacePromise(values), true), "a");
            assert.equal(await _expectType<IPromise<number | string>>()(createAnyPromise(values), true), "a");
        });

        it("createAllPromise with a readonly tuple returns a mutable tuple", async () => {
            const values = [ _getCount(1), "b" ] as const;
            let promise = _expectType<IPromise<[number, "b"]>>()(createAllPromise(values), true);
            assert.deepEqual(await promise, [ 1, "b" ]);
        });

        it("createAllPromise with nothing", async () => {
            let promise = _expectType<IPromise<[]>>()(createAllPromise([]), true);
            assert.deepEqual(await promise, []);
        });

        it("the timeout is still accepted", async () => {
            let promise = _expectType<IPromise<[number, string]>>()(createAllPromise([ _getCount(1), "a" ], 1), true);
            assert.deepEqual(await promise, [ 1, "a" ]);
        });

        it("each implementation keeps the type of each element", async () => {
            assert.deepEqual(await _expectType<IPromise<[number, string]>>()(createAsyncAllPromise([ _getCount(1), _getName("a") ]), true), [ 1, "a" ]);
            assert.deepEqual(await _expectType<IPromise<[number, string]>>()(createIdleAllPromise([ _getCount(1), _getName("a") ]), true), [ 1, "a" ]);
            assert.deepEqual(await _expectType<IPromise<[number, string]>>()(createSyncAllPromise([ _getCount(1), _getName("a") ]), true), [ 1, "a" ]);
            assert.deepEqual(await _expectType<IPromise<[number, string]>>()(createNativeAllPromise([ _getCount(1), _getName("a") ]), true), [ 1, "a" ]);
            assert.deepEqual(await _expectType<IPromise<[number, string]>>()(PolyPromise.all([ _getCount(1), _getName("a") ]), true), [ 1, "a" ]);
        });

        it("each implementation resolves a tuple whose elements have the same type to a tuple, not an array", async () => {
            assert.deepEqual(await _expectType<IPromise<[number, number]>>()(createAsyncAllPromise([ _getCount(1), _getCount(2) ]), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<[number, number]>>()(createIdleAllPromise([ _getCount(1), _getCount(2) ]), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<[number, number]>>()(createSyncAllPromise([ _getCount(1), _getCount(2) ]), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<[number, number]>>()(createNativeAllPromise([ _getCount(1), _getCount(2) ]), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<[number, number]>>()(PolyPromise.all([ _getCount(1), _getCount(2) ]), true), [ 1, 2 ]);
        });

        it("each implementation resolves a readonly tuple to a mutable tuple", async () => {
            const values = [ _getCount(1), "b" ] as const;
            assert.deepEqual(await _expectType<IPromise<[number, "b"]>>()(createAsyncAllPromise(values), true), [ 1, "b" ]);
            assert.deepEqual(await _expectType<IPromise<[number, "b"]>>()(createIdleAllPromise(values), true), [ 1, "b" ]);
            assert.deepEqual(await _expectType<IPromise<[number, "b"]>>()(createSyncAllPromise(values), true), [ 1, "b" ]);
            assert.deepEqual(await _expectType<IPromise<[number, "b"]>>()(createNativeAllPromise(values), true), [ 1, "b" ]);
            assert.deepEqual(await _expectType<IPromise<[number, "b"]>>()(PolyPromise.all(values), true), [ 1, "b" ]);
        });

        it("each implementation accepts an iterable of values", async () => {
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createAsyncAllPromise(new Set([ _getCount(1), 2 ])), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createIdleAllPromise(new Set([ _getCount(1), 2 ])), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createSyncAllPromise(new Set([ _getCount(1), 2 ])), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createNativeAllPromise(new Set([ _getCount(1), 2 ])), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(PolyPromise.all(new Set([ _getCount(1), 2 ])), true), [ 1, 2 ]);
        });

        it("a tuple result has no element past the end of the input", async () => {
            let values = await createAllPromise([ _getCount(1), _getCount(2) ]);

            // @ts-expect-error A 2 element tuple has no element at index 2, where an array result (number[]) would allow it
            let third = values[2];
            assert.equal(third, undefined);
        });
    });

    describe("allSettled helpers with a tuple", () => {
        it("keep the type of each element", async () => {
            type Expected = IPromise<[IPromiseResult<number>, IPromiseResult<string>, IPromiseResult<boolean>]>;
            const expected = [
                { status: "fulfilled", value: 1 },
                { status: "fulfilled", value: "a" },
                { status: "fulfilled", value: true }
            ];

            assert.deepEqual(await _expectType<Expected>()(createAllSettledPromise([ _getCount(1), _getName("a"), true ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createAsyncAllSettledPromise([ _getCount(1), _getName("a"), true ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createIdleAllSettledPromise([ _getCount(1), _getName("a"), true ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createSyncAllSettledPromise([ _getCount(1), _getName("a"), true ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createNativeAllSettledPromise([ _getCount(1), _getName("a"), true ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(PolyPromise.allSettled([ _getCount(1), _getName("a"), true ]), true), expected);
        });

        it("resolve a tuple whose elements have the same type to a tuple, not an array", async () => {
            type Expected = IPromise<[IPromiseResult<number>, IPromiseResult<number>]>;
            const expected = [ { status: "fulfilled", value: 1 }, { status: "fulfilled", value: 2 } ];

            assert.deepEqual(await _expectType<Expected>()(createAllSettledPromise([ _getCount(1), _getCount(2) ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createAsyncAllSettledPromise([ _getCount(1), _getCount(2) ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createIdleAllSettledPromise([ _getCount(1), _getCount(2) ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createSyncAllSettledPromise([ _getCount(1), _getCount(2) ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createNativeAllSettledPromise([ _getCount(1), _getCount(2) ]), true), expected);
            assert.deepEqual(await _expectType<Expected>()(PolyPromise.allSettled([ _getCount(1), _getCount(2) ]), true), expected);
        });

        it("resolve a readonly tuple to a mutable tuple", async () => {
            type Expected = IPromise<[IPromiseResult<number>, IPromiseResult<"b">]>;
            const values = [ _getCount(1), "b" ] as const;
            const expected = [ { status: "fulfilled", value: 1 }, { status: "fulfilled", value: "b" } ];

            assert.deepEqual(await _expectType<Expected>()(createAllSettledPromise(values), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createAsyncAllSettledPromise(values), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createIdleAllSettledPromise(values), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createSyncAllSettledPromise(values), true), expected);
            assert.deepEqual(await _expectType<Expected>()(createNativeAllSettledPromise(values), true), expected);
            assert.deepEqual(await _expectType<Expected>()(PolyPromise.allSettled(values), true), expected);
        });

        it("with an iterable use the awaited element type", async () => {
            let promise = _expectType<IPromise<IPromiseResult<number>[]>>()(createAllSettledPromise(new Set([ _getCount(1), 2 ])), true);
            assert.deepEqual(await promise, [ { status: "fulfilled", value: 1 }, { status: "fulfilled", value: 2 } ]);
        });
    });

    describe("race and any helpers with a tuple", () => {
        it("resolve to the union of the awaited element types", async () => {
            assert.equal(await _expectType<IPromise<number | string>>()(createRacePromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createAnyPromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createAsyncRacePromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createAsyncAnyPromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createIdleRacePromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createIdleAnyPromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createSyncRacePromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createSyncAnyPromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createNativeRacePromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createNativeAnyPromise([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(PolyPromise.race([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(PolyPromise.any([ _getCount(1), _getName("a") ]), true), 1);
        });
    });

    describe("explicit type arguments", () => {
        it("select the iterable overload, as before the tuple overloads were published", async () => {
            let numbers: IPromise<number>[] = [ _getCount(1), _getCount(2) ];
            let names: IPromise<string>[] = [ _getName("a") ];

            assert.deepEqual(await _expectType<IPromise<number[]>>()(createAllPromise<number>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createSyncAllPromise<number>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createNativeAllPromise<number>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createAsyncAllPromise<number>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(createIdleAllPromise<number>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<number[]>>()(PolyPromise.all<number>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<string>[]>>()(createAllSettledPromise<string>(names), true), [ { status: "fulfilled", value: "a" } ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<string>[]>>()(createSyncAllSettledPromise<string>(names), true), [ { status: "fulfilled", value: "a" } ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<string>[]>>()(createAsyncAllSettledPromise<string>(names), true), [ { status: "fulfilled", value: "a" } ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<string>[]>>()(createIdleAllSettledPromise<string>(names), true), [ { status: "fulfilled", value: "a" } ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<string>[]>>()(PolyPromise.allSettled<string>(names), true), [ { status: "fulfilled", value: "a" } ]);
            assert.equal(await _expectType<IPromise<number>>()(createRacePromise<number>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createAnyPromise<number>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createAsyncRacePromise<number>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createIdleAnyPromise<number>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(PolyPromise.race<number>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(PolyPromise.any<number>(numbers), true), 1);
        });

        it("that are an array of unknown or any select the tuple overload, so they are the type of the input", async () => {
            let numbers: IPromise<number>[] = [ _getCount(1), _getCount(2) ];

            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createAllPromise<unknown[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<any[]>>()(createAllPromise<any[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createSyncAllPromise<unknown[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createAsyncAllPromise<unknown[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createIdleAllPromise<unknown[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createNativeAllPromise<unknown[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(PolyPromise.all<unknown[]>(numbers), true), [ 1, 2 ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<unknown>[]>>()(createAllSettledPromise<unknown[]>(numbers), true),
                [ { status: "fulfilled", value: 1 }, { status: "fulfilled", value: 2 } ]);
            assert.deepEqual(await _expectType<IPromise<IPromiseResult<unknown>[]>>()(PolyPromise.allSettled<unknown[]>(numbers), true),
                [ { status: "fulfilled", value: 1 }, { status: "fulfilled", value: 2 } ]);
            assert.equal(await _expectType<IPromise<unknown>>()(createRacePromise<unknown[]>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<unknown>>()(createAnyPromise<unknown[]>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<unknown>>()(PolyPromise.race<unknown[]>(numbers), true), 1);
            assert.equal(await _expectType<IPromise<unknown>>()(PolyPromise.any<unknown[]>(numbers), true), 1);
        });

        it("that match both overloads select the tuple overload, as the native Promise does", async () => {
            // With unknown[], an array of promises of arrays matches both the tuple overload (whose elements are then
            // unknown) and the iterable overload (whose elements would be unknown[]), so the result shows which is tried first
            let lists: IPromise<unknown[]>[] = [ createResolvedPromise<unknown[]>([ 1 ]), createResolvedPromise<unknown[]>([ 2 ]) ];

            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createAllPromise<unknown[]>(lists), true), [ [ 1 ], [ 2 ] ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createSyncAllPromise<unknown[]>(lists), true), [ [ 1 ], [ 2 ] ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createAsyncAllPromise<unknown[]>(lists), true), [ [ 1 ], [ 2 ] ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createIdleAllPromise<unknown[]>(lists), true), [ [ 1 ], [ 2 ] ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(createNativeAllPromise<unknown[]>(lists), true), [ [ 1 ], [ 2 ] ]);
            assert.deepEqual(await _expectType<IPromise<unknown[]>>()(PolyPromise.all<unknown[]>(lists), true), [ [ 1 ], [ 2 ] ]);
            assert.equal((await _expectType<IPromise<IPromiseResult<unknown>[]>>()(createAllSettledPromise<unknown[]>(lists), true)).length, 2);
            assert.equal((await _expectType<IPromise<IPromiseResult<unknown>[]>>()(createSyncAllSettledPromise<unknown[]>(lists), true)).length, 2);
            assert.equal((await _expectType<IPromise<IPromiseResult<unknown>[]>>()(createAsyncAllSettledPromise<unknown[]>(lists), true)).length, 2);
            assert.equal((await _expectType<IPromise<IPromiseResult<unknown>[]>>()(createIdleAllSettledPromise<unknown[]>(lists), true)).length, 2);
            assert.equal((await _expectType<IPromise<IPromiseResult<unknown>[]>>()(createNativeAllSettledPromise<unknown[]>(lists), true)).length, 2);
            assert.equal((await _expectType<IPromise<IPromiseResult<unknown>[]>>()(PolyPromise.allSettled<unknown[]>(lists), true)).length, 2);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createRacePromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createSyncRacePromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createAsyncRacePromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createIdleRacePromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createNativeRacePromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(PolyPromise.race<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createAnyPromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createSyncAnyPromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createAsyncAnyPromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createIdleAnyPromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(createNativeAnyPromise<unknown[]>(lists), true), [ 1 ]);
            assert.deepEqual(await _expectType<IPromise<unknown>>()(PolyPromise.any<unknown[]>(lists), true), [ 1 ]);
        });

        it("resolve to the type argument", async () => {
            assert.equal(await _expectType<IPromise<string>>()(createResolvedPromise<string>("a"), true), "a");
            assert.equal(await _expectType<IPromise<string>>()(createResolvedPromise<string>(_getName("b")), true), "b");
            assert.equal(await _expectType<IPromise<number>>()(createSyncResolvedPromise<number>(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createNativeResolvedPromise<number>(1), true), 1);
        });

        it("with a promise resolve to the type argument in each implementation", async () => {
            assert.equal(await _expectType<IPromise<number>>()(createAsyncResolvedPromise<number>(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createIdleResolvedPromise<number>(_getCount(2)), true), 2);
            assert.equal(await _expectType<IPromise<number>>()(createNativeResolvedPromise<number>(_getCount(3)), true), 3);
            assert.equal(await _expectType<IPromise<number>>()(PolyPromise.resolve<number>(_getCount(4)), true), 4);
        });
    });

    describe("resolved helpers", () => {
        it("with no value resolve to void", async () => {
            assert.equal(await _expectType<IPromise<void>>()(createResolvedPromise(), true), undefined);
            assert.equal(await _expectType<IPromise<void>>()(createAsyncResolvedPromise(), true), undefined);
            assert.equal(await _expectType<IPromise<void>>()(createIdleResolvedPromise(), true), undefined);
            assert.equal(await _expectType<IPromise<void>>()(createSyncResolvedPromise(), true), undefined);
            assert.equal(await _expectType<IPromise<void>>()(createNativeResolvedPromise(), true), undefined);
            assert.equal(await _expectType<IPromise<void>>()(PolyPromise.resolve(), true), undefined);
        });

        it("with a value resolve to the type of the value", async () => {
            assert.equal(await _expectType<IPromise<number>>()(createResolvedPromise(42), true), 42);
            assert.equal(await _expectType<IPromise<number>>()(createAsyncResolvedPromise(42), true), 42);
            assert.equal(await _expectType<IPromise<number>>()(createIdleResolvedPromise(42), true), 42);
            assert.equal(await _expectType<IPromise<number>>()(createSyncResolvedPromise(42), true), 42);
            assert.equal(await _expectType<IPromise<number>>()(createNativeResolvedPromise(42), true), 42);
            assert.equal(await _expectType<IPromise<number>>()(PolyPromise.resolve(42), true), 42);
        });

        it("with a promise resolve to the awaited type, not a promise of a promise", async () => {
            assert.equal(await _expectType<IPromise<number>>()(createResolvedPromise(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createAsyncResolvedPromise(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createIdleResolvedPromise(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createSyncResolvedPromise(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(createNativeResolvedPromise(_getCount(1)), true), 1);
            assert.equal(await _expectType<IPromise<number>>()(PolyPromise.resolve(_getCount(1)), true), 1);
        });

        it("with a thenable resolve to the awaited type and return a full promise", async () => {
            let thenable: PromiseLike<string> = {
                then: function (onFulfilled: any) {
                    onFulfilled("thenable");
                    return this;
                }
            };

            let promise = _expectType<IPromise<string>>()(createResolvedPromise(thenable), true);
            assert.equal(typeof promise.catch, "function");
            assert.equal(typeof promise.finally, "function");
            assert.equal(await promise.finally(() => {}), "thenable");

            let nativePromise = _expectType<IPromise<string>>()(createNativeResolvedPromise(thenable), true);
            assert.equal(typeof nativePromise.finally, "function");
            assert.equal(await nativePromise, "thenable");
        });

        it("with a union of promises or values resolve to the union of the awaited types", async () => {
            // Returned by functions, as a variable initialized with one member of the union is narrowed to it
            let promises = _getPromiseUnion();
            let mixed = _getMixedUnion();

            assert.equal(await _expectType<IPromise<number | string>>()(createResolvedPromise(promises), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createAsyncResolvedPromise(promises), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createIdleResolvedPromise(promises), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createSyncResolvedPromise(promises), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(createNativeResolvedPromise(promises), true), 1);
            assert.equal(await _expectType<IPromise<number | string>>()(PolyPromise.resolve(promises), true), 1);

            assert.equal(await _expectType<IPromise<number | string>>()(createResolvedPromise(mixed), true), "a");
            assert.equal(await _expectType<IPromise<number | string>>()(createAsyncResolvedPromise(mixed), true), "a");
            assert.equal(await _expectType<IPromise<number | string>>()(createIdleResolvedPromise(mixed), true), "a");
            assert.equal(await _expectType<IPromise<number | string>>()(createSyncResolvedPromise(mixed), true), "a");
            assert.equal(await _expectType<IPromise<number | string>>()(createNativeResolvedPromise(mixed), true), "a");
            assert.equal(await _expectType<IPromise<number | string>>()(PolyPromise.resolve(mixed), true), "a");
        });

        it("with a type parameter constrained to a promise resolve to the awaited type of the type argument", async () => {
            // As with Promise.resolve(), the result is the awaited type of the type parameter, not of its constraint
            function _resolveAll<T extends PromiseLike<number>>(value: T) {
                return [
                    createResolvedPromise(value),
                    createAsyncResolvedPromise(value),
                    createIdleResolvedPromise(value),
                    createSyncResolvedPromise(value),
                    createNativeResolvedPromise(value),
                    PolyPromise.resolve(value)
                ];
            }

            // A generic function can declare its result as the awaited type of the type parameter
            function _resolveDeclared<T extends PromiseLike<number>>(value: T): IPromise<Awaited<T>> {
                return createResolvedPromise(value);
            }

            let one = createAsyncResolvedPromise(1 as const);
            let results = _expectType<IPromise<1>[]>()(_resolveAll(one), true);
            assert.equal(results.length, 6);
            for (let idx = 0; idx < results.length; idx++) {
                assert.equal(await results[idx], 1, "Expected the value of the promise at " + idx);
            }

            assert.equal(await _expectType<IPromise<1>>()(_resolveDeclared(one), true), 1);
        });

        it("a promise of a promise does not compile", async () => {
            // @ts-expect-error The resolved type is unwrapped
            let promise: IPromise<IPromise<number>> = createResolvedPromise(_getCount(1));
            assert.equal(await promise, 1 as any);
        });
    });

    describe("AwaitedValue", () => {
        it("is the type of the value that a promise resolves to, the same as the built-in Awaited type", () => {
            // Each element only compiles as true when the two types are identical
            let checks: [
                _IsExact<AwaitedValue<IPromise<number>>, number>,
                _IsExact<AwaitedValue<IPromise<IPromise<string>>>, string>,
                _IsExact<AwaitedValue<Promise<boolean>>, boolean>,
                _IsExact<AwaitedValue<PromiseLike<number> | string>, number | string>,
                _IsExact<AwaitedValue<{ then(onfulfilled: (value: number) => void): void }>, number>,
                _IsExact<AwaitedValue<{ then: number }>, { then: number }>,
                _IsExact<AwaitedValue<number>, number>,
                _IsExact<AwaitedValue<undefined>, undefined>,
                _IsExact<AwaitedValue<null>, null>,
                _IsExact<AwaitedValue<any>, any>,
                _IsExact<AwaitedValue<unknown>, unknown>,
                _IsExact<AwaitedValue<never>, never>,
                _IsExact<AwaitedValue<IPromise<IPromise<string>> | number>, Awaited<IPromise<IPromise<string>> | number>>,
                _IsExact<AwaitedValue<{ then(onfulfilled: (value: number) => void): void }>, Awaited<{ then(onfulfilled: (value: number) => void): void }>>
            ] = [ true, true, true, true, true, true, true, true, true, true, true, true, true, true ];

            assert.equal(checks.length, 14);
        });

        it("is the result type of the helpers in generic code", async () => {
            // A function without a declared return type returns (and a project's declaration file refers to) AwaitedValue
            function _resolve<T>(value: T) {
                return _expectType<IPromise<AwaitedValue<T>>>()(createResolvedPromise(value), true);
            }

            function _all<T extends readonly unknown[] | []>(values: T) {
                return _expectType<IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]>; }>>()(createAllPromise(values), true);
            }

            function _race<T extends readonly unknown[] | []>(values: T) {
                return _expectType<IPromise<AwaitedValue<T[number]>>>()(createRacePromise(values), true);
            }

            function _settled<T>(values: Iterable<T | PromiseLike<T>>) {
                return _expectType<IPromise<IPromiseResult<AwaitedValue<T>>[]>>()(createAllSettledPromise(values), true);
            }

            assert.equal(await _expectType<IPromise<number>>()(_resolve(_getCount(1)), true), 1);
            assert.deepEqual(await _expectType<IPromise<[number, string]>>()(_all([ _getCount(1), "a" ]), true), [ 1, "a" ]);
            assert.equal(await _expectType<IPromise<number | string>>()(_race([ _getCount(1), _getName("a") ]), true), 1);
            assert.equal((await _expectType<IPromise<IPromiseResult<number>[]>>()(_settled([ _getCount(1) ]), true))[0].value, 1);
        });

        it("is the result type of the tuple overloads of each implementation in generic code", async () => {
            type _AllResult<T extends readonly unknown[] | []> = IPromise<{ -readonly [P in keyof T]: AwaitedValue<T[P]>; }>;
            type _SettledResult<T extends readonly unknown[] | []> = IPromise<{ -readonly [P in keyof T]: IPromiseResult<AwaitedValue<T[P]>>; }>;

            function _all<T extends readonly unknown[] | []>(values: T) {
                return [
                    _expectType<_AllResult<T>>()(createAsyncAllPromise(values), true),
                    _expectType<_AllResult<T>>()(createIdleAllPromise(values), true),
                    _expectType<_AllResult<T>>()(createSyncAllPromise(values), true),
                    _expectType<_AllResult<T>>()(createNativeAllPromise(values), true),
                    _expectType<_AllResult<T>>()(PolyPromise.all(values), true)
                ];
            }

            function _settled<T extends readonly unknown[] | []>(values: T) {
                return [
                    _expectType<_SettledResult<T>>()(createAllSettledPromise(values), true),
                    _expectType<_SettledResult<T>>()(createAsyncAllSettledPromise(values), true),
                    _expectType<_SettledResult<T>>()(createIdleAllSettledPromise(values), true),
                    _expectType<_SettledResult<T>>()(createSyncAllSettledPromise(values), true),
                    _expectType<_SettledResult<T>>()(createNativeAllSettledPromise(values), true),
                    _expectType<_SettledResult<T>>()(PolyPromise.allSettled(values), true)
                ];
            }

            let all = _expectType<IPromise<[number, string]>[]>()(_all([ _getCount(1), "a" ]), true);
            assert.equal(all.length, 5);
            for (let idx = 0; idx < all.length; idx++) {
                assert.deepEqual(await all[idx], [ 1, "a" ]);
            }

            let settled = _expectType<IPromise<[IPromiseResult<number>, IPromiseResult<string>]>[]>()(_settled([ _getCount(1), "a" ]), true);
            assert.equal(settled.length, 6);
            for (let idx = 0; idx < settled.length; idx++) {
                assert.deepEqual(await settled[idx], [ { status: "fulfilled", value: 1 }, { status: "fulfilled", value: "a" } ]);
            }
        });

        it("is the result type of the iterable overloads in generic code", async () => {
            function _all<U>(values: Iterable<U>) {
                return [
                    _expectType<IPromise<AwaitedValue<U>[]>>()(createAllPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>[]>>()(createAsyncAllPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>[]>>()(createIdleAllPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>[]>>()(createSyncAllPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>[]>>()(createNativeAllPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>[]>>()(PolyPromise.all(values), true)
                ];
            }

            function _settled<U>(values: Iterable<U>) {
                return [
                    _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createAllSettledPromise(values), true),
                    _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createAsyncAllSettledPromise(values), true),
                    _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createIdleAllSettledPromise(values), true),
                    _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createSyncAllSettledPromise(values), true),
                    _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(createNativeAllSettledPromise(values), true),
                    _expectType<IPromise<IPromiseResult<AwaitedValue<U>>[]>>()(PolyPromise.allSettled(values), true)
                ];
            }

            function _first<U>(values: Iterable<U>) {
                return [
                    _expectType<IPromise<AwaitedValue<U>>>()(createRacePromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createAsyncRacePromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createIdleRacePromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createSyncRacePromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createNativeRacePromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(PolyPromise.race(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createAnyPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createAsyncAnyPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createIdleAnyPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createSyncAnyPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(createNativeAnyPromise(values), true),
                    _expectType<IPromise<AwaitedValue<U>>>()(PolyPromise.any(values), true)
                ];
            }

            let all = _expectType<IPromise<number[]>[]>()(_all([ _getCount(1) ]), true);
            let settled = _expectType<IPromise<IPromiseResult<number>[]>[]>()(_settled([ _getCount(1) ]), true);
            let first = _expectType<IPromise<number>[]>()(_first([ _getCount(1) ]), true);
            for (let idx = 0; idx < all.length; idx++) {
                assert.deepEqual(await all[idx], [ 1 ], "Expected the result of the all helper at " + idx);
                assert.deepEqual(await settled[idx], [ { status: "fulfilled", value: 1 } ], "Expected the result of the allSettled helper at " + idx);
            }

            for (let idx = 0; idx < first.length; idx++) {
                assert.equal(await first[idx], 1, "Expected the result of the race or any helper at " + idx);
            }
        });

        it("in generic code can be used as the built-in Awaited type or as the type parameter", async () => {
            function _toBuiltin<T>(value: T): IPromise<Awaited<T>> {
                return createResolvedPromise(value);
            }

            function _toNative<T>(value: T): Promise<Awaited<T>> {
                return createResolvedPromise(value);
            }

            function _toType<T>(value: T): IPromise<T> {
                return createResolvedPromise(value);
            }

            async function _awaitValue<T>(value: T): Promise<T> {
                let result: T = await createResolvedPromise(value);
                let builtin: Awaited<T> = await createResolvedPromise(value);
                assert.equal(builtin, result as any);
                return result;
            }

            assert.equal(await _toBuiltin(_getCount(1)), 1);
            assert.equal(await _toNative(_getCount(2)), 2);
            assert.equal(await _toType(3), 3);
            assert.equal(await _awaitValue(4), 4);
        });
    });

    describe("rejected helpers", () => {
        it("the native rejected helper returns an IPromise", async () => {
            let promise = _expectType<IPromise<number>>()(createNativeRejectedPromise<number>(new Error("failed")), true);
            assert.equal(await promise.catch(() => 21), 21);
        });

        it("without a type argument resolve to never, as Promise.reject does", async () => {
            let error = new Error("failed");
            let rejected = [
                _expectType<IPromise<never>>()(createRejectedPromise(error), true),
                _expectType<IPromise<never>>()(createAsyncRejectedPromise(error), true),
                _expectType<IPromise<never>>()(createIdleRejectedPromise(error), true),
                _expectType<IPromise<never>>()(createSyncRejectedPromise(error), true),
                _expectType<IPromise<never>>()(createNativeRejectedPromise(error), true),
                _expectType<IPromise<never>>()(PolyPromise.reject(error), true)
            ];

            for (let idx = 0; idx < rejected.length; idx++) {
                assert.equal(await _expectType<IPromise<number>>()(rejected[idx].catch(() => idx), true), idx);
            }
        });

        it("don't change the result type of the all and race helpers", async () => {
            let all = _expectType<IPromise<[never, number]>>()(createAllPromise([ createRejectedPromise(new Error("all")), _getCount(1) ]), true);
            let race = _expectType<IPromise<number>>()(createRacePromise([ createRejectedPromise(new Error("race")), _getCount(1) ]), true);

            assert.equal(await all.then(() => "fulfilled", (e) => e.message), "all");
            assert.equal(await race.then(() => "fulfilled", (e) => e.message), "race");
        });
    });
});
