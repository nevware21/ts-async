/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2023 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

export const STR_PROMISE = "Promise";
export const DONE = "done";
export const VALUE = "value";
export const ITERATOR = "iterator";
export const RETURN = "return";
export const REJECTED = "rejected";

/**
 * @ignore
 * @internal
 * The name of the hidden property on a promise which references the object that wraps it (i.e. a PolyPromise),
 * resolving a promise with its wrapper is the same as resolving it with itself (Promises/A+ 2.3.1)
 */
export const PROMISE_WRAPPER = "_$w";