# Importing and organizing modules

Study importing and organizing modules in the context of Python Practical Programming. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```python
## 5. Modules
####################################################

# You can import modules
import math
print(math.sqrt(16))  # => 4.0

# You can get specific functions from a module
from math import ceil, floor
print(ceil(3.7))   # => 4
print(floor(3.7))  # => 3

# You can import all functions from a module.
# Warning: this is not recommended
from math import *

# You can shorten module names
import math as m
math.sqrt(16) == m.sqrt(16)  # => True

# Python modules are just ordinary Python files. You
# can write your own, and import them. The name of the
# module is the same as the name of the file.

# You can find out which functions and attributes
# are defined in a module.
import math
dir(math)

# For an uncached path-based import, a local module can shadow another module
# found later on sys.path. Python checks sys.modules first, and built-in modules
# precede filesystem lookup; an already imported math is not replaced by math.py.

```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn Python in Y Minutes](https://learnxinyminutes.com/python/), source lines 705–740, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Louie Dinh; Steven Basart; Andre Polykanine; Zachary Ferguson; evuez; Rommel Martinez; Roberto Fernandez Diaz; caminsha; Stanislav Modrak; John Paul Wohlscheid and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Qualify local module shadowing with cache and built-in precedence. Pinned source bytes and original attribution are retained.
