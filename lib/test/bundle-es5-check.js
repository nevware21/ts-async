/*
 * @nevware21/ts-async
 * https://github.com/nevware21/ts-async
 *
 * Copyright (c) 2026 NevWare21 Solutions LLC
 * Licensed under the MIT license.
 */
"use strict";

/**
 * Checks that the ES5 output only uses ES5, as a minifier or bundler can add later syntax that the ES5 source
 * doesn't have (e.g. uglify-js writes arrow functions when it reads its input as an ES module), that the bundles
 * load without changing the page's globals, and that Safari 10 doesn't reject a loop of the ES2015+ bundles.
 *
 * 1. Every file in bundle/es5 and dist/es5 is parsed with acorn as an ES5 script ("ecmaVersion": 5), so any syntax
 *    added after ES5 fails, including syntax that a list of known ES2015+ features would miss (e.g. optional
 *    chaining or a trailing comma in a call). The ES module files (dist/es5/mod) are first parsed as a module to
 *    blank out their import and export declarations, keeping the positions of the rest of the code. Each of these
 *    two folders must have at least one file. The code of each file must not use one of the ES2015 and later
 *    functions or Number constants listed below (laterMembers and laterConstants), so a use on a code path that the
 *    load cases (2) don't run also fails: a constant wherever it is read by the name of its object (e.g.
 *    Number.EPSILON), a static function where it is called by the name of its object (e.g. Object.assign(a, b)), and
 *    a prototype function where it is called by its name (e.g. x.includes(y)) or through the prototype (e.g.
 *    Array.prototype.includes.call(x, y)). A function that is only read (e.g. to detect it with typeof
 *    Object.assign) is allowed. An ES2015 and later global (laterGlobals) must only be read by its name where a typeof
 *    of that name guards it (e.g. typeof Set !== "undefined" ? new Set() : null), as reading a global that doesn't
 *    exist throws, so a guard the wrong way round (e.g. typeof Set === "undefined" ? new Set() : null) also fails. This
 *    part of the check is itself tested first, with the guards in guardCases.
 *    The names are looked for as they are written, so a use through another name isn't found here (e.g.
 *    var ObjClass = Object; ObjClass.assign(a, b)), only when a load case runs it.
 * 2. Each ES5 bundle in bundle/es5 is loaded as a classic script in a vm context from which the ES2015 and later
 *    globals (e.g. Promise, Symbol, Map, Set and globalThis) and functions (laterMembers) are removed, as on an ES5
 *    runtime, and some of its helpers (or, for the polyfills, the Promise class it installs) are run there. The
 *    minified ts-async bundles are also loaded after the minified polyfills bundle, as on a page that loads both,
 *    where the helpers use the Promise class that the polyfills installed (and must not replace it). The polyfills
 *    bundle is also loaded on a runtime whose Promise class doesn't have allSettled, where it adds it to that class,
 *    on one whose Promise class doesn't have any static functions, where it adds the ones it has an implementation of,
 *    and on a runtime without a global object (no globalThis, self, window or global), where it adds allSettled to
 *    the Promise class that it reads through its name, or, without a Promise class, throws a TypeError as it can't
 *    install its own. The ES2015+ bundles in bundle/es6 are loaded in a vm context with the ES2015+ globals, and
 *    their helpers run there. They are also loaded on a runtime with these globals but without a Promise class, where
 *    the native and default functions must throw a TypeError, as this build doesn't include their fallback (unless
 *    setCreatePromiseImpl sets another implementation), and the other implementations must still work. The promise that
 *    doAwait() creates for a thenable must be an instance of the Promise class in this build, and a sync promise in the
 *    ES5 one. The Promise class is then added, which the native and default functions must use (see getNativeCases). The
 *    minified ones are also loaded on a runtime with a Promise class and without a global object, where these functions
 *    must use it too.
 *    The minified ts-async bundles in bundle/es5 are also loaded on a runtime with these globals, whose Promise class
 *    doesn't have allSettled, and the UMD one on an ES5 runtime without a global object.
 *    On a runtime with these globals (and a global object), the all, allSettled, race and any
 *    functions (for the polyfills, all and allSettled) must not close the iterator of an iterable when reading the
 *    value of a result throws, as the native functions don't: a minifier that takes reading a property as free of side
 *    effects can move it, so that the iterator is closed. The ts-async bundles (other than the ES2015+ ones without a
 *    Promise class), and the polyfills where they install their Promise class, must log an unhandled rejection to the
 *    console when the runtime can't dispatch the event, and must not throw when it has no console either: a minifier can
 *    drop a typeof check of the console.
 * 3. Every file in bundle/es6, which must have at least one, is parsed with acorn to look for a for loop that Safari 10
 *    rejects, as Node doesn't reject it (see findRejectedLoops). uglify-js can write one, as it reuses the names of
 *    variables. Its mangle.webkit option (see lib/rollup.config.js) prevents that, except for a destructured loop
 *    variable with a default value, and a const that has the name of a parameter or variable of its function in the
 *    source.
 *
 * Loading a bundle (2) fails when it throws (other than as expected), doesn't have a "use strict" directive (at its top
 * level or in its largest function at the top level, e.g. the factory function of a UMD bundle), a helper
 * doesn't settle as expected, or the bundle adds a global other than its namespace ("nevware21") and the ts-utils
 * configuration, or, for the polyfills bundle on a runtime without a Promise class, "Promise". Only the polyfills
 * bundle may change the global Promise, and only when there isn't one. A bundle must not add a static function to the
 * Promise class that the native class doesn't have.
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const acorn = require("acorn");

const libDir = path.resolve(__dirname, "..");
const checkDirs = [ "bundle/es5", "dist/es5" ];
const loopCheckDir = "bundle/es6";
// The files in these folders are ES modules, which use import and export declarations
const moduleDirs = [ "dist/es5/mod" ];
const polyfillMin = "bundle/es5/ts-polyfills-async.min.js";
/**
 * The bundles that are loaded as scripts, with:
 * - polyfill: whether it is the polyfills bundle
 * - after: the bundle loaded before it
 * - es6: whether it is an ES2015+ bundle, loaded with the ES2015+ globals
 * - noPromise: whether the runtime of an ES2015+ bundle has no Promise class
 * - hasPromise: whether the runtime has a Promise class (without allSettled), with the ES2015+ globals
 * - noStatics: whether that Promise class has no static functions
 * - noGlobal: whether the runtime has no global object (no globalThis, self, window or global)
 * - throws: the name of the error the bundle is expected to throw while loading
 */
