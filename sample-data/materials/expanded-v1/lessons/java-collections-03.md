# Lists, sets and maps

Study lists, sets and maps in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
///////////////////////////////////////
// Collections & Comparator
///////////////////////////////////////

// The Collections Framework (java.util) is organized around a few core
// interfaces: List (ordered, allows duplicates), Set (no duplicates), Map
// (key -> value), and Queue/Deque (FIFO/LIFO access).

import java.util.Set;
import java.util.HashSet;
import java.util.TreeSet;
import java.util.TreeMap;
import java.util.Comparator;
import java.util.Collections;

class CollectionsDemo {
    public static void main(String[] args) {
        // List - ordered, index-accessible, allows duplicates. ArrayList is
        // backed by a resizable array: fast random access, slower inserts.
        List<String> fruits = new ArrayList<>();
        fruits.add("banana");
        fruits.add("apple");
        fruits.add("cherry");

        // Set - no duplicates.
        Set<String> hashSet = new HashSet<>(fruits); // no order guarantee
        Set<String> treeSet = new TreeSet<>(fruits); // sorted, natural order
        System.out.println(treeSet); // => [apple, banana, cherry]

        // Map - keys map to values, keys are unique. TreeMap keeps keys
        // sorted; HashMap (seen earlier) makes no ordering guarantee.
        Map<String, Integer> stock = new TreeMap<>();
        stock.put("apple", 1);
        stock.put("banana", 2);
        System.out.println(stock); // => {apple=1, banana=2}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1219–1254, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

