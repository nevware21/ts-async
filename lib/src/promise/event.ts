/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2022 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */

import { dumpObj, getDocument, ICachedValue, createCachedValue, safe } from "@nevware21/ts-utils";

const DISPATCH_EVENT = "dispatchEvent";
let _hasInitEvent: ICachedValue<boolean>;

/**
 * @internal
 * @ignore
 * Helper function to determine if the document has the `initEvent` function
 * @param doc - The document to check
 * @returns
 */
function _hasInitEventFn(doc: Document) {
    let evt: any;
    if (doc && doc.createEvent) {
        evt = doc.createEvent("Event");
    }
    
    return (!!evt && evt.initEvent);
}

/**
 * @internal
 * @ignore
 * Emits the event to the target, or logs it to the console when the target can't receive it
 * @param target - The object to dispatch the event on, null on a runtime without a global object
 * @param evtName
 * @param populateEvent
 * @param useNewEvent
 */
export function emitEvent(target: any, evtName: string, populateEvent: (theEvt: Event | any) => Event | any, useNewEvent: boolean) {

    let doc = getDocument();
    !_hasInitEvent && (_hasInitEvent = createCachedValue(!!safe(_hasInitEventFn, [ doc ]).v));

    let theEvt: Event = _hasInitEvent.v ? doc.createEvent("Event") : (useNewEvent ? new Event(evtName) : {} as Event);
    populateEvent && populateEvent(theEvt);

    if (_hasInitEvent.v) {
        theEvt.initEvent(evtName, false, true);
    }

    if (theEvt && target && target[DISPATCH_EVENT]) {
        target[DISPATCH_EVENT](theEvt);
    } else {
        let handler = target && target["on" + evtName];
        if (handler) {
            handler(theEvt);
        } else {
            // An error (e.g. when there is no console) is ignored, as it would be thrown from a timer. This is instead of a
            // typeof check of the console, which uglify-js drops as it takes the console as always present
            safe(() => {
                // Read by its name, as getInst() needs a global object
                let theConsole: any = console;

                // Also pass the reason on its own, as the dump of the event doesn't have the message of an Error. It is passed
                // as text, as a console may not be able to convert the reason itself (e.g. an object without a prototype)
                theConsole[theConsole["error"] ? "error" : "log"](evtName, dumpObj(theEvt), dumpObj((theEvt as any).reason));
            });
        }
    }
}