const loadBundles = [
    { file: "bundle/es5/umd/ts-async.js" },
    { file: "bundle/es5/umd/ts-async.min.js" },
    { file: "bundle/es5/iife/ts-async.js" },
    { file: "bundle/es5/iife/ts-async.min.js" },
    { file: "bundle/es5/ts-polyfills-async.js", polyfill: true },
    { file: polyfillMin, polyfill: true },
    { file: "bundle/es5/umd/ts-async.min.js", after: polyfillMin },
    { file: "bundle/es5/iife/ts-async.min.js", after: polyfillMin },
    { file: "bundle/es5/umd/ts-async.min.js", noGlobal: true },
    { file: "bundle/es5/umd/ts-async.min.js", hasPromise: true },
    { file: "bundle/es5/iife/ts-async.min.js", hasPromise: true },
    { file: polyfillMin, polyfill: true, hasPromise: true },
    { file: polyfillMin, polyfill: true, hasPromise: true, noStatics: true },
    { file: polyfillMin, polyfill: true, hasPromise: true, noGlobal: true },
    { file: polyfillMin, polyfill: true, noGlobal: true, throws: "TypeError" },
    { file: "bundle/es6/umd/ts-async.js", es6: true },
    { file: "bundle/es6/umd/ts-async.min.js", es6: true },
    { file: "bundle/es6/iife/ts-async.js", es6: true },
    { file: "bundle/es6/iife/ts-async.min.js", es6: true },
    { file: "bundle/es6/umd/ts-async.js", es6: true, noPromise: true },
    { file: "bundle/es6/umd/ts-async.min.js", es6: true, noPromise: true },
    { file: "bundle/es6/iife/ts-async.js", es6: true, noPromise: true },
    { file: "bundle/es6/iife/ts-async.min.js", es6: true, noPromise: true },
    { file: "bundle/es6/umd/ts-async.min.js", es6: true, noGlobal: true },
    { file: "bundle/es6/iife/ts-async.min.js", es6: true, noGlobal: true }
];
// The globals that a bundle may add, and that only the polyfills bundle may add
const allowedGlobals = [ "nevware21", "__tsUtils$gblCfg" ];
const polyfillGlobals = [ "Promise" ];
// The ES2015 and later globals
const laterGlobals = [ "Promise", "Symbol", "Map", "Set", "WeakMap", "WeakSet", "WeakRef", "FinalizationRegistry", "Proxy", "Reflect",
    "globalThis", "queueMicrotask", "structuredClone", "AggregateError", "BigInt", "requestIdleCallback", "cancelIdleCallback", "Iterator" ];
// The ES2015 and later functions, by the object that has them
const laterMembers = {
    "Array": [ "from", "of" ],
    "Array.prototype": [ "find", "findIndex", "fill", "copyWithin", "entries", "keys", "values", "includes", "flat", "flatMap", "at",
        "findLast", "findLastIndex", "toReversed", "toSorted", "toSpliced", "with" ],
    "Object": [ "assign", "is", "getOwnPropertySymbols", "entries", "values", "fromEntries", "getOwnPropertyDescriptors", "setPrototypeOf",
        "hasOwn", "groupBy" ],
    "String": [ "fromCodePoint", "raw" ],
    "String.prototype": [ "startsWith", "endsWith", "includes", "repeat", "padStart", "padEnd", "trimStart", "trimEnd", "codePointAt",
        "normalize", "at", "replaceAll", "matchAll", "isWellFormed", "toWellFormed" ],
    "Number": [ "isNaN", "isFinite", "isInteger", "isSafeInteger", "parseInt", "parseFloat" ],
    "Math": [ "trunc", "sign", "cbrt", "log2", "log10", "log1p", "expm1", "hypot", "fround", "clz32", "imul", "sinh", "cosh", "tanh",
        "asinh", "acosh", "atanh" ],
    "RegExp.prototype": [ "flags" ]
};
// The ES2015 Number constants, which can't be removed as they aren't configurable, so are only looked for in the code
const laterConstants = {
    "Number": [ "EPSILON", "MAX_SAFE_INTEGER", "MIN_SAFE_INTEGER" ]
};
const settleTimeout = 2000;
// Uses of a global that the check must accept, as the guard means that the global exists, and ones that it must reject
// (UNDEFINED and FUNCTION are variables with the strings "undefined" and "function", and a is a parameter)
const guardCases = {
    accepted: [
        "return typeof Set !== \"undefined\" ? new Set() : null;",
        "return typeof Set === \"undefined\" ? null : new Set();",
        "return typeof Set !== UNDEFINED ? new Set() : null;",
        "return typeof Set === \"function\" ? new Set() : null;",
        "return typeof Set === FUNCTION ? new Set() : null;",
        "return \"undefined\" != typeof Set && new Set();",
        "return typeof Set == \"undefined\" || new Set();",
        "if (!(typeof Set === \"undefined\")) { return new Set(); }",
        "if (typeof Set !== \"function\") { return null; } else { return new Set(); }",
        "if (a && typeof Set !== \"undefined\") { return new Set(); }",
        "if (a || typeof Set === \"undefined\") { return null; } else { return new Set(); }",
        "if (a.init(), \"function\" == typeof Set) { return new Set(); }",
        "return (a = typeof Set !== UNDEFINED) ? new Set() : null;",
        "while (typeof Set !== \"undefined\" && a) { a = new Set(); }",
        "for (a = 0; typeof Set !== \"undefined\" && a < 1; a++) { new Set(); }",
        "for (; typeof Set !== \"undefined\"; new Set()) { }",
        "return typeof Set;"
    ],
    rejected: [
        "return new Set();",
        "return typeof Set === \"undefined\" ? new Set() : null;",
        "return typeof Set !== \"undefined\" ? null : new Set();",
        "return typeof Set === UNDEFINED ? new Set() : null;",
        "return typeof Set !== \"function\" ? new Set() : null;",
        "return typeof Set !== FUNCTION ? new Set() : null;",
        "return \"undefined\" == typeof Set && new Set();",
        "return typeof Set != \"undefined\" || new Set();",
        "if (!(typeof Set !== \"undefined\")) { return new Set(); }",
        "if (typeof Set === \"undefined\") { return new Set(); }",
        "if (a || typeof Set !== \"undefined\") { return new Set(); }",
        "if (a && typeof Set === \"undefined\") { return null; } else { return new Set(); }",
        "if (typeof Set === \"function\", a) { return new Set(); }",
        "return (a = typeof Set === UNDEFINED) ? new Set() : null;",
        "do { a = new Set(); } while (typeof Set !== \"undefined\");",
        "while (typeof Set === \"undefined\") { new Set(); }",
        "for (a = new Set(); typeof Set !== \"undefined\";) { }",
        "return (a = new Set(), typeof Set !== \"undefined\") && a;",
        "if ((a = new Set(), typeof Set === \"undefined\")) { return null; }",
        "return typeof Set !== a ? new Set() : null;",
        "return typeof Set !== FUNCTION ? new Set() : null; function other() { var FUNCTION = \"undefined\"; }",
        "return typeof Map !== \"undefined\" ? new Set() : null;"
    ]
};
// The own properties of the native Promise class
const nativePromiseNames = Object.getOwnPropertyNames(Promise);

