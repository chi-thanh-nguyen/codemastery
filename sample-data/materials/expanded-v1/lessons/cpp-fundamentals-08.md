# Const references and lifetime

Study const references and lifetime in the context of C++ Programming Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```c++
// A function returning a class value can initialize another value directly.
// Modern C++ may elide copies; do not assume an extra copied temporary exists.
std::string tempObjectFun() { return "temporary"; }
std::string retVal = tempObjectFun();

// An ordinary temporary used as a function argument normally survives until
// the end of the full expression. In foo(bar(tempObjectFun())), it is not
// destroyed before foo is called: ordinary cleanup happens after that call.
// Separate lifetime-extension rules can apply when binding references.

// Directly binding a local const reference to the temporary in this example
// extends its lifetime to the reference's scope. This does not generally apply
// to a reference returned by another function (for example std::move).

void constReferenceTempObjectFun() {
    // constRef gets the temporary object, and it is valid until the end of this
    // function.
    const std::string& constRef = tempObjectFun();
    ...
}

// C++11 rvalue references bind to rvalues, including temporaries and existing
// objects cast with std::move. Variables such as std::string&& r = std::string("x")
// are valid; the expression naming r is still an lvalue. They affect overload resolution:

void someFun(std::string& s) { ... }  // Regular reference
void someFun(std::string&& s) { ... }  // Reference to temporary object

std::string foo;
someFun(foo);  // Calls the version with regular reference
someFun(tempObjectFun());  // Calls the version with temporary reference

// For example, you will see these two versions of constructors for
// std::basic_string:
std::basic_string(const basic_string& other);
std::basic_string(basic_string&& other);

// Idea being if we are constructing a new string from a temporary object (which
// is going to be destroyed soon anyway), we can have a more efficient
// constructor that "salvages" parts of that temporary string. You will see this
// concept referred to as "move semantics".
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C++ in Y Minutes](https://learnxinyminutes.com/c++/), source lines 282–333, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Steven Basart; Matt Kline; Geoff Liu; Connor Waters; Ankush Goyal; Jatin Dhankhar and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Curator corrections: cpp-temporary-lifetime. Pinned original bytes are retained separately.

Targeted errata (5 December 2026): Qualify temporary lifetime extension for direct binding. Correct rvalue-reference variables and value categories. Pinned source bytes and original attribution are retained.
