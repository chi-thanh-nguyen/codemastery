# Generic classes and bounds

Study generic classes and bounds in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
///////////////////////////////////////
// Generics
///////////////////////////////////////

// Generics let you write classes, interfaces and methods that are
// parameterized over a type, giving compile-time type safety without
// duplicating code for every concrete type you want to support.

// T is a placeholder for a type supplied when Box is used.
class Box<T> {
    private T content;

    public void set(T content) {
        this.content = content;
    }

    public T get() {
        return content;
    }
}

// Multiple type parameters are allowed.
class Pair<K, V> {
    private final K key;
    private final V value;

    public Pair(K key, V value) {
        this.key = key;
        this.value = value;
    }

    public K getKey() { return key; }
    public V getValue() { return value; }
}

// Bounded type parameters restrict T to a type (or a subtype of it). Here T
// must be a Number or one of its subclasses, so doubleValue() is callable.
class NumericBox<T extends Number> {
    private final T number;

    public NumericBox(T number) {
        this.number = number;
    }

    public double doubled() {
        return number.doubleValue() * 2;
    }
}

class GenericsDemo {
    // A generic method: the <T> before the return type declares a type
    // parameter scoped to this method only, inferred from the argument.
    static <T> T firstOf(List<T> list) {
        return list.get(0);
    }

    // Wildcards:
    // ? extends T: read elements as T; generally cannot add a non-null T.
    //             Operations such as clear() remain permitted.
    // ? super T: add T values; reads have static type Object.
    static double sumOfList(List<? extends Number> list) {
        double sum = 0;
        for (Number n : list) {
            sum += n.doubleValue();
        }
        return sum;
    }

    public static void main(String[] args) {
        Box<String> stringBox = new Box<>();
        stringBox.set("hello");
        System.out.println(stringBox.get()); // => hello

        Pair<String, Integer> pair = new Pair<>("age", 30);
        System.out.println(pair.getKey() + " = " + pair.getValue());

        NumericBox<Integer> numBox = new NumericBox<>(21);
        System.out.println(numBox.doubled()); // => 42.0

        System.out.println(firstOf(List.of(1, 2, 3))); // => 1
        System.out.println(sumOfList(List.of(1, 2, 3))); // => 6.0
    }
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1076–1158, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Describe wildcard element-type restrictions, not read-only/write-only lists. Pinned source bytes and original attribution are retained.