// Removes the ES2015 and later globals and functions, run in the vm context before an ES5 bundle is loaded
const removeLaterGlobals = [
    "(function (gbl) {",
    "    function remove(target, names) {",
    "        for (var lp = 0; lp < names.length; lp++) {",
    "            delete target[names[lp]];",
    "            if (names[lp] in target) {",
    "                throw new Error(\"Unable to remove \" + names[lp]);",
    "            }",
    "        }",
    "    }",
    "    remove(gbl, " + JSON.stringify(laterGlobals) + ");"
].concat(Object.keys(laterMembers).map((target) => "    remove(" + target + ", " + JSON.stringify(laterMembers[target]) + ");"), [
    "})(this);"
]).join("\n");

// The names of the static ES2015+ functions by the name of their object, of the prototype functions by the name of
// their class, and of all the prototype functions
const laterStatics = {};
const laterProtos = {};
const laterProtoNames = [];
Object.keys(laterMembers).forEach((target) => {
    const parts = target.split(".");
    if (parts[1] === "prototype") {
        laterProtos[parts[0]] = laterMembers[target];
        laterMembers[target].forEach((name) => laterProtoNames.indexOf(name) === -1 && laterProtoNames.push(name));
    } else {
        laterStatics[parts[0]] = laterMembers[target];
    }
});

function listJsFiles(dir, files) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            listJsFiles(fullPath, files);
        } else if (/\.js$/.test(entry.name)) {
            files.push(fullPath);
        }
    });

    return files;
}

function toRelPath(file) {
    return path.relative(libDir, file).replace(/\\/g, "/");
}

function isModuleFile(relPath) {
    return moduleDirs.some((dir) => relPath.indexOf(dir + "/") === 0);
}

/**
 * Calls the callback for each node of the acorn syntax tree, with the number of functions that contain the node and
 * the nodes that contain it (from the outermost to its parent)
 */
function walk(node, callback, depth, parents) {
    if (node && typeof node.type === "string") {
        const nodeDepth = depth || 0;
        const nodeParents = parents || [];
        // The parameters and body of a function are within it
        const childDepth = /Function/.test(node.type) ? nodeDepth + 1 : nodeDepth;
        callback(node, nodeDepth, nodeParents);
        nodeParents.push(node);
        Object.keys(node).forEach((key) => {
            const value = node[key];
            if (Array.isArray(value)) {
                value.forEach((child) => walk(child, callback, childDepth, nodeParents));
            } else if (value && typeof value.type === "string") {
                walk(value, callback, childDepth, nodeParents);
            }
        });
        nodeParents.pop();
    }
}

/**
 * Returns the name of the property of a member expression (e.g. "b" for a.b or a["b"]), or null when it is computed
 * from something other than a string
 */
function getPropertyName(node) {
    if (node.computed) {
        return node.property.type === "Literal" && typeof node.property.value === "string" ? node.property.value : null;
    }

    return node.property.name;
}

/**
 * Returns the code of an ES module with its import and export declarations replaced by spaces (the "export default"
 * prefix by a variable declaration of the same length), so the rest of the code keeps its positions and can be
 * parsed as an ES5 script
 */
function blankModuleSyntax(code) {
    const program = acorn.parse(code, { ecmaVersion: "latest", sourceType: "module" });
    let result = code;

    function blank(start, end, replacement) {
        let text = replacement || "";
        while (text.length < end - start) {
            text += " ";
        }

        result = result.substring(0, start) + text + result.substring(end);
    }

    program.body.forEach((node) => {
        if (node.type === "ImportDeclaration" || node.type === "ExportAllDeclaration") {
            blank(node.start, node.end);
        } else if (node.type === "ExportNamedDeclaration") {
            blank(node.start, node.declaration ? node.declaration.start : node.end);
        } else if (node.type === "ExportDefaultDeclaration") {
            blank(node.start, node.declaration.start, "var _d=");
        }
    });

    return result;
}

/**
 * Returns the name (e.g. "Object.assign") of the static member that the node reads by the name of its object, when
 * it is one of the names by object passed, otherwise null
 */
function getStaticName(node, namesByObject) {
    if (node.type === "MemberExpression" && node.object.type === "Identifier" && namesByObject[node.object.name]) {
        const name = getPropertyName(node);
        if (name && namesByObject[node.object.name].indexOf(name) !== -1) {
            return node.object.name + "." + name;
        }
    }

    return null;
}

/**
 * Returns the name (e.g. "Array.prototype.includes") of the ES2015 and later prototype function that the node reads
 * through the prototype of its class, otherwise null
 */
function getPrototypeName(node) {
    const proto = node.type === "MemberExpression" ? node.object : null;
    if (proto && proto.type === "MemberExpression" && proto.object.type === "Identifier" && getPropertyName(proto) === "prototype" &&
            laterProtos[proto.object.name]) {
        const name = getPropertyName(node);
        if (name && laterProtos[proto.object.name].indexOf(name) !== -1) {
            return proto.object.name + ".prototype." + name;
        }
    }

    return null;
}

/**
 * Returns whether the global of the name exists whenever the condition has the result (true or false), from a comparison
 * of its typeof in the condition (e.g. typeof Set !== "undefined" is only true when it exists)
 * @param test - The condition
 * @param name - The name of the global
 * @param result - The result of the condition
 * @param strings - The strings of the variables by their name (see getStringVars), as the bundles have the types that
 * they compare with in variables. A comparison with another variable says nothing, as it can have any value
 */
