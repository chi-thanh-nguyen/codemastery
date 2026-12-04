# Default actions and form controls

Study default actions and form controls in the context of JavaScript DOM and Events. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

The event continues to propagate as usual,
unless one of its event listeners calls

or ,
either of which terminates propagation at once.

As noted below, calling **`preventDefault()`** for a
non-cancelable event, such as one dispatched via
, without specifying
`cancelable: true` has no effect.

If a passive listener calls `preventDefault()`, nothing will happen and a console warning may be generated.

&gt; [!NOTE]
&gt; Look for better alternatives than using `preventDefault()` to block default actions. For example, you can use the `disabled` or `readonly` attribute on a form control to prevent it from being interacted with, use [HTML constraint validation](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Constraint_validation) to reject invalid input, or use the  property to prevent scrolling.

## Syntax

```js-nolint
preventDefault()
```

### Parameters

None.

### Return value

None ().

## Examples

### Blocking default click handling

Toggling a checkbox is the default action of clicking on a checkbox. This example
demonstrates how to prevent that from happening:

#### HTML

```html
<p>Please click on the checkbox control.</p>

<form>
  <label for="id-checkbox">Checkbox:</label>
  <input type="checkbox" id="id-checkbox" />
</form>

<div id="output-box"></div>
```

#### JavaScript

```js
const checkbox = document.querySelector("#id-checkbox");

checkbox.addEventListener("click", checkboxClick);

function checkboxClick(event) {
  const warn = "preventDefault() won't let you check this!\n";
  document.getElementById("output-box").innerText += warn;
  event.preventDefault();
}
```

#### Result



## Notes

Calling `preventDefault()` during any stage of event flow cancels the event,
meaning that any default action normally taken by the implementation as a result of the
event will not occur.

You can use  to check if the event is cancelable.
Calling `preventDefault()` for a non-cancelable event has no effect.

## Specifications



## Browser compatibility


The **`FormData`** interface provides a way to construct a set of key/value pairs representing form fields and their values, which can be sent using the ,  or  methods. It uses the same format a form would use if the encoding type were set to `"multipart/form-data"`.

You can also pass it directly to the  constructor if you want to generate query parameters in the way a  would do if it were using simple `GET` submission.

An object implementing `FormData` can directly be used in a  structure, instead of : `for (const p of myFormData)` is equivalent to `for (const p of myFormData.entries())`.

## Constructor

- 
  - : Creates a new `FormData` object.

## Instance methods

- 
  - : Appends a new value onto an existing key inside a `FormData` object, or adds the key if it does not already exist.
- 
  - : Deletes a key/value pair from a `FormData` object.
- 
  - : Returns an [iterator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols) that iterates through all key/value pairs contained in the `FormData`.
- 
  - : Returns the first value associated with a given key from within a `FormData` object.
- 
  - : Returns an array of all the values associated with a given key from within a `FormData`.
- 
  - : Returns whether a `FormData` object contains a certain key.
- 
  - : Returns an [iterator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols) iterates through all keys of the key/value pairs contained in the `FormData`.
- 
  - : Sets a new value for an existing key inside a `FormData` object, or adds the key/value if it does not already exist.
- 
  - : Returns an [iterator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols) that iterates through all values contained in the `FormData`.


## Usage notes

The obvious question is: Why does this method exist, when we've had the
 method since the dawn of time?

The answer is simple. `submit()` submits the form, but that's all it
does. `requestSubmit()`, on the other hand, acts as if a submit button were
clicked. The form's content is validated, and the form is submitted only if validation
succeeds. Once the form has been submitted, the
 event is sent back to the form
object.

## Examples

In the example below, the form is submitted by attempting to send the request using
`requestSubmit()` if it's available. If a submit button with the
ID `main-submit` is found, that's used to submit the form. Otherwise, the
form is submitted with no `submitter` parameter, so it's submitted directly
by the form itself.

If, on the other hand, `requestSubmit()` isn't available, this code falls
back to calling the form's  method.

```js
let myForm = document.querySelector("form");
let submitButton = myForm.querySelector("#main-submit");

if (myForm.requestSubmit) {
  if (submitButton) {
    myForm.requestSubmit(submitButton);
  } else {
    myForm.requestSubmit();
  }
} else {
  myForm.submit();
}
```


## Form controls: a short CodeMastery supplement

A `FormData` instance can retain multiple values under the same field name; use `getAll` when repeated names are intentional. Disabled controls are omitted when constructing form data from a form. Use `requestSubmit()` to follow normal validation and submit-event behavior. The older `submit()` method bypasses that path. Prevent a cancelable default action only when the application supplies the intended replacement interaction; `preventDefault()` does not stop event propagation.

## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Event: preventDefault()](https://developer.mozilla.org/en-US/docs/web/api/event/preventdefault), source lines 12–96, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "Event: preventDefault()" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Adapted excerpt from [FormData](https://developer.mozilla.org/en-US/docs/web/api/formdata), source lines 8–41, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "FormData" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Adapted excerpt from [HTMLFormElement: requestSubmit() method](https://developer.mozilla.org/en-US/docs/web/api/htmlformelement/requestsubmit), source lines 46–82, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "HTMLFormElement: requestSubmit() method" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

