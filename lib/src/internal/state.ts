/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { REJECTED } from "./constants";

/**
 * @ignore -- Don't include in the generated documentation
 * @internal
 */
export const enum ePromiseState {
    Pending = 0,
    Resolving = 1,
    Resolved = 2,
    Rejected = 3
}

/**
 * @ignore -- Don't include in the generated documentation
 * @internal
 * The externally visible state names, a promise that is following (adopting) the state of another
 * thenable is reported as "resolving", like "pending" it has not yet settled and will move to either
 * "resolved" or "rejected" once the followed thenable settles.
 */
export const STRING_STATES: string[] = [
    "pending", "resolving", "resolved", REJECTED
];