function impliesGlobal(test, name, result, strings) {
    if (test.type === "UnaryExpression" && test.operator === "!") {
        return impliesGlobal(test.argument, name, !result, strings);
    }

    if (test.type === "SequenceExpression") {
        // uglify-js moves the statements before an if into its condition, e.g. if (init(), "function" == typeof Set)
        return impliesGlobal(test.expressions[test.expressions.length - 1], name, result, strings);
    }

    if (test.type === "AssignmentExpression" && test.operator === "=") {
        return impliesGlobal(test.right, name, result, strings);
    }

    if (test.type === "LogicalExpression") {
        const left = impliesGlobal(test.left, name, result, strings);
        const right = impliesGlobal(test.right, name, result, strings);

        // Both sides have the result when a && b is true or a || b is false, otherwise it can be either of them
        return (test.operator === "&&") === result ? left || right : left && right;
    }

    if (test.type === "BinaryExpression" && /^[!=]==?$/.test(test.operator)) {
        const isTypeof = (node) => node.type === "UnaryExpression" && node.operator === "typeof" && node.argument.type === "Identifier" &&
            node.argument.name === name;
        const other = isTypeof(test.left) ? test.right : (isTypeof(test.right) ? test.left : null);
        const type = !other ? null : (other.type === "Identifier" ? strings[other.name] : other.value);
        const isEqual = (test.operator.charAt(0) === "=") === result;

        // Another type (e.g. "function") only says that the global exists when it is the same
        return typeof type === "string" && (type === "undefined" ? !isEqual : isEqual);
    }

    return false;
}

/**
 * Returns whether the child of the parent node only runs when the global of the name exists, as the condition of the
 * parent (an if, a conditional or logical expression, or a loop) has a typeof of that name
 */
function isGuardedBy(parent, child, name, strings) {
    if (parent.type === "LogicalExpression") {
        return child === parent.right && impliesGlobal(parent.left, name, parent.operator === "&&", strings);
    }

    if (parent.type === "IfStatement" || parent.type === "ConditionalExpression") {
        return child !== parent.test && impliesGlobal(parent.test, name, child === parent.consequent, strings);
    }

    return (parent.type === "WhileStatement" || parent.type === "ForStatement") && !!parent.test &&
        (child === parent.body || child === parent.update) && impliesGlobal(parent.test, name, true, strings);
}

/**
 * Returns the strings of the variables that are declared with one, by the name of the variable, without the names that are
 * declared with different strings (e.g. in two functions of a minified bundle)
 */
function getStringVars(program) {
    const strings = Object.create(null);
    walk(program, (node) => {
        if (node.type === "VariableDeclarator" && node.init && typeof node.init.value === "string") {
            const name = node.id.name;
            strings[name] = name in strings && strings[name] !== node.init.value ? null : node.init.value;
        }
    });

    return strings;
}

/**
 * Returns the name of the ES2015 and later global that the node reads by its name, unless it is the operand of a typeof
 * or a condition with a typeof of that name guards it (see isGuardedBy), otherwise null
 */
function getUnguardedGlobal(node, parents, strings) {
    if (node.type !== "Identifier" || laterGlobals.indexOf(node.name) === -1) {
        return null;
    }

    const parent = parents[parents.length - 1];
    if ((parent.type === "MemberExpression" && parent.property === node && !parent.computed) || (parent.type === "Property" && parent.key === node) ||
            (parent.type === "UnaryExpression" && parent.operator === "typeof")) {
        // The name of a property, or a check whether the global exists
        return null;
    }

    return parents.some((theParent, idx) => isGuardedBy(theParent, parents[idx + 1] || node, node.name, strings)) ? null : node.name;
}

/**
 * Returns a description of the uses of the ES2015 and later functions, constants and globals in the syntax tree: a
 * constant wherever it is read, a function where it is called (also with its call() or apply() function), so reading
 * a function to detect it (e.g. typeof Object.assign) is allowed, and a global where no typeof guards it
 */
function findLaterMembers(program) {
    const found = [];
    const strings = getStringVars(program);

    walk(program, (node, depth, parents) => {
        let use = getStaticName(node, laterConstants) || getUnguardedGlobal(node, parents, strings);
        if (!use && node.type === "CallExpression" && node.callee.type === "MemberExpression") {
            const callee = node.callee;
            const name = getPropertyName(callee);
            if ((name === "call" || name === "apply") && callee.object.type === "MemberExpression") {
                use = getStaticName(callee.object, laterStatics) || getPrototypeName(callee.object);
            }

            use = use || getStaticName(callee, laterStatics) || getPrototypeName(callee);
            if (!use && name && laterProtoNames.indexOf(name) !== -1 && !(callee.object.type === "Identifier" && laterStatics[callee.object.name])) {
                // A call of a prototype function's name, other than a static function of an object that has some of
                // the static functions (e.g. Object.keys, an ES5 function, and Array.prototype.keys)
                use = "a call of ." + name + "()";
            }
        }

        if (use) {
            found.push(use + " (" + node.loc.start.line + ":" + node.loc.start.column + ")");
        }
    });

    return found.length ? "uses " + found.join(", ") : null;
}

/**
 * Returns a description of the first syntax in the file that ES5 doesn't have, or of its uses of the ES2015 and
 * later functions, constants and globals, or null when it only uses ES5
 */
function findLaterSyntax(relPath, code) {
    let program;
    try {
        program = acorn.parse(isModuleFile(relPath) ? blankModuleSyntax(code) : code, { ecmaVersion: 5, sourceType: "script", locations: true });
    } catch (e) {
        return e.message;
    }

    return findLaterMembers(program);
}

/**
 * Returns whether the code has a "use strict" directive at its top level or in its largest function at the top level
 * (the wrapper or factory function of a bundle, which has the bundle's code), where it applies to the bundle's code,
 * not only to a nested function or a small function next to it
 */
function hasUseStrict(code) {
    const program = acorn.parse(code, { ecmaVersion: "latest", sourceType: "script" });
    let largest = null;
    walk(program, (node, depth) => {
        if (depth === 0 && /Function/.test(node.type) && (!largest || node.end - node.start > largest.end - largest.start)) {
            largest = node;
        }
    });

    const isStrict = (statements) => statements.some((statement) => statement.directive === "use strict");

    return isStrict(program.body) || !!(largest && largest.body.type === "BlockStatement" && isStrict(largest.body.body));
}

/**
 * Checks that the check itself accepts a use of a global only where the guard means that the global exists
 */
