import nodeResolve from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import cleanup from 'rollup-plugin-cleanup';
import minify from "rollup-plugin-minify-es";
import sourcemaps from 'rollup-plugin-sourcemaps';
import MagicString from 'magic-string';

const UglifyJs = require('uglify-js');

const { version, dependencies } = require("./package.json");
const outputName = "ts-async";
const polyFillOutputName = "ts-polyfills-async";
const banner = [
    "/*!",
    ` * NevWare21 Solutions LLC - ts-async, ${version}`,
    " * https://github.com/nevware21/ts-async",
    " * Copyright (c) NevWare21 Solutions LLC and contributors. All rights reserved.",
    " * Licensed under the MIT license.",
    " */"
].join("\n");

const polyFillBanner = [
    "/*!",
    ` * NevWare21 Solutions LLC - ts-async Polyfills, ${version}`,
    " * https://github.com/nevware21/ts-async",
    " * Copyright (c) NevWare21 Solutions LLC and contributors. All rights reserved.",
    " * Licensed under the MIT license.",
    " */"
].join("\n");

function isSourceMapEnabled(options) {
    if (options) {
        return options.sourceMap !== false && options.sourcemap !== false;
    }

    return false;
}

function _doMinify(code, filename, options, chunkOptions) {
    var theCode = {};
    theCode[filename] = code;

    let theOptions = Object.assign({}, options);
    if (theOptions.hasOwnProperty("sourcemap")) {
        delete theOptions.sourcemap;
    }

    if (isSourceMapEnabled(options)) {
        theOptions.sourceMap = {
            filename: filename
        };
        if (filename) {
            theOptions.sourceMap.url = filename + ".map";
        }
    }

    var result = UglifyJs.minify(theCode, theOptions);

    if (result.error) {
        throw new Error(JSON.stringify(result.error));
    }

    var transform = {
        code: result.code
    };

    if (isSourceMapEnabled(options) && result.map) {
        transform.map = result.map;
    }

    return transform;
}

export function uglify3(options = {}) {

    return {
        name: "internal-rollup-uglify-js",
        renderChunk(code, chunk, chkOpt) {
            return _doMinify(code, chunk.filename, options, chkOpt);
        }
    }
}

