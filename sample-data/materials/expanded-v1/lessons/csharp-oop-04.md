# Delegates, lambdas and callback signatures

Study delegates, lambdas and callback signatures in the context of Object-Oriented C# and .NET. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```c#
            // LAMBDA EXPRESSIONS - allow you to write code in line
            Func<int, int> square = (x) => x * x; // Last T item is the return value
            Console.WriteLine(square(3)); // 9
```


```c#
    // DELEGATES AND EVENTS
    public class DelegateTest
    {
        public static int count = 0;
        public static int Increment()
        {
            // increment count then return it
            return ++count;
        }

        // A delegate is a reference to a method.
        // To reference the Increment method,
        // first declare a delegate with the same signature,
        // i.e. takes no arguments and returns an int
        public delegate int IncrementDelegate();

        // An event can also be used to trigger delegates
        // Create an event with the delegate type
        public static event IncrementDelegate MyEvent;

        static void Main(string[] args)
        {
            // Refer to the Increment method by instantiating the delegate
            // and passing the method itself in as an argument
            IncrementDelegate inc = new IncrementDelegate(Increment);
            Console.WriteLine(inc());  // => 1

            // Delegates can be composed with the + operator
            IncrementDelegate composedInc = inc;
            composedInc += inc;
            composedInc += inc;

            // composedInc will run Increment 3 times
            Console.WriteLine(composedInc());  // => 4


            // Subscribe to the event with the delegate
            MyEvent += new IncrementDelegate(Increment);
            MyEvent += new IncrementDelegate(Increment);

            // Trigger the event
            // ie. run all delegates subscribed to this event
            Console.WriteLine(MyEvent());  // => 6
        }
    }
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C# in Y Minutes](https://learnxinyminutes.com/csharp/), source lines 532–535, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Irfan Charania; Max Yankov; Melvyn Laïly; Shaun McCarthy; Wouter Van Schandevijl; Jo Pearce; Chris Zimmerman; Shawn McGuire and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Adapted excerpt from [Learn C# in Y Minutes](https://learnxinyminutes.com/csharp/), source lines 662–706, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Irfan Charania; Max Yankov; Melvyn Laïly; Shaun McCarthy; Wouter Van Schandevijl; Jo Pearce; Chris Zimmerman; Shawn McGuire and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