function checkGuards() {
    let failed = false;

    [ true, false ].forEach((accepted) => {
        guardCases[accepted ? "accepted" : "rejected"].forEach((code) => {
            const found = findLaterSyntax("a guard", "function test(a) { var UNDEFINED = \"undefined\", FUNCTION = \"function\"; " + code + " }");
            if (accepted ? found : !/^uses Set \(/.test(found)) {
                failed = true;
                console.error("  " + code + ": " + (found || "is accepted") + ", but the global " + (accepted ? "always exists" : "may not exist") + " there");
            }
        });
    });

    if (!failed) {
        console.log("  " + (guardCases.accepted.length + guardCases.rejected.length) + " guards give the expected result");
    }

    return !failed;
}

function checkSyntax() {
    let failed = false;
    let fileCount = 0;

    console.log("\nChecking that the ES5 bundles and dist files only use ES5 syntax and functions:");
    failed = !checkGuards();
    checkDirs.forEach((dir) => {
        const fullDir = path.join(libDir, dir);
        if (!fs.existsSync(fullDir)) {
            console.error("  " + dir + ": not found, run the build first");
            failed = true;
            return;
        }

        const files = listJsFiles(fullDir, []);
        if (!files.length) {
            console.error("  " + dir + ": has no .js files, run the build first");
            failed = true;
        }

        files.forEach((file) => {
            const relPath = toRelPath(file);
            const found = findLaterSyntax(relPath, fs.readFileSync(file, "utf8"));

            fileCount++;
            if (found) {
                failed = true;
                console.error("  " + relPath + ": isn't ES5, " + found);
            }
        });
    });

    if (!failed) {
        console.log("  " + fileCount + " files only use ES5 syntax and functions");
    }

    return !failed;
}

/**
 * Adds the names that a parameter or variable declares, which can be more than one when it is destructured
 */
function addDeclaredNames(pattern, names) {
    if (!pattern) {
        // A skipped element of an array pattern, e.g. [ , b ]
        return;
    }

    if (pattern.type === "Identifier") {
        names.push(pattern.name);
    } else if (pattern.type === "ObjectPattern") {
        pattern.properties.forEach((property) => addDeclaredNames(property.type === "Property" ? property.value : property, names));
    } else if (pattern.type === "ArrayPattern") {
        pattern.elements.forEach((element) => addDeclaredNames(element, names));
    } else {
        // A default value (left) or a rest element (argument)
        addDeclaredNames(pattern.left || pattern.argument, names);
    }
}

/**
 * Returns a description of the for loops in the code that Safari 10 rejects with a syntax error (e.g. "Cannot declare a
 * let variable twice"), so nothing in the file runs (https://bugs.webkit.org/show_bug.cgi?id=171041), or of the error
 * when the code can't be parsed, otherwise null: a loop directly in the body of a function, or at the top level of the
 * code (not in a block, an if or a label), with a let or const variable that has the name of a parameter, a var or a
 * function of that function. This is valid code, which other browsers and Node accept. A loop before the var or function
 * is also returned, which Safari 10 accepts, as it only knows the names that it has already read.
 */
function findRejectedLoops(code) {
    const found = [];

    function checkStatements(statements, params) {
        const names = [];
        params.forEach((param) => addDeclaredNames(param, names));
        statements.forEach((statement) => {
            if (statement.type === "FunctionDeclaration") {
                names.push(statement.id.name);
            }

            // A var in a nested block (but not in a nested function) is also a variable of the function
            walk(statement, (node, depth) => {
                if (depth === 0 && node.type === "VariableDeclaration" && node.kind === "var") {
                    node.declarations.forEach((declaration) => addDeclaredNames(declaration.id, names));
                }
            });
        });

        statements.forEach((statement) => {
            const loopVar = /^For/.test(statement.type) ? (statement.init || statement.left) : null;
            if (loopVar && loopVar.type === "VariableDeclaration" && loopVar.kind !== "var") {
                const loopNames = [];
                loopVar.declarations.forEach((declaration) => addDeclaredNames(declaration.id, loopNames));
                loopNames.filter((name) => names.indexOf(name) !== -1).forEach((name) => {
                    found.push("\"" + name + "\" (" + statement.loc.start.line + ":" + statement.loc.start.column + ")");
                });
            }
        });
    }

    let program;
    try {
        program = acorn.parse(code, { ecmaVersion: "latest", sourceType: "script", locations: true });
    } catch (e) {
        return "can't be parsed, " + e.message;
    }

    checkStatements(program.body, []);
    walk(program, (node) => {
        if (/Function/.test(node.type) && node.body.type === "BlockStatement") {
            checkStatements(node.body.body, node.params);
        }
    });

    return found.length ? "has a loop variable with the name of a parameter or variable of its function: " + found.join(", ") : null;
}

function checkLoops() {
    let failed = false;

    console.log("\nChecking that the ES2015+ bundles have no loop that Safari 10 rejects:");
    const fullDir = path.join(libDir, loopCheckDir);
    const files = fs.existsSync(fullDir) ? listJsFiles(fullDir, []) : [];
    if (!files.length) {
        console.error("  " + loopCheckDir + ": has no .js files, run the build first");
        failed = true;
    }

    files.forEach((file) => {
        const found = findRejectedLoops(fs.readFileSync(file, "utf8"));
        if (found) {
            failed = true;
            console.error("  " + toRelPath(file) + ": " + found);
        }
    });

    if (!failed) {
        console.log("  " + files.length + " files have no such loop");
    }

    return !failed;
}

/**
 * Waits for a promise (or thenable) from the vm context to settle and returns a description of any difference from
 * the expected value
 */
function checkSettled(name, getPromise, expected) {
    return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(name + ": didn't settle within " + settleTimeout + "ms"), settleTimeout);
        function done(problem) {
            clearTimeout(timer);
            resolve(problem);
        }

        try {
            getPromise().then((value) => {
                const actual = JSON.stringify(value);
                done(actual === JSON.stringify(expected) ? null : name + ": resolved with " + actual + ", expected " + JSON.stringify(expected));
            }, (reason) => {
                done(name + ": rejected with " + reason);
            });
        } catch (e) {
            done(name + ": threw " + e);
        }
    });
}

/**
 * Returns the rejected promise (or thenable) once a rejection handler is added to it, so a helper that throws before
 * it uses the promise (e.g. a missing Promise.allSettled) fails its case, where the unhandled rejection would end the
 * run before the other cases are reported
 */
function handled(promise) {
    promise.then(null, () => {
        // Handled by the case
    });

    return promise;
}

/**
 * Returns the global Promise class of the vm context (a built-in global isn't a property of the context object)
 */
function getContextPromise(context) {
    return vm.runInContext("typeof Promise !== \"undefined\" ? Promise : undefined", context);
}

