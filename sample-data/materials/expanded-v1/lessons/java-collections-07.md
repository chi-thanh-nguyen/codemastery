# Stream reductions, grouping and Optional

Study stream reductions, grouping and optional in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
        // mapToInt + sum is a common way to reduce a stream to one number.
        int totalLength = names.stream().mapToInt(String::length).sum();
        System.out.println(totalLength);

        // Collectors.groupingBy partitions elements into a Map keyed by a
        // classifier function.
        Map<Integer, List<String>> byLength =
            names.stream().collect(Collectors.groupingBy(String::length));
        System.out.println(byLength); // => {3=[Ann, Bob, Dan, Eve], 4=[Cleo]}

        // Streams are single-use: once a terminal operation runs, that
        // stream is consumed and can't be reused.

        // Optional<T> represents a value that may or may not be present -
        // an explicit, type-checked alternative to returning null.
        Optional<String> zName = names.stream()
            .filter(name -> name.startsWith("Z"))
            .findFirst();
        System.out.println(zName.isPresent()); // => false
        System.out.println(zName.orElse("none found")); // => none found

        // ifPresent avoids an explicit isPresent()/get() pair.
        names.stream().findFirst().ifPresent(System.out::println);
    }
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1300–1324, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

