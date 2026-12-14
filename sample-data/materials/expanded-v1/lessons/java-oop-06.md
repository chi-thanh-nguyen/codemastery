# Records and component-based behavior

Study records and component-based behavior in the context of Java Object-Oriented Programming. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
// A record is a concise way to declare an immutable data carrier class. The
// compiler generates a canonical constructor, private final fields, public
// accessor methods (name(), not getName()), equals(), hashCode() and
// toString() automatically.
public record Person(String name, int age) {
    // A compact constructor lets you validate/normalize the fields that the
    // canonical constructor will assign; you don't restate the assignments.
    public Person {
        if (age < 0) {
            throw new IllegalArgumentException("age can't be negative");
        }
        name = name.trim();
    }

    // Records can have extra fields (must be static), constructors, methods,
    // and can implement interfaces, but cannot extend another class (they
    // implicitly extend java.lang.Record) and cannot declare extra instance
    // fields beyond the ones in the header.
    public String greeting() {
        return "Hi, I'm " + name;
    }

    public static Person unknown() {
        return new Person("Unknown", 0);
    }
}

class RecordDemo {
    public static void main(String[] args) {
        Person p = new Person("Alice", 30);
        System.out.println(p.name()); // => Alice (auto-generated accessor)
        System.out.println(p); // => Person[name=Alice, age=30] (toString)
        System.out.println(p.equals(new Person("Alice", 30))); // => true
    }
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 885–919, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

