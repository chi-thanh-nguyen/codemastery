# Multiple inheritance and method resolution

Study multiple inheritance and method resolution in the context of Python Object-Oriented Programming. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```python
## 6.2 Multiple Inheritance
####################################################


# Another class definition
# bat.py
class Bat:

    species = "Baty"

    def __init__(self, can_fly=True):
        self.fly = can_fly

    # This class also has a say method
    def say(self, msg):
        msg = "... ... ..."
        return msg

    # And its own method as well
    def sonar(self):
        return "))) ... ((("


if __name__ == "__main__":
    b = Bat()
    print(b.say("hello"))
    print(b.fly)


# And yet another class definition that inherits from Superhero and Bat
# superhero.py
from superhero import Superhero
from bat import Bat

# Define Batman as a child that inherits from both Superhero and Bat
class Batman(Superhero, Bat):

    def __init__(self, *, can_fly=False):
        # Typically to inherit attributes you have to call super:
        # super(Batman, self).__init__(*args, **kwargs)
        # However we are dealing with multiple inheritance here, and super()
        # only works with the next base class in the MRO list.
        # So instead we explicitly call the two selected parent initializers.
        Superhero.__init__(self, "anonymous", movie=True, superpowers=["Wealthy"])
        Bat.__init__(self, can_fly=can_fly)
        self.name = "Sad Affleck"
```

Lesson 08, “Composing inherited behavior”, continues the same class with its inherited-method and MRO examples.



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Python in Y Minutes](https://learnxinyminutes.com/python/), source lines 935–979, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Louie Dinh; Steven Basart; Andre Polykanine; Zachary Ferguson; evuez; Rommel Martinez; Roberto Fernandez Diaz; caminsha; Stanislav Modrak; John Paul Wohlscheid and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Route explicit constructor arguments to the intended parents. Complete the split initializer and explicitly link its continuation. Pinned source bytes and original attribution are retained.
