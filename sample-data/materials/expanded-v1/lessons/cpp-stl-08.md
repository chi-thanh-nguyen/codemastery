# Tuple packing, indexed access and unpacking

Study tuple packing, indexed access and unpacking in the context of C++ STL and Generic Algorithms. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```c++
///////////////////////////////////////
// Tuples (C++11 and above)
///////////////////////////////////////

#include<tuple>

// Conceptually, Tuples are similar to old data structures (C-like structs)
// but instead of having named data members,
// its elements are accessed by their order in the tuple.

// We start with constructing a tuple.
// Packing values into tuple
auto first = make_tuple(10, 'A');
const int maxN = 1e9;
const int maxL = 15;
auto second = make_tuple(maxN, maxL);

// Printing elements of 'first' tuple
std::cout << get<0>(first) << " " << get<1>(first) << '\n'; //prints : 10 A

// Printing elements of 'second' tuple
std::cout << get<0>(second) << " " << get<1>(second) << '\n'; // prints: 1000000000 15

// Unpacking tuple into variables

int first_int;
char first_char;
tie(first_int, first_char) = first;
std::cout << first_int << " " << first_char << '\n';  // prints : 10 A

// We can also create tuple like this.

tuple<int, char, double> third(11, 'A', 3.14141);
// tuple_size returns number of elements in a tuple (as a constexpr)

std::cout << tuple_size<decltype(third)>::value << '\n'; // prints: 3

// tuple_cat concatenates the elements of all the tuples in the same order.

auto concatenated_tuple = tuple_cat(first, second, third);
// concatenated_tuple becomes = (10, 'A', 1e9, 15, 11, 'A', 3.14141)

std::cout << get<0>(concatenated_tuple) << '\n'; // prints: 10
std::cout << get<3>(concatenated_tuple) << '\n'; // prints: 15
std::cout << get<5>(concatenated_tuple) << '\n'; // prints: 'A'
```


## C++17 structured bindings: a short CodeMastery supplement

Structured bindings give names to components of a tuple-like value. A plain `auto` binding copies the tuple; `auto&` binds its components by reference.

```cpp
std::tuple<int, std::string> row{3, "Ada"};
auto [number, label] = row;  // a new tuple object backs these copied components
auto& [number_ref, label_ref] = row;
number_ref = 4;             // std::get<0>(row) becomes 4
```

Use the reference form only while the bound object remains alive. Prefer `const auto&` for read-only access without copying. Ordinary `std::get` and `std::tie` remain useful when a program needs positional access or assignment to existing variables.

## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C++ in Y Minutes](https://learnxinyminutes.com/c++/), source lines 1121–1166, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Steven Basart; Matt Kline; Geoff Liu; Connor Waters; Ankush Goyal; Jatin Dhankhar and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

