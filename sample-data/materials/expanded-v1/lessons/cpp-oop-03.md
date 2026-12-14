# Member behavior and destruction

Study member behavior and destruction in the context of C++ Object-Oriented Programming. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```c++
// Notice that "virtual" is only needed in the declaration, not the definition.
void Dog::print() const
{
    std::cout << "Dog is " << name << " and weighs " << weight << "kg\n";
}

Dog::~Dog()
{
    std::cout << "Goodbye " << name << '\n';
}

int main() {
    Dog myDog; // prints "A dog has been constructed"
    myDog.setName("Barkley");
    myDog.setWeight(10);
    myDog.print(); // prints "Dog is Barkley and weighs 10 kg"
    return 0;
} // prints "Goodbye Barkley"
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C++ in Y Minutes](https://learnxinyminutes.com/c++/), source lines 470–487, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Steven Basart; Matt Kline; Geoff Liu; Connor Waters; Ankush Goyal; Jatin Dhankhar and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

