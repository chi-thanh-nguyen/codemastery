# Lazy stream transformations

Study lazy stream transformations in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
///////////////////////////////////////
// Streams & Optional (this example uses List.of and requires Java 9+)
///////////////////////////////////////

import java.util.stream.Collectors;
import java.util.Optional;

class StreamsDemo {
    public static void main(String[] args) {
        List<String> names = List.of("Ann", "Bob", "Cleo", "Dan", "Eve");

        // A Stream describes a pipeline over a source of data. Intermediate
        // operations (filter, map, sorted...) are lazy and return a new
        // Stream; a terminal operation (collect, forEach, reduce...)
        // triggers the actual processing, exactly once.
        List<String> shortNamesUpper = names.stream()
            .filter(name -> name.length() <= 3)
            .map(String::toUpperCase)
            .sorted()
            .collect(Collectors.toList());
        System.out.println(shortNamesUpper); // => [ANN, BOB, DAN, EVE]
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1278–1299, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): State the version required by List.of. Pinned source bytes and original attribution are retained.
