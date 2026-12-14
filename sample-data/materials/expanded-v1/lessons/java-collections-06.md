# Comparators and deterministic ordering

Study comparators and deterministic ordering in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
        // Comparator defines a custom ordering without touching the
        // element's own compareTo(), so the same data can be sorted
        // multiple different ways.
        List<String> byLength = new ArrayList<>(fruits);
        byLength.sort(Comparator.comparingInt(String::length));
        System.out.println(byLength);

        // Comparators compose: sort by length, break ties alphabetically,
        // then reverse the whole ordering.
        byLength.sort(
            Comparator.comparingInt(String::length)
                .thenComparing(Comparator.naturalOrder())
                .reversed());
        System.out.println(byLength);

        // The Collections utility class holds common algorithms that work
        // over any List/Set/Map.
        Collections.sort(fruits);
        Collections.reverse(fruits);
        System.out.println("max: " + Collections.max(fruits));
    }
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1255–1276, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

