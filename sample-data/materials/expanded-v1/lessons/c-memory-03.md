# Allocation and ownership

Study allocation and ownership in the context of C Pointers and Memory Management. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```c
  // Allocate storage for twenty int objects; check failure before using it.
  size_t count = 20;
  int *my_ptr = malloc(count * sizeof *my_ptr);
  if (my_ptr == NULL) {
    return 1;
  }
  for (size_t index = 0; index < count; ++index) {
    my_ptr[index] = (int)(count - index);
  }

  // calloc allocates zeroed bytes. Keep an element count alongside the pointer.
  size_t size = 10;
  int *my_arr = calloc(size, sizeof *my_arr);
  if (my_arr == NULL) {
    free(my_ptr);
    return 1;
  }

  // Preserve the old handle when realloc fails. These small constant counts
  // fit size_t; validate multiplication bounds before using external counts.
  int *grown = realloc(my_arr, (size + 1) * sizeof *my_arr);
  if (grown == NULL) {
    free(my_arr);
    free(my_ptr);
    return 1;
  }
  my_arr = grown;
  size += 1;
  my_arr[10] = 5; // valid within the new eleven-element allocation

  // Access outside [0, count) is invalid; do not execute an out-of-bounds read.
  free(my_ptr);
  free(my_arr);

  // A string literal is not writable, while an initialized char array is.
  const char *my_str = "This is my very own string literal";
  printf("%c\n", *my_str);
  char foo[] = "foo";
  foo[0] = 'a'; // foo now contains "aoo"
```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Learn C in Y Minutes](https://learnxinyminutes.com/c/), source lines 506–555, revision `78548dd09e4e5e9bd9ee235e3d59b43dfeccea05`. Adam Bard; Árpád Goretity; Jakub Trzebiatowski; Marco Scannadinari; Zachary Ferguson; himanshu; Joshua Li; Dragos B. Chirila; Heitor P. de Bittencourt and contributors, Learn X in Y Minutes, CC BY-SA 3.0. [License: CC-BY-SA-3.0](https://github.com/adambard/learnxinyminutes-docs/blob/78548dd09e4e5e9bd9ee235e3d59b43dfeccea05/LICENSE.txt). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Curator corrections: c-allocation-safety. Pinned original bytes are retained separately.