/**
 * Returns a case for each of the functions (by name) of the target, which passes it an iterable whose result throws an
 * error when its value is read: the promise must reject with that error, and the iterator must not be closed (its
 * return() must not be called). The iterator has only this result, so a function that ignores the error fails its case,
 * where it would otherwise never stop reading results.
 */
function getIteratorCases(target, prefix, names) {
    return names.map((name) => [ prefix + name + "() with a value that throws", () => {
        let closed = 0;
        const results = [ {
            done: false,
            get value() {
                throw new Error("no value");
            }
        } ];
        const iterable = {
            [Symbol.iterator]: () => ({
                next: () => results.shift() || { done: true, value: undefined },
                return: () => {
                    closed++;
                    return {};
                }
            })
        };

        return target[name](iterable).then(() => "resolved", (reason) => ({ rejected: reason.message, closed: closed }));
    }, { rejected: "no value", closed: 0 } ]);
}

/**
 * Returns a thenable whose then() calls back before it returns, and doesn't return a promise
 */
function createThenable(value) {
    return { then: (resolve) => {
        resolve(value);
    } };
}

/**
 * Returns a promise that resolves with the values that doAwait() has called its resolve function with when it returns, for a
 * thenable that resolves with another one, the value of the promise that it returns, and whether that is a promise of the
 * runtime's Promise class
 */
function getAwaited(context, api) {
    const calls = [];
    const result = api.doAwait(createThenable(createThenable(1)), (value) => {
        calls.push(value);
        return value + 1;
    });
    const called = calls.slice();
    const PromiseCls = getContextPromise(context);

    return result.then((value) => [ called, value, !!PromiseCls && result instanceof PromiseCls ]);
}

/**
 * Returns the cases of an ES2015+ bundle on a runtime without a Promise class: the functions that create a native promise
 * must throw a TypeError, as this build leaves out the fallback that the ES5 build has, and the other ones must work
 */
function getNoPromiseCases(context, api) {
    const unsupported = "TypeError: Promise: not supported by this runtime";

    // The error is of the vm context's TypeError class, so it is compared by its name and message
    function getError(create) {
        try {
            const result = create();
            result && result.then && handled(result);
        } catch (e) {
            return Promise.resolve(e.name + ": " + e.message);
        }

        return Promise.resolve("didn't throw");
    }

    const executor = (resolve) => resolve(1);
    const nativeCalls = {
        createPromise: executor,
        createNativePromise: executor,
        createTimeoutPromise: 1
    };
    [ "create", "createNative" ].forEach((prefix) => {
        [ "Resolved", "Rejected" ].forEach((name) => nativeCalls[prefix + name + "Promise"] = 1);
        [ "All", "AllSettled", "Race", "Any" ].forEach((name) => nativeCalls[prefix + name + "Promise"] = [ 1 ]);
    });

    return Object.keys(nativeCalls).map((name) =>
        [ name + " without a Promise class", () => getError(() => api[name](nativeCalls[name])), unsupported ]
    ).concat([
        [ "createPromise with a global Promise getter that throws", () => getError(() => {
            vm.runInContext("Object.defineProperty(this, \"Promise\", { configurable: true, get: function () { throw new Error(\"getter\"); } });", context);
            try {
                api.createPromise(executor);
            } finally {
                vm.runInContext("delete this.Promise;", context);
            }
        }), unsupported ],
        [ "doAwait with a thenable without a Promise class", () => getError(() => api.doAwait(createThenable(1), (value) => value)), unsupported ],
        [ "createAsyncPromise without a Promise class", () => api.createAsyncPromise((resolve) => resolve(2)), 2 ],
        [ "createSyncPromise without a Promise class", () => api.createSyncPromise((resolve) => resolve(2)), 2 ],
        [ "createIdlePromise without a Promise class", () => api.createIdlePromise((resolve) => resolve(2), 1), 2 ],
        [ "createAsyncAllPromise without a Promise class", () => api.createAsyncAllPromise([ 1, createThenable(createThenable(2)) ]), [ 1, 2 ] ]
    ], [
        [ "createPromise", () => api.createPromise((resolve) => resolve(3)), 3 ],
        [ "doAwait with a thenable", () => getAwaited(context, api), [ [ 1 ], 2, false ] ]
    ].map((theCase) => [ theCase[0] + " with setCreatePromiseImpl", () => {
        api.setCreatePromiseImpl(api.createAsyncPromise);
        try {
            return theCase[1]();
        } finally {
            // The other cases use the default implementation
            api.setCreatePromiseImpl(null);
        }
    }, theCase[2] ]));
}

/**
 * Returns the cases of the native and default functions of an ES2015+ bundle that must use the runtime's Promise class:
 * each must return a promise of that class, the native all, allSettled, race and any functions must call the class's
 * function, and the resolved functions must return a promise of that class unchanged, also before ES2018, whose promises
 * have no finally(), so they are only recognized by their class
 */
function getNativeCases(PromiseCls, api) {
    const calls = [];
    [ "all", "allSettled", "race", "any" ].forEach((name) => {
        const theFunc = PromiseCls[name];
        PromiseCls[name] = function () {
            calls.push(name);
            return theFunc.apply(this, arguments);
        };
    });

    // Returns the promise, or when it isn't the expected one a promise that rejects with the problem, so that the case of a
    // rejected promise, which compares the reason, also fails and reports it
    function check(name, args, calledName) {
        calls.length = 0;
        const thePromise = api[name].apply(null, args);
        // Read the list now, as the next case resets it
        const called = calls.join();
        let problem;
        if (!(thePromise instanceof PromiseCls)) {
            problem = "didn't return a promise of the Promise class";
        } else if (called !== (calledName || "")) {
            problem = "called [" + called + "] of the Promise class instead of [" + (calledName || "") + "]";
        }

        if (problem) {
            thePromise && thePromise.then && handled(thePromise);
            return Promise.reject(problem);
        }

        return thePromise;
    }

    function isUnchanged(name) {
        const finallyDesc = Object.getOwnPropertyDescriptor(PromiseCls.prototype, "finally");
        const thePromise = api.createNativePromise((resolve) => resolve(1));
        delete PromiseCls.prototype.finally;
        try {
            return Promise.resolve(api[name](thePromise) === thePromise);
        } finally {
            Object.defineProperty(PromiseCls.prototype, "finally", finallyDesc);
        }
    }

    const label = " with the Promise class";
    const settled = [ { status: "fulfilled", value: 1 } ];
    const executor = (resolve) => resolve(1);

    return [
        [ "createPromise" + label, () => check("createPromise", [ executor ]), 1 ],
        [ "createNativePromise" + label, () => check("createNativePromise", [ executor ]), 1 ],
        [ "createTimeoutPromise" + label, () => check("createTimeoutPromise", [ 1, true, "done" ]), "done" ]
    ].concat(...[ "create", "createNative" ].map((prefix) => {
        // Only the native functions use the functions of the class
        const called = (name) => prefix === "createNative" ? name : "";

        return [
            [ prefix + "ResolvedPromise" + label, () => check(prefix + "ResolvedPromise", [ 1 ]), 1 ],
            [ prefix + "ResolvedPromise with a promise without finally()", () => isUnchanged(prefix + "ResolvedPromise"), true ],
            [ prefix + "RejectedPromise" + label, () => check(prefix + "RejectedPromise", [ "e" ]).then(() => "resolved", (reason) => reason), "e" ],
            [ prefix + "AllPromise" + label, () => check(prefix + "AllPromise", [ [ 1 ] ], called("all")), [ 1 ] ],
            [ prefix + "AllSettledPromise" + label, () => check(prefix + "AllSettledPromise", [ [ 1 ] ], called("allSettled")), settled ],
            [ prefix + "RacePromise" + label, () => check(prefix + "RacePromise", [ [ 1 ] ], called("race")), 1 ],
            [ prefix + "AnyPromise" + label, () => check(prefix + "AnyPromise", [ [ 1 ] ], called("any")), 1 ]
        ];
    }));
}

