# Resource scopes

Study resource scopes in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
        // Try-with-resources (Java 7+)
        // Try-catch-finally statements work as expected in Java but in Java 7+
        // the try-with-resources statement is also available. Try-with-resources
        // simplifies try-catch-finally statements by closing resources
        // automatically.

        // In order to use a try-with-resources, include an instance of a class
        // in the try statement. The class must implement java.lang.AutoCloseable.
        try (BufferedReader br = new BufferedReader(new FileReader("foo.txt"))) {
            // You can attempt to do something that could throw an exception.
            String firstLine = br.readLine(); // can throw IOException
            int lineAsNumber = Integer.parseInt(firstLine); // or NumberFormatException
            System.out.println(lineAsNumber);
            // In Java 7, the resource will always be closed, even if it throws
            // an Exception.
        } catch (IOException | NumberFormatException ex) {
            // Java 7+ Multi catch block handle both exceptions
        } catch (Exception ex) {
            //The resource will be closed before the catch statement executes.
            System.out.println("readLine() failed.");
        }
        // No need for a finally statement in this case, the BufferedReader is
        // already closed. This can be used to avoid certain edge cases where
        // a finally statement might not be called.
        // To learn more:
        // https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 472–497, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