// Normalize the emitted spacing of PURE annotations that sit inside parentheses.
// (Token sequences are described in prose below rather than written literally so
// Rollup's own annotation scanner does not flag this comment while loading the
// config.) The wrapping parens are kept deliberately - they preserve tree-shaking
// on older Rollup/Webpack/Terser toolchains that only honor the annotation when it
// hugs the call. However TypeScript (and some source sites) emit the annotation
// with whitespace after the open paren - an open paren, a space, then the comment -
// which Rolldown (Vite 8) treats as an invalid annotation location and ignores,
// emitting [INVALID_ANNOTATION] and losing DCE. This rewrites those spaced forms
// (including the inner-space variant and the at-sign spelling) back to the
// canonical form with the comment flush against the open paren, which every
// bundler accepts. Uses magic-string so the generated sourcemap stays valid.
export function fixPureAnnotations() {
    const pureRe = /\(\s{0,5}\/\*\s{0,5}([#@])__PURE__\s{0,5}\*\//g;

    return {
        name: "fix-pure-annotations",
        renderChunk(code) {
            const magic = new MagicString(code);

            for (const match of code.matchAll(pureRe)) {
                const canonical = "(/*" + match[1] + "__PURE__*/";
                if (match[0] !== canonical) {
                    magic.overwrite(match.index, match.index + match[0].length, canonical);
                }
            }

            if (!magic.hasChanged()) {
                return null;
            }

            return {
                code: magic.toString(),
                map: magic.generateMap({ hires: true })
            };
        }
    };
}

function sourcemapTransformer(options) {
    let githubRawUrl = "https://raw.githubusercontent.com/nevware21/ts-async/refs/tags/" + version + "/";

    return (relativePath, sourceMapPath) => {
        let normalizePath = relativePath.replace(/\\/g, "/");
        let httpIdx = normalizePath.indexOf("https:/");
        if (httpIdx != -1) {
            // Reuse existing URL
            let url = relativePath.substring(httpIdx + 7);
            if (url.startsWith("/")) {
                url = url.substring(1);
            }

            return "https://" + url;
        }

        let srcPath = normalizePath.replace(/\.\.\//g, "");
        if (srcPath.startsWith("src/")) {
            return githubRawUrl + "lib/" + srcPath;
        }

        return relativePath;
    };
}

const rollupConfigFactory = (srcPath, destPath, isMinified, path, format = "iife", postfix = "") => {
    // The ES2015 bundles (bundle/es6) include the ES2015 build of ts-utils, which its exports map selects with the
    // "es2015" condition: a bundler that reads a package's exports ignores its main fields (e.g. "esnext")
    const isEs6 = destPath.endsWith("/es6");
    const mainFields = isEs6 ? [ "esnext", "module", "main" ] : [ "module", "main" ];

    const taskRollupConfig = {
        input: `./${srcPath}/index.js`,
        output: {
            file: `./${destPath}/${path}/${outputName}${postfix}.js`,
            banner: banner,
            format: format,
            name: "nevware21.ts-async",
            freeze: false,
            sourcemap: true,
            sourcemapPathTransform: sourcemapTransformer(),
            exports: "named",
        },
        external: [ "fs", "path" ],
        plugins: [
            sourcemaps(),
            nodeResolve({
                module: true,
                browser: false,
                preferBuiltins: true,
                mainFields: mainFields,
                exportConditions: isEs6 ? [ "es2015" ] : []
            }),
            commonjs(),
            cleanup({
                comments: [
                    /[#@]__/,
                    /^!/
                ]
            })
        ]
    };

    if (isMinified) {
        taskRollupConfig.output.file = `./${destPath}/${path}/${outputName}${postfix}.min.js`;
        if (format !== "esm") {
            taskRollupConfig.plugins.push(
                uglify3({
                    ie8: false,
                    // The UMD and IIFE bundles are scripts, so they are not minified as an ES module, which uglify-js
                    // does by default ("module": true): it would write arrow functions (ES2015) into the ES5 bundles,
                    // drop the "use strict" directive and treat the top level as a module scope, and with "toplevel"
                    // it would turn the wrapper's top level names into globals of the page
                    module: false,
                    toplevel: false,
                    compress: {
                        passes:3,
                        unsafe: true,
                        // Reading a property can run code or throw, so it must not be moved or dropped, which uglify-js does by
                        // default ("strict"): it moved reading the value of an iterator's result, so an iterator whose value
                        // throws was also closed (its return() was called)
                        pure_getters: false
                    },
                    mangle: {
                        // Don't give a loop variable the name of a parameter or variable of its function, e.g.
                        // "function(t){for(let t=0;...)}", which Safari 10 rejects, so nothing in the bundle would run
                        // (https://bugs.webkit.org/show_bug.cgi?id=171041). The webkit option of the output is for another bug
                        webkit: true
                    },
                    output: {
                        preamble: banner,
                        webkit:true
                    }
                })
            );
        } else {
            taskRollupConfig.plugins.push(
                minify({
                    ie8: false,
                    toplevel: true,
                    compress: {
                        passes:3,
                        unsafe: true
                    },
                    output: {
                        preamble: banner,
                        webkit:true
                    }
                })
            );
        }
    }

    // Run last so it normalizes the final emitted chunk (after uglify on minified targets)
    taskRollupConfig.plugins.push(fixPureAnnotations());

    return taskRollupConfig;
};

const rollupConfigMainEntry = (srcPath, destPath, path, format = "umd") => {
    const taskRollupConfig = {
        input: `./${srcPath}/index.js`,
        output: {
            file: `./${destPath}/${path}/${outputName}.js`,
            banner: banner,
            format: format,
            name: "nevware21.ts-async",
            freeze: false,
            sourcemap: true,
            sourcemapPathTransform: sourcemapTransformer(),
            exports: "named",
            globals: {
                "@nevware21/ts-utils": "nevware21.ts-utils"
            }
        },
        external: [ "fs", "path", "@nevware21/ts-utils" ],
        plugins: [
            sourcemaps(),
            cleanup({
                comments: [
                    /[#@]__/,
                    /^!/,
                    "some",
                    "ts"
                ]
            }),
            fixPureAnnotations(),
            {
                // The files which the "browser" condition gives a tool that sets it and none of "module", "react-native"
                // and "node", as in @nevware21/ts-utils (from v0.21.2), which would otherwise use the ES module for an
                // import and the UMD module for a require(), so an application (or a test) which does both would have
                // two copies of the package (e.g. Jest's ES module mode with jsdom, Metro for the web, Wrangler, and
                // esbuild with its own conditions). An import gets mod/browser.js and a require() main/browser.js, and
                // both only load main/browser-impl.js, which is the UMD module (e.g. for Jest), so there is one copy.
                // The "browser" field of lib/package.json replaces main/browser-impl.js with the ES module, so a bundler
                // which reads the field (e.g. esbuild, Wrangler and Metro for the web) uses the ES module for both, which
                // esbuild and Wrangler tree-shake (Metro doesn't tree-shake). The field names main/browser-impl.js, not
                // main/browser.js, as esbuild only replaces a file which another file of the package loads, not the one
                // which "exports" gives it. It doesn't name the UMD module either, as Browserify, which doesn't support
                // an ES module, reads the field too. It also names mod/browser.js, as Vite 6 and 7 use the field for the
                // file which "exports" gives an import, but for the file which that one loads they read the nearest
                // package.json, which is the one of its folder and has no "browser" field, so they used the UMD module
                name: "browser-entries",
                generateBundle() {
                    const emit = (fileName, source) => this.emitFile({ type: "asset", fileName: fileName, source: source + "\n" });
                    if (format === "es") {
                        emit("browser.js", "export * from \"../main/browser-impl.js\";");
                    } else {
                        emit("browser.js", "module.exports = require(\"./browser-impl.js\");");
                        emit("browser-impl.js", `module.exports = require("./${outputName}.js");`);
                    }
                }
            }
        ].concat(format === "es" ? [{
            // The ES module is a .js file, and the package's package.json doesn't set "type" (its main modules are UMD),
            // so the ES module's folder has a package.json which does, as in @nevware21/ts-utils: a tool which uses
            // Node's rules to tell whether a .js file is an ES module (e.g. Jest's ES module mode, which gives an import
            // mod/browser.js with jsdom) otherwise runs it as CommonJS and fails. It is also the nearest package.json of
            // the file, which esbuild, Parcel, webpack and Rspack read "sideEffects" from, and which webpack and Rspack
            // read the version of a Module Federation shared module from (without it they share the package as version 0).
            // Webpack before 5.97 also reads the version of a shared ts-utils which the package needs from it, so it has
            // the dependencies (without them webpack warns and does not check the version; ts-utils has no dependencies).
            // It has no name, as with one a tool takes the folder for the package (e.g. rollup-plugin-license, which finds
            // no license in it).
            // The ES module has no side effects, but "sideEffects" lists browser.js, as esbuild otherwise leaves out its
            // "export *". When a bundle also has a require() of the package, esbuild wraps the ES module in a function, and
            // the "export *" is what calls it for an import, so without it the functions of the package fail (see issue
            // #627). lib/package.json lists each mod/browser.js too, as Rolldown and Vite 8 do the same and read
            // "sideEffects" from there
            name: "module-package-json",
            generateBundle() {
                const source = { type: "module", sideEffects: [ "./browser.js" ], version: version, dependencies: dependencies };
                this.emitFile({ type: "asset", fileName: "package.json", source: JSON.stringify(source, null, 4) + "\n" });
            }
        }] : [])
    };

    return taskRollupConfig;
};

const polyfillRollupConfigFactory = (srcPath, destPath, isMinified, format = "iife", postfix = "") => {
    const taskRollupConfig = {
        input: `./${srcPath}/polyfills.js`,
        output: {
            file: `./${destPath}/${polyFillOutputName}${postfix}.js`,
            banner: polyFillBanner,
            format: format,
            name: "nevware21.ts-async",
            freeze: false,
            sourcemap: true,
            sourcemapPathTransform: sourcemapTransformer(),
            exports: "named",
        },
        external: [ "fs", "path" ],
        plugins: [
            sourcemaps(),
            nodeResolve({
                module: true,
                browser: false,
                preferBuiltins: true
            }),
            commonjs(),
            cleanup({
                comments: [
                    /[#@]__/,
                    /^!/
                ]
            })
        ]
    };

    if (isMinified) {
        taskRollupConfig.output.file = `./${destPath}/${polyFillOutputName}${postfix}.min.js`;
        taskRollupConfig.plugins.push(
            uglify3({
                ie8: false,
                // The polyfills are an ES5 script, so they are not minified as an ES module (which allows arrow functions)
                // and the names at its top level are not changed or added
                module: false,
                toplevel: false,
                // See rollupConfigFactory for pure_getters and webkit
                compress: {
                    passes:3,
                    unsafe: true,
                    pure_getters: false
                },
                mangle: {
                    webkit: true
                },
                output: {
                    preamble: polyFillBanner,
                    webkit:true
                }
            })
        );
    }

    // Run last so it normalizes the final emitted chunk (after uglify on minified targets)
    taskRollupConfig.plugins.push(fixPureAnnotations());

    return taskRollupConfig;
};

export default [
    polyfillRollupConfigFactory("build/es5/mod", "bundle/es5", true),
    polyfillRollupConfigFactory("build/es5/mod", "bundle/es5", false),

    rollupConfigMainEntry("build/es5/mod", "dist/es5", "main", "umd"),
    rollupConfigMainEntry("build/es6/mod", "dist/es6", "main", "umd"),
    rollupConfigMainEntry("build/es5/mod", "dist/es5", "mod", "es"),
    rollupConfigMainEntry("build/es6/mod", "dist/es6", "mod", "es"),

    // Self contained bundles (Used for testing -- will be removed in a future release)
    rollupConfigFactory("build/es5/mod", "dist/es5", false, "umd", "umd"),

    // ES5 Bundles
    rollupConfigFactory("build/es5/mod", "bundle/es5", false, "iife", "iife"),
    rollupConfigFactory("build/es5/mod", "bundle/es5", true, "iife", "iife"),
    rollupConfigFactory("build/es5/mod", "bundle/es5", false, "umd", "umd"),
    rollupConfigFactory("build/es5/mod", "bundle/es5", true, "umd", "umd"),

    // ES6 Bundles
    rollupConfigFactory("build/es6/mod", "bundle/es6", false, "iife", "iife"),
    rollupConfigFactory("build/es6/mod", "bundle/es6", true, "iife", "iife"),
    rollupConfigFactory("build/es6/mod", "bundle/es6", false, "umd", "umd"),
    rollupConfigFactory("build/es6/mod", "bundle/es6", true, "umd", "umd")
];
