const fs = require("fs");
const path = require("path");

const outputRoots = [
    path.join(__dirname, "../bundle"),
    path.join(__dirname, "../dist")
];

const invalidPureAnnotationRe = /\(\s+\/\*\s*([#@])__PURE__\s*\*\//g;

// The ES5 and ES2015+ builds are compiled from the same source, so they must carry the same
// tree-shaking annotations. If a build loses them (e.g. a tsconfig with "removeComments": true),
// bundlers can no longer drop its unused top-level calls.
const annotationNames = [ "__PURE__", "__NO_SIDE_EFFECTS__" ];
const annotationBuildPairs = [
    [ "dist/es5/mod/ts-async.js", "dist/es6/mod/ts-async.js" ],
    [ "dist/es5/main/ts-async.js", "dist/es6/main/ts-async.js" ]
];

function collectJsFiles(rootPath, output) {
    if (!fs.existsSync(rootPath)) {
        return;
    }

    fs.readdirSync(rootPath).forEach((name) => {
        const fullPath = path.join(rootPath, name);
        const stat = fs.statSync(fullPath);

        if (stat.isDirectory()) {
            collectJsFiles(fullPath, output);
            return;
        }

        if (stat.isFile() && path.extname(name) === ".js") {
            output.push(fullPath);
        }
    });
}

function getLineNumber(content, index) {
    let line = 1;
    for (let lp = 0; lp < index; lp++) {
        if (content.charCodeAt(lp) === 10) {
            line++;
        }
    }

    return line;
}

const jsFiles = [];
outputRoots.forEach((rootPath) => collectJsFiles(rootPath, jsFiles));

if (jsFiles.length === 0) {
    console.error("No generated JavaScript files were found under lib/bundle or lib/dist");
    process.exit(1);
}

const failures = [];

console.log("Scanning generated JavaScript files for PURE annotation spacing...");
console.log("Files discovered: " + jsFiles.length);

jsFiles.forEach((filePath) => {
    const relativeFilePath = path.relative(process.cwd(), filePath).replace(/\\/g, "/");
    console.log(" - Processing " + relativeFilePath);
    const content = fs.readFileSync(filePath, "utf8");
    let match;

    invalidPureAnnotationRe.lastIndex = 0;
    while ((match = invalidPureAnnotationRe.exec(content))) {
        failures.push({
            filePath: relativeFilePath,
            line: getLineNumber(content, match.index),
            sample: match[0]
        });
    }
});

if (failures.length > 0) {
    console.error("Found invalid PURE annotations with leading whitespace after '(':");
    failures.forEach((failure) => {
        console.error(" - " + failure.filePath + ":" + failure.line + " -> " + failure.sample);
    });
    process.exit(1);
}

console.log("PURE annotation spacing check passed for generated bundle/dist JavaScript files.");

function countAnnotations(content, name) {
    const matches = content.match(new RegExp("/\\*\\s*[#@]" + name + "\\s*\\*/", "g"));

    return matches ? matches.length : 0;
}

const countFailures = [];

console.log("\nComparing tree-shaking annotation counts between the ES5 and ES2015+ builds...");

annotationBuildPairs.forEach((pair) => {
    const counts = pair.map((relativePath) => {
        const filePath = path.join(__dirname, "..", relativePath);
        if (!fs.existsSync(filePath)) {
            countFailures.push(relativePath + " was not found");
            return null;
        }

        const content = fs.readFileSync(filePath, "utf8");
        const fileCounts = {};
        annotationNames.forEach((name) => {
            fileCounts[name] = countAnnotations(content, name);
        });

        return fileCounts;
    });

    if (!counts[0] || !counts[1]) {
        return;
    }

    annotationNames.forEach((name) => {
        const es5Count = counts[0][name];
        const es6Count = counts[1][name];
        console.log(" - " + name + ": " + pair[0] + " = " + es5Count + ", " + pair[1] + " = " + es6Count);

        if (es5Count === 0 || es6Count === 0) {
            countFailures.push(name + " is missing: " + pair[0] + " has " + es5Count + ", " + pair[1] + " has " + es6Count);
        } else if (es5Count !== es6Count) {
            countFailures.push(name + " counts differ: " + pair[0] + " has " + es5Count + ", " + pair[1] + " has " + es6Count);
        }
    });
});

if (countFailures.length > 0) {
    console.error("The ES5 and ES2015+ builds do not carry the same tree-shaking annotations:");
    countFailures.forEach((failure) => {
        console.error(" - " + failure);
    });
    process.exit(1);
}

console.log("Tree-shaking annotation counts match between the ES5 and ES2015+ builds.");
