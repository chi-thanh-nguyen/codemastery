# Checked and unchecked exceptions

Study checked and unchecked exceptions in the context of Java Collections and Exceptions. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```java
///////////////////////////////////////
// Exceptions
///////////////////////////////////////

// Java distinguishes checked exceptions (subclasses of Exception but not
// RuntimeException; must be declared with `throws` or caught) from
// unchecked exceptions (subclasses of RuntimeException; no declaration
// required) and Errors (serious problems like OutOfMemoryError, not meant
// to be caught).

// A custom checked exception.
class InsufficientFundsException extends Exception {
    public InsufficientFundsException(String message) {
        super(message);
    }
}

// A custom unchecked exception.
class InvalidAmountException extends RuntimeException {
    public InvalidAmountException(String message) {
        super(message);
    }
}

class BankAccount {
    private double balance;

    public BankAccount(double balance) {
        this.balance = balance;
    }

    // Checked exceptions must be declared in the method signature; callers
    // are then forced to catch them or re-declare them.
    public void withdraw(double amount) throws InsufficientFundsException {
        if (amount < 0) {
            // Unchecked - no `throws` declaration required.
            throw new InvalidAmountException("amount can't be negative");
        }
        if (amount > balance) {
            throw new InsufficientFundsException("not enough funds");
        }
        balance -= amount;
    }
}

class ExceptionsDemo {
    public static void main(String[] args) {
        BankAccount account = new BankAccount(100);
        try {
            account.withdraw(150);
        } catch (InsufficientFundsException e) {
            System.out.println("Caught: " + e.getMessage());
        } finally {
            // finally always runs, whether or not an exception was thrown -
            // useful for cleanup that must happen regardless.
            System.out.println("Transaction attempt finished.");
        }
    }
}
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Java in Y Minutes](https://learnxinyminutes.com/java/), source lines 1159–1218, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Jake Prather; Jakukyo Friel; Madison Dickson; Simon Morgan; Zachary Ferguson; Cameron Schermerhorn; Rachel Stiyer; Michael Dähnert; Rob Rose; Sean Nam; Shawn M. Hanes; E. F. Souza Lima and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

