# Branches and switch dispatch

Study branches and switch dispatch in the context of C# Programming Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```c#
            ///////////////////////////////////////
            // Control Structures
            ///////////////////////////////////////
            Console.WriteLine("\n->Control Structures");

            // If statements are C-like
            int j = 10;
            if (j == 10)
            {
                Console.WriteLine("I get printed");
            }
            else if (j > 10)
            {
                Console.WriteLine("I don't");
            }
            else
            {
                Console.WriteLine("I also don't");
            }

            // Ternary operators
            // A simple if/else can be written as follows
            // <condition> ? <true> : <false>
            int toCompare = 17;
            string isTrue = toCompare == 17 ? "True" : "False";
```


```c#
            // Switch dispatch selects a matching case. C# supports values and
            // patterns according to its language version; this example uses int.
            // Java wrapper names such as Character and Integer are not C# types.
            int month = 3;
            string monthString;
            switch (month)
            {
                case 1:
                    monthString = "January";
                    break;
                case 2:
                    monthString = "February";
                    break;
                case 3:
                    monthString = "March";
                    break;
                // You can assign more than one case to an action
                // But you can't add an action without a break before another case
                // (if you want to do this, you would have to explicitly add a goto case x)
                case 6:
                case 7:
                case 8:
                    monthString = "Summer time!!";
                    break;
                default:
                    monthString = "Some other month";
                    break;
            }
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C# in Y Minutes](https://learnxinyminutes.com/csharp/), source lines 233–258, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Irfan Charania; Max Yankov; Melvyn Laïly; Shaun McCarthy; Wouter Van Schandevijl; Jo Pearce; Chris Zimmerman; Shawn McGuire and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Adapted excerpt from [Learn C# in Y Minutes](https://learnxinyminutes.com/csharp/), source lines 299–328, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Irfan Charania; Max Yankov; Melvyn Laïly; Shaun McCarthy; Wouter Van Schandevijl; Jo Pearce; Chris Zimmerman; Shawn McGuire and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Curator corrections: csharp-switch-types. Pinned original bytes are retained separately.