/**
 * Returns a promise that resolves with the name of the event that the bundle logs for an unhandled rejection, whether it
 * also logs the message of the Error, and the type of the console once it has been removed. The bundle logs it as the
 * runtime has nothing to dispatch the event on. There is then another unhandled rejection without a console: an error that
 * is thrown for it, from a timer, is reported by checkLoad
 * @param context - The vm context
 * @param createRejected - Creates a promise of the bundle that is rejected with the reason that it is called with
 */
function getLoggedRejection(context, createRejected) {
    const rejectPromise = () => createRejected(new Error("the reason"));

    return new Promise((resolve) => {
        context.console = {
            error: (name, message, reason) => {
                vm.runInContext("delete this.console;", context);
                rejectPromise();
                // Wait until the bundle has handled it, which it does from a timer of 10ms
                setTimeout(() => resolve([ name, String(reason).indexOf("the reason") !== -1, vm.runInContext("typeof console", context) ]), 100);
            }
        };
        rejectPromise();
    });
}

/**
 * Returns the cases of a bundle that is loaded in the vm context, each with its name, a function that returns a promise
 * and the value that the promise must resolve with
 */
function getCases(context, bundle) {
    // An ES5 runtime has no Symbol, so it has no iterables, and ts-utils looks for Symbol in the global object
    const hasIterables = (bundle.es6 || bundle.hasPromise) && !bundle.noGlobal;
    const getRejectionCase = (createRejected) =>
        [ "an unhandled rejection", () => getLoggedRejection(context, createRejected), [ "unhandledrejection", true, "undefined" ] ];

    if (bundle.polyfill) {
        const PromiseCls = getContextPromise(context);
        if (typeof PromiseCls !== "function") {
            return [ [ "global Promise", () => { throw new Error("the bundle didn't install a Promise class"); } ] ];
        }

        return [
            [ "new Promise()", () => new PromiseCls((resolve) => resolve(1)), 1 ],
            [ "Promise.all()", () => PromiseCls.all([ 1, new PromiseCls((resolve) => resolve(2)), { then: (resolve) => resolve(3) } ]), [ 1, 2, 3 ] ],
            [ "Promise.allSettled()", () => PromiseCls.allSettled([ handled(PromiseCls.reject("e")), 4 ]), [ { status: "rejected", reason: "e" }, { status: "fulfilled", value: 4 } ] ],
            [ "Promise.resolve()", () => PromiseCls.resolve({ then: (resolve) => resolve(5) }), 5 ],
            [ "Promise.reject()", () => PromiseCls.reject(new Error("x")).catch(() => 6), 6 ]
        ].concat(hasIterables ? getIteratorCases(PromiseCls, "Promise.", [ "all", "allSettled" ]) : [],
            // The runtime's own Promise class reports its unhandled rejections itself
            bundle.hasPromise ? [] : [ getRejectionCase((reason) => PromiseCls.reject(reason)) ]);
    }

    const api = context.nevware21 && context.nevware21["ts-async"];
    if (!api) {
        return [ [ "nevware21[\"ts-async\"]", () => { throw new Error("the bundle didn't define its namespace"); } ] ];
    }

    if (bundle.noPromise) {
        return getNoPromiseCases(context, api);
    }

    // The race is against a promise that never settles: two timers can run in either order on a busy machine
    return [
        [ "createPromise", () => api.createPromise((resolve) => resolve(1)), 1 ],
        [ "createNativePromise", () => api.createNativePromise((resolve) => resolve(2), 1), 2 ],
        [ "createNativeAllPromise", () => api.createNativeAllPromise([ 1, api.createNativePromise((resolve) => resolve(2)) ]), [ 1, 2 ] ],
        [ "createSyncPromise", () => api.createSyncPromise((resolve) => resolve(3)), 3 ],
        [ "createIdlePromise", () => api.createIdlePromise((resolve) => resolve(4), 1), 4 ],
        [ "createAllPromise", () => api.createAllPromise([ 1, api.createAsyncResolvedPromise(2), { then: (resolve) => resolve(3) }, 0, createThenable(createThenable(4)) ]), [ 1, 2, 3, 0, 4 ] ],
        [ "createAllSettledPromise", () => api.createAllSettledPromise([ handled(api.createRejectedPromise("e")), 1 ]), [ { status: "rejected", reason: "e" }, { status: "fulfilled", value: 1 } ] ],
        [ "createRacePromise", () => api.createRacePromise([ api.createPromise(() => {}), api.createTimeoutPromise(1, true, "fast") ]), "fast" ],
        [ "createAnyPromise", () => api.createAnyPromise([ handled(api.createRejectedPromise("e")), api.createResolvedPromise(5) ]), 5 ],
        [ "createResolvedPromise", () => api.createResolvedPromise({ then: (resolve) => resolve(6) }), 6 ],
        [ "doAwait with a thenable", () => getAwaited(context, api), [ [ 1 ], 2, !!bundle.es6 ] ],
        [ "PolyPromise", () => api.PolyPromise.all([ new api.PolyPromise((resolve) => resolve(7)) ]), [ 7 ] ],
        getRejectionCase((reason) => api.createAsyncPromise((resolve, reject) => reject(reason)))
    ].concat(hasIterables ? getIteratorCases(api, "", [ "createAllPromise", "createAllSettledPromise", "createRacePromise", "createAnyPromise",
        "createNativeAllSettledPromise" ]) : []).concat(bundle.es6 && bundle.noGlobal ? getNativeCases(getContextPromise(context), api) : []);
}

