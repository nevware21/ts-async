/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { IPromise } from "./IPromise";

/**
 * A function to be executed during the creation of a promise instance. It receives two functions as parameters: resolve and reject.
 * Any errors thrown in the executor will cause the promise to be rejected, and the return value will be neglected. The semantics of executor are detailed below.
 * @param resolve - The handler function that should be called when the operation has completed and the promise can continue.
 * @param reject - The handler function that should be called to cause the promise to be rejected.
 */
export type PromiseExecutor<T> = (resolve: ResolvePromiseHandler<T>, reject: RejectPromiseHandler) => void;

/**
* This defines the handler function for when a promise is resolved.
* @param value - This is the value passed as part of resolving the Promise
* @return This may return a value, another Promise or void. @see {@link https://nevware21.github.io/ts-async/typedoc/interfaces/IPromise.html#then | IPromise.then} for how the value is handled.
 */
export type ResolvedPromiseHandler<T, TResult1 = T> = (((value: T) => TResult1 | IPromise<TResult1> | PromiseLike<TResult1>) | undefined | null);

/**
* This defines the handler function for when a promise is rejected.
* @param value - This is the value passed as part of resolving the Promise
* @return This may return a value, another Promise or void. @see {@link https://nevware21.github.io/ts-async/typedoc/interfaces/IPromise.html#then | IPromise.then} for how the value is handled.
*/
export type RejectedPromiseHandler<T = never> = (((reason: any) => T | IPromise<T> | PromiseLike<T>) | undefined | null);

/**
 * A function to asynchronously execute when the promise becomes settled (fulfilled or rejected).
 * If the function returns a promise, the resulting promise will wait for that promise to settle
 * before continuing. If the returned promise is rejected, the resulting promise is rejected with
 * the same reason. Any other returned value, or the fulfilled value of the returned promise, is ignored.
 */
export type FinallyPromiseHandler = (() => void) | undefined | null;

/**
 * Defines the signature of the resolve function passed to the resolverFunc (in the Promise constructor)
 * @param value - The value to resolve the Promise with
 * @returns Nothing
 */
export type ResolvePromiseHandler<T> = (value: T | IPromise<T> | PromiseLike<T>) => void;
 
/**
 * Defines the signature of the reject function passed to the resolverFunc (in the Promise constructor)
 * @param reason - The reason to reject the Promise with
 * @returns Nothing
 */
export type RejectPromiseHandler = (reason?: any) => void;

/**
 * Defines the signature of a function that creates a Promise.
 * @param newExecutor - The executor to run in the context of the promise
 * @param extraArgs - Any extra arguments that can be passed to the creator
 * @returns A Promise `IPromise` implemenetation
 */
export type PromiseCreatorFn = <T, TResult2 = never>(newExecutor: PromiseExecutor<T>, ...extraArgs: any) => IPromise<T | TResult2>;

/**
 * Identifies the function to call to start and execute the task when its
 * ready to be executed.
 * @since 0.2.0
 * @group Scheduler
 * @param taskName - The optional task name that was assigned to this task, it is passed by the task scheduler.
 * @returns The result or a IPromise that will be resolved / rejected when the task
 * was completed.
 * @example
 * ```ts
 * function taskFunc1() {
 *     return 42;
 * }
 *
 * function taskFunc2(taskName: string) {
 *     console.log("Running Task: " + taskName);
 *     return fetch("https://example.com/xxxx").then((response) => {
 *         // ...
 *     });
 * }
 *
 * function taskFunc3() {
 *     return Promise.all([...]);
 * }
 *
 * function taskFunc4() {
 *     return createAllPromise([...]);
 * }
 *
 * function taskFunc5(taskName: string) {
 *     return createPromise(() => {
 *         scheduleTimeout(() => {
 *             console.log("Completing task: " + taskName);
 *             resolve(true);
 *         }, 100);
 *     });
 * }
 * ```
 */
export type StartQueuedTaskFn<T> = (taskName?: string) => T | IPromise<T>;

/**
 * The type of the value that a promise resolves to, used by the result types of the helpers. A copy of
 * TypeScript's built-in `Awaited<T>` type as it is defined in TypeScript 4.9 and later: a promise or other
 * thenable is unwrapped to the type of its value, through every level of promise, and any other type is unchanged.
 *
 * The helpers use this type instead of the built-in one so that a declaration file that a project emits for
 * its own functions refers to this type, rather than to `Awaited`, when they return a helper's result without
 * a declared return type, so the project's declaration files also compile with TypeScript before 4.5.
 *
 * TypeScript before 4.5 is given separate copies of the published types, through the "typesVersions" field in
 * package.json, as those versions also need a different result type for the all and allSettled helpers when the
 * input is `any`. In the copy for TypeScript before 4.1, which can't read the recursive definition, this type
 * unwraps only one level of promise, so in generic code `AwaitedValue<PromiseLike<T>>` is `T` there instead of
 * `AwaitedValue<T>`.
 * @since 0.8.0
 * @group Promise
 * @typeParam T - The type to unwrap, usually a promise or the type of a value passed to a helper.
 * @example
 * ```ts
 * let value: AwaitedValue<IPromise<number>>;             // number
 * let nested: AwaitedValue<IPromise<IPromise<string>>>;  // string (IPromise<string> before TypeScript 4.1)
 * let other: AwaitedValue<boolean>;                      // boolean
 *
 * // A function without a declared return type; its emitted declaration is
 * // function resolveLater<T>(value: T): IPromise<AwaitedValue<T>>
 * export function resolveLater<T>(value: T) {
 *     return createResolvedPromise(value);
 * }
 * ```
 */
export type AwaitedValue<T> = T extends null | undefined ? T :
    T extends object & { then(onfulfilled: infer F, ...args: infer _): any } ?
        F extends ((value: infer V, ...args: infer _) => any) ? AwaitedValue<V> : never :
    T;
