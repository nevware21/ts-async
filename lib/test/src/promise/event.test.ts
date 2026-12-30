/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { assert } from "@nevware21/tripwire";
import { objCreate } from "@nevware21/ts-utils";
import { emitEvent } from "../../../src/promise/event";

describe("emitEvent", () => {
    it("with non-window target with dispatchEvent", () => {
        let calledEvent: Event;
        let mockTarget = {
            dispatchEvent: (theEvent: Event) => {
                calledEvent = theEvent;
            }
        }

        emitEvent(mockTarget, "unhandledrejection", (theEvt) => {

        }, false);

        assert.notEqual(calledEvent, undefined, "The dispatch event should have been called");
    });

    it("with non-window target with onunhandledrejection", () => {
        let calledEvent: Event;
        let mockTarget = {
            onunhandledrejection: (theEvent: Event) => {
                calledEvent = theEvent;
            }
        }

        emitEvent(mockTarget, "unhandledrejection", (theEvt) => {

        }, false);

        assert.notEqual(calledEvent, undefined, "The dispatch event should have been called");
    });

    it("with non-window target with console.error fallback", () => {
        let calledEvent: Event;
        let consoleName: string;
        let orgConsole = console;

        try {
            // eslint-disable-next-line no-global-assign
            console = {
                error: (name: string, theEvent: Event) => {
                    consoleName = name;
                    calledEvent = theEvent;
                }
            } as any;

            emitEvent({}, "unhandledrejection", (theEvt) => {

            }, false);

            assert.notEqual(calledEvent, undefined, "The dispatch event should have been called");
            assert.equal(consoleName, "unhandledrejection", "check the event name");
        } finally {
            // eslint-disable-next-line no-global-assign
            console = orgConsole;
        }
    });

    it("with non-window target with console.log fallback", () => {
        let calledEvent: Event;
        let consoleName: string;
        let orgConsole = console;

        try {
            // eslint-disable-next-line no-global-assign
            console = {
                log: (name: string, theEvent: Event) => {
                    consoleName = name;
                    calledEvent = theEvent;
                }
            } as any;

            emitEvent({}, "unhandledrejection", (theEvt) => {

            }, false);

            assert.notEqual(calledEvent, undefined, "The dispatch event should have been called");
            assert.equal(consoleName, "unhandledrejection", "check the event name");
        } finally {
            // eslint-disable-next-line no-global-assign
            console = orgConsole;
        }
    });

    it("without a target logs the event, as on a runtime without a global object", () => {
        let calls: any[][] = [];
        let orgConsole = console;

        try {
            // eslint-disable-next-line no-global-assign
            console = {
                error: (...args: any[]) => {
                    calls.push(args);
                }
            } as any;

            emitEvent(null, "unhandledrejection", (theEvt) => {
                theEvt.reason = "the reason";
            }, false);
        } finally {
            // eslint-disable-next-line no-global-assign
            console = orgConsole;
        }

        assert.equal(calls.length, 1, "Expected one message");
        assert.equal(calls[0][0], "unhandledrejection", "Expected the name of the event");
        assert.ok(calls[0][1].indexOf("the reason") !== -1, "Expected the reason in the message - " + calls[0][1]);
    });

    // Emits an event with the reason that is logged with the console
    function logReason(theConsole: any, reason: any) {
        let orgConsole = console;

        try {
            // eslint-disable-next-line no-global-assign
            console = theConsole;

            emitEvent({}, "unhandledrejection", (theEvt) => {
                theEvt.reason = reason;
            }, false);
        } finally {
            // eslint-disable-next-line no-global-assign
            console = orgConsole;
        }
    }

    it("also logs the reason as text, as the message doesn't have the text of an Error", () => {
        let calls: any[][] = [];
        logReason({
            error: (...args: any[]) => {
                calls.push(args);
            }
        }, new Error("the reason"));

        assert.equal(calls.length, 1, "Expected one message");
        assert.equal(calls[0][1].indexOf("the reason"), -1, "Expected only the reason to have the text - " + calls[0][1]);
        assert.equal(typeof calls[0][2], "string", "Expected the reason as text");
        assert.ok(calls[0][2].indexOf("the reason") !== -1, "Expected the text of the Error - " + calls[0][2]);
    });

    it("logs a reason that can't be converted to a string, with a console that converts it", () => {
        let messages: string[] = [];
        let theConsole = {
            error: (...args: any[]) => {
                messages.push(args.join(" "));
            }
        };

        logReason(theConsole, objCreate(null));
        logReason(theConsole, {
            toString: () => {
                throw new Error("no text");
            }
        });

        assert.equal(messages.length, 2, "Expected both reasons to be logged");
    });

    it("calls the function of the console as its own function", () => {
        let messages: string[] = [];
        let write = function (this: any, name: string) {
            this.messages.push(name);
        };

        logReason({ messages: messages, error: write }, "the reason");
        logReason({ messages: messages, log: write }, "the reason");

        assert.equal(messages.join(), "unhandledrejection,unhandledrejection", "Expected both consoles to log the event");
    });

    it("doesn't throw when the console can't log the event", () => {
        let called = 0;

        logReason({}, "the reason");
        logReason(null, "the reason");
        logReason({
            error: () => {
                called++;
                throw new Error("can't log");
            }
        }, "the reason");

        assert.equal(called, 1, "Expected the console to be called");
    });
});