# Functions, callbacks and returned values

Study functions, callbacks and returned values in the context of JavaScript Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```js
///////////////////////////////////
// 4. Functions, Scope and Closures

// JavaScript functions are declared with the `function` keyword.
function upperCase(thing){
    return thing.toUpperCase();
}
upperCase("foo"); // = "FOO"

// Note that the value to be returned must start on the same line as the
// `return` keyword, otherwise you'll always return `undefined` due to
// automatic semicolon insertion. Watch out for this when using Allman style.
function automaticSemicolonExample(){
    return // <- semicolon automatically inserted here
    {thisIsAn: 'object literal'};
}
automaticSemicolonExample(); // = undefined

// JavaScript functions are first class objects, so they can be reassigned to
// different variable names and passed to other functions as arguments - for
// example, when supplying an event handler:
function runOnce(){
    // this code will be called in 5 seconds' time
}
setTimeout(runOnce, 5000);
// Note: setTimeout isn't part of the JS language, but is provided by browsers
// and Node.js.

// Another function provided by browsers is setInterval
function runRepeatedly(){
    // this code will be called every 5 seconds
}
setInterval(runRepeatedly, 5000);
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn JavaScript in Y Minutes](https://learnxinyminutes.com/javascript/), source lines 309–341, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Leigh Brenecki; Ariel Krakowski and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Give the uppercase example its own declaration. Keep the intentional ASI example separate from other functions. Separate timeout and interval function names. Avoid the same-scope function redeclaration. Pinned source bytes and original attribution are retained.
