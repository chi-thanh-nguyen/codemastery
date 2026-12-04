# Compilation and C compatibility

Study compilation and c compatibility in the context of C++ Programming Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

- support generic programming

Though its syntax can be more difficult or complex than newer languages,
it is widely used because it compiles to native instructions that can be
directly run by the processor and offers tight control over hardware (like C)
while offering high-level features such as generics, exceptions, and classes.
This combination of speed and functionality makes C++
one of the most widely-used programming languages.

```c++
//////////////////
// Comparison to C
//////////////////

// C++ is almost a superset of C and shares its basic syntax for
// variable declarations, primitive types, and functions.

// Just like in C, your program's entry point is a function called
// main with an integer return type.
// This value serves as the program's exit status.
// See https://en.wikipedia.org/wiki/Exit_status for more information.
int main(int argc, char** argv)
{
    // Command line arguments are passed in by argc and argv in the same way
    // they are in C.
    // argc indicates the number of arguments,
    // and argv is an array of C-style strings (char*)
    // representing the arguments.
    // The first argument is the name by which the program was called.
    // argc and argv can be omitted if you do not care about arguments,
    // giving the function signature of int main()

    // An exit status of 0 indicates success.
    return 0;
}

// However, C++ varies in some of the following ways:

// In C++, an ordinary character literal has type char, so sizeof('c') is 1.
// In C, an ordinary character literal has type int, so its size is sizeof(int).
// sizeof(int) is implementation-specific; do not assume it is always 4.


// C++ has strict prototyping
void func(); // function which accepts no arguments
void func(void); // same as earlier

// In C before C23, an empty parameter list leaves parameter types unspecified.
// In C23, as in C++, it declares no parameters.
void func(); // interpretation depends on the selected C standard
void func(void); // function which accepts no arguments

// Use nullptr instead of NULL in C++
int* ip = nullptr;

// Most C standard headers are available in C++.
// C headers generally end with .h, while
// C++ headers are prefixed with "c" and have no ".h" suffix.

// The C++ standard version:
#include <cstdio>

// The C standard version:
#include <stdio.h>

int main()
{
    printf("Hello, world!\n");
    return 0;
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C++ in Y Minutes](https://learnxinyminutes.com/c++/), source lines 20–91, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Steven Basart; Matt Kline; Geoff Liu; Connor Waters; Ankush Goyal; Jatin Dhankhar and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Curator corrections: cpp-character-width. Pinned original bytes are retained separately.

Targeted errata (5 December 2026): Qualify the pre-C23 empty-parameter declaration. Pinned source bytes and original attribution are retained.
