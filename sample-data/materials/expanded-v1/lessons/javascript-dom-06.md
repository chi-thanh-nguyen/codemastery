# Listener registration and lifecycle

Study listener registration and lifecycle in the context of JavaScript DOM and Events. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

>
> Repeatedly defining the same unnamed function in such cases can be
> problematic. (See [Memory issues](https://developer.mozilla.org/en-US/docs/web/api/eventtarget/addeventlistener#memory_issues), below.)

If an event listener is added to an `EventTarget` from inside another listener —
that is, during the processing of the event —
that event will not trigger the new listener.
However, the new listener may be triggered during a later stage of event flow,
such as during the bubbling phase.

## Syntax

```js-nolint
addEventListener(type, listener)
addEventListener(type, listener, options)
addEventListener(type, listener, useCapture)
```

### Parameters

- `type`
  - : A case-sensitive string representing the [event type](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/Events) to listen for.
- `listener`
  - : The object that receives a notification (an object that implements the
    `Event` interface) when an event of the specified type occurs. This must
    be `null`, an object with a `handleEvent()` method, or a JavaScript
    [function](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Functions). See
    [The event listener callback](https://developer.mozilla.org/en-US/docs/web/api/eventtarget/addeventlistener#the_event_listener_callback) for details on the callback itself.
- `options` (optional)
  - : An object that specifies characteristics about the event listener. The available
    options are:
    - `capture` (optional)
      - : A boolean value indicating that events of this type will be dispatched
        to the registered `listener` before being dispatched to any
        `EventTarget` beneath it in the DOM tree. If not specified, defaults to `false`.
    - `once` (optional)
      - : A boolean value indicating that the `listener`
        should be invoked at most once after being added. If `true`, the
        `listener` would be automatically removed when invoked. If not specified, defaults to `false`.
    - `passive` (optional)
      - : A boolean value that, if `true`, indicates that the function specified by `listener` will never call `preventDefault()`. If a passive listener calls `preventDefault()`, nothing will happen and a console warning may be generated.

        If this option is not specified, it defaults to `false` — except that it defaults to `true` for `wheel`, `mousewheel`, `touchstart`, and `touchmove` events on `Window`, `Document`, `Document.documentElement`, and `Document.body`. See [Using passive listeners](https://developer.mozilla.org/en-US/docs/web/api/eventtarget/addeventlistener#using_passive_listeners) to learn more.

    - `signal` (optional)
      - : An `AbortSignal`. The listener will be removed when the `abort()` method of the `AbortController` which owns the `AbortSignal` is called. If not specified, no `AbortSignal` is associated with the listener.

- `useCapture` (optional)
  - : A boolean value indicating whether events of this type will be dispatched to
    the registered `listener` _before_ being dispatched to
    any `EventTarget` beneath it in the DOM tree. Events that are bubbling
    upward through the tree will not trigger a listener designated to use capture. Event
    bubbling and capturing are two ways of propagating events that occur in an element
    that is nested within another element, when both elements have registered a handle for
    that event. The event propagation mode determines the order in which elements receive
    the event. See [the DOM spec](https://dom.spec.whatwg.org/#introduction-to-dom-events) and [JavaScript Event order](https://www.quirksmode.org/js/events_order.html#link4) for a detailed explanation.
    If not specified, `useCapture` defaults to `false`.

    &gt; [!NOTE]
    &gt; For event listeners attached to the event target, the event is in the target phase, rather than the capturing and bubbling phases.
    &gt; Event listeners in the _capturing_ phase are called before event listeners in the target and bubbling phases.

- `wantsUntrusted` (optional) (non standard)
  - : A Firefox (Gecko)-specific parameter. If `true`, the listener receives
    synthetic events dispatched by web content (the default is `false` for
    browser chrome and `true` for regular web pages). This
    parameter is useful for code found in add-ons, as well as the browser itself.

### Return value

None (`undefined`).

## Usage notes

### The event listener callback

The event listener can be specified as either a callback function or
an object whose `handleEvent()` method serves as the callback function.

The callback function itself has the same parameters and return value as the
`handleEvent()` method; that is, the callback accepts a single parameter: an
object based on `Event` describing the event that has occurred, and it
returns nothing.

For example, an event handler callback that can be used to handle both
`fullscreenchange` and
`fullscreenerror` might look like this:

```js
function handleEvent(event) {
  if (event.type === "fullscreenchange") {
    /* handle a full screen toggle */
  } else {
    /* handle a full screen toggle error */
  }
}
```


## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [EventTarget: addEventListener()](https://developer.mozilla.org/en-US/docs/web/api/eventtarget/addeventlistener), source lines 34–131, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "EventTarget: addEventListener()" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Restore MDN macro reference labels from the exact pinned source excerpt; preserve safe Markdown/code and original attribution. Pinned source bytes and original attribution are retained.
