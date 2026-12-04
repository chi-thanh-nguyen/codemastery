# Nested, inner and local classes

Study nested, inner and local classes in the context of Java Object-Oriented Programming. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
// Nested, Inner, Local & Anonymous Classes
///////////////////////////////////////

class Outer {
    private int outerField = 10;

    // A static nested class holds no reference to an Outer instance; it's
    // effectively a regular class scoped inside Outer for namespacing.
    static class StaticNested {
        void greet() {
            System.out.println("I'm static, no Outer instance needed.");
        }
    }

    // A (non-static) inner class holds an implicit reference to the Outer
    // instance that created it, so it can read Outer's instance fields.
    class Inner {
        void printOuterField() {
            System.out.println("outerField = " + outerField);
        }
    }

    void demoLocalAndAnonymous() {
        // A local class is declared inside a method body and is only
        // usable there - handy for a one-off helper type.
        class Local {
            void hello() {
                System.out.println("Hello from a local class");
            }
        }
        new Local().hello();

        // An anonymous class declares and instantiates an unnamed subclass
        // (or interface implementation) in a single expression. Common
        // before lambdas existed; still useful when more than a single
        // abstract method needs implementing.
        Runnable r = new Runnable() {
            @Override
            public void run() {
                System.out.println("Running from an anonymous class");
            }
        };
        r.run();
    }
}

class NestedClassesDemo {
    public static void main(String[] args) {
        new Outer.StaticNested().greet();

        Outer outer = new Outer();
        Outer.Inner inner = outer.new Inner(); // note the outer.new syntax
        inner.printOuterField();

        outer.demoLocalAndAnonymous();
    }
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1381–1438, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