/**
 * Calls each case and returns the problems found, once the promises of all the cases have settled
 */
async function runCases(cases) {
    const results = await Promise.all(cases.map((theCase) => checkSettled(theCase[0], theCase[1], theCase[2])));

    return results.filter((problem) => !!problem);
}

/**
 * Returns the description of the runtime that a bundle is loaded on
 */
function getRuntimeLabel(bundle) {
    const parts = [];
    if (bundle.after) {
        parts.push("after " + bundle.after);
    }

    if (bundle.hasPromise) {
        parts.push("with a Promise class without " + (bundle.noStatics ? "static functions" : "allSettled"));
    }

    if (bundle.noPromise) {
        parts.push("without a Promise class");
    }

    if (bundle.noGlobal) {
        parts.push("without a global object");
    }

    return parts.length ? " (" + parts.join(", ") + ")" : "";
}

async function checkLoad() {
    let failed = false;

    console.log("\nLoading the ES5 bundles on a runtime without ES2015 globals and functions (or with them, where noted), and the ES2015+ bundles:");
    for (const bundle of loadBundles) {
        const files = bundle.after ? [ bundle.after, bundle.file ] : [ bundle.file ];
        const label = bundle.file + getRuntimeLabel(bundle);
        const problems = [];
        let threw = false;
        let isReported = false;
        const missing = files.filter((file) => !fs.existsSync(path.join(libDir, file)));
        if (missing.length) {
            console.error("  " + missing.join(", ") + ": not found, run the build first");
            failed = true;
            continue;
        }

        // A browser like context: the global object is also "window" and "self", with the host's timers
        const context = vm.createContext({
            setTimeout: (callback, timeout, ...args) => setTimeout(() => {
                try {
                    callback(...args);
                } catch (e) {
                    // Otherwise it would end the run before the other problems are reported
                    problems.push("threw from a timer: " + e);
                    if (isReported) {
                        console.error("  " + label + ": threw from a timer after its result was reported: " + e);
                        process.exitCode = 1;
                    }
                }
            }, timeout),
            clearTimeout: clearTimeout
        });
        if (!bundle.noGlobal) {
            vm.runInContext("this.window = this.self = this;", context);
        }

        if (bundle.hasPromise) {
            // A runtime with the ES2015+ globals, whose Promise class doesn't have allSettled (added in ES2020)
            vm.runInContext("delete Promise.allSettled;", context);
            if (bundle.noStatics) {
                vm.runInContext("Object.getOwnPropertyNames(Promise).forEach(function (name) { name !== \"prototype\" && delete Promise[name]; });", context);
            }
        } else if (!bundle.es6) {
            vm.runInContext(removeLaterGlobals, context);
        } else if (bundle.noPromise) {
            vm.runInContext("delete this.Promise;", context);
        }

        if (bundle.noGlobal) {
            vm.runInContext("delete this.globalThis;", context);
        }

        files.forEach((file) => {
            if (!problems.length) {
                // Only the polyfills bundle may add (or change) the global Promise, and only when there isn't one
                const isPolyfill = file === bundle.file ? !!bundle.polyfill : file === bundle.after;
                const promiseBefore = getContextPromise(context);
                const promiseNamesBefore = Object.getOwnPropertyNames(promiseBefore || {});
                const allowed = isPolyfill && !promiseBefore ? allowedGlobals.concat(polyfillGlobals) : allowedGlobals;
                const globalsBefore = Object.getOwnPropertyNames(context);
                const code = fs.readFileSync(path.join(libDir, file), "utf8");
                try {
                    // Parses the code, so it also throws when it isn't valid
                    if (!hasUseStrict(code)) {
                        problems.push(file + " doesn't have a \"use strict\" directive");
                    }

                    vm.runInContext(code, context, { filename: file });
                    if (bundle.throws && file === bundle.file) {
                        problems.push(file + " didn't throw a " + bundle.throws + " while loading");
                    }
                } catch (e) {
                    threw = true;
                    if (!bundle.throws || file !== bundle.file || !e || e.name !== bundle.throws) {
                        problems.push(file + " threw while loading: " + e);
                    }
                }

                Object.getOwnPropertyNames(context).forEach((name) => {
                    if (globalsBefore.indexOf(name) === -1 && allowed.indexOf(name) === -1) {
                        problems.push(file + " added the global \"" + name + "\"");
                    }
                });

                if ((!isPolyfill || promiseBefore) && getContextPromise(context) !== promiseBefore) {
                    problems.push(file + " changed the global \"Promise\"");
                }

                Object.getOwnPropertyNames(promiseBefore || {}).forEach((name) => {
                    if (promiseNamesBefore.indexOf(name) === -1 && nativePromiseNames.indexOf(name) === -1) {
                        problems.push(file + " added Promise." + name + ", which the native Promise class doesn't have");
                    }
                });
            }
        });

        if (!problems.length && !threw) {
            problems.push(...await runCases(getCases(context, bundle)));

            const api = context.nevware21 && context.nevware21["ts-async"];
            if (bundle.noPromise && api) {
                // Add the class after the other cases have finished, as they must work without it. An async function
                // returns a promise of the context's own Promise class, also when the global was deleted
                const PromiseCls = vm.runInContext("this.Promise = (async function () {})().constructor", context);
                problems.push(...await runCases(getNativeCases(PromiseCls, api)));
            }
        }

        isReported = true;
        if (problems.length) {
            failed = true;
            console.error("  " + label + ":");
            problems.forEach((problem) => console.error("    - " + problem));
        } else if (threw) {
            console.log("  " + label + ": threw a " + bundle.throws + " while loading, as expected");
        } else {
            console.log("  " + label + ": loaded and ran its " + (bundle.polyfill ? "Promise" : "helpers"));
        }
    }

    return !failed;
}

(async () => {
    const syntaxOk = checkSyntax();
    const loopsOk = checkLoops();
    const loadOk = await checkLoad();
    if (!syntaxOk || !loopsOk || !loadOk) {
        console.error("\nThe ES5 output doesn't only use ES5, or the bundles have a loop that Safari 10 rejects or don't load as expected.");
        process.exit(1);
    }
})();
