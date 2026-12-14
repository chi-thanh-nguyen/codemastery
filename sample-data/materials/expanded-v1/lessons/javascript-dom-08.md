# Default actions and form controls

Study default actions and form controls in the context of JavaScript DOM and Events. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

The event continues to propagate as usual,
unless one of its event listeners calls
`stopPropagation()`
or `stopImmediatePropagation()`,
either of which terminates propagation at once.

As noted below, calling **`preventDefault()`** for a
non-cancelable event, such as one dispatched via
`EventTarget.dispatchEvent()`, without specifying
`cancelable: true` has no effect.

If a passive listener calls `preventDefault()`, nothing will happen and a console warning may be generated.

> [!NOTE]
> Look for better alternatives than using `preventDefault()` to block default actions. For example, you can use the `disabled` or `readonly` attribute on a form control to prevent it from being interacted with, use [HTML constraint validation](https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Constraint_validation) to reject invalid input, or use the `overflow` property to prevent scrolling.

## Syntax

```js-nolint
preventDefault()
```

### Parameters

None.

### Return value

None (`undefined`).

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

You can use `Event.cancelable` to check if the event is cancelable.
Calling `preventDefault()` for a non-cancelable event has no effect.

## Specifications



## Browser compatibility




The **`FormData`** interface provides a way to construct a set of key/value pairs representing form fields and their values, which can be sent using the `fetch()`, `XMLHttpRequest.send()` or `navigator.sendBeacon()` methods. It uses the same format a form would use if the encoding type were set to `"multipart/form-data"`.

You can also pass it directly to the `URLSearchParams` constructor if you want to generate query parameters in the way a `<form>` would do if it were using simple `GET` submission.

An object implementing `FormData` can directly be used in a `for...of` structure, instead of `entries()`: `for (const p of myFormData)` is equivalent to `for (const p of myFormData.entries())`.

## Constructor

- `FormData()`
  - : Creates a new `FormData` object.

## Instance methods

- `FormData.append()`
  - : Appends a new value onto an existing key inside a `FormData` object, or adds the key if it does not already exist.
- `FormData.delete()`
  - : Deletes a key/value pair from a `FormData` object.
- `FormData.entries()`
  - : Returns an [iterator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols) that iterates through all key/value pairs contained in the `FormData`.
- `FormData.get()`
  - : Returns the first value associated with a given key from within a `FormData` object.
- `FormData.getAll()`
  - : Returns an array of all the values associated with a given key from within a `FormData`.
- `FormData.has()`
  - : Returns whether a `FormData` object contains a certain key.
- `FormData.keys()`
  - : Returns an [iterator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols) iterates through all keys of the key/value pairs contained in the `FormData`.
- `FormData.set()`
  - : Sets a new value for an existing key inside a `FormData` object, or adds the key/value if it does not already exist.
- `FormData.values()`
  - : Returns an [iterator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Iteration_protocols) that iterates through all values contained in the `FormData`.

## Usage notes

The obvious question is: Why does this method exist, when we've had the
`submit()` method since the dawn of time?

The answer is simple. `submit()` submits the form, but that's all it
does. `requestSubmit()`, on the other hand, acts as if a submit button were
clicked. The form's content is validated, and the form is submitted only if validation
succeeds. The `submit` event is dispatched before submission; a listener can
call `preventDefault()` to cancel it. Submission proceeds only if the event
is not canceled.

## Examples

In the example below, the form is submitted by attempting to send the request using
`requestSubmit()` if it's available. If a submit button with the
ID `main-submit` is found, that's used to submit the form. Otherwise, the
form is submitted with no `submitter` parameter, so it's submitted directly
by the form itself.

If, on the other hand, `requestSubmit()` isn't available, this code falls
back to calling the form's `submit()` method.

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


## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Event: preventDefault()](https://developer.mozilla.org/en-US/docs/web/api/event/preventdefault), source lines 12–96, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "Event: preventDefault()" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Adapted excerpt from [FormData](https://developer.mozilla.org/en-US/docs/web/api/formdata), source lines 8–41, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "FormData" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Adapted excerpt from [HTMLFormElement: requestSubmit() method](https://developer.mozilla.org/en-US/docs/web/api/htmlformelement/requestsubmit), source lines 46–82, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "HTMLFormElement: requestSubmit() method" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Restore MDN macro reference labels from the exact pinned source excerpt; preserve safe Markdown/code and original attribution. Put validation and cancelable submit-event dispatch before submission. Pinned source bytes and original attribution are retained.
