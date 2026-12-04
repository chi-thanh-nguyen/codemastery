# Browser event fundamentals

Study browser event fundamentals in the context of JavaScript DOM and Events. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

&lt;/tr&gt;
    &lt;tr&gt;
      &lt;th scope="row"&gt;Learning outcomes:&lt;/th&gt;
      &lt;td&gt;
        &lt;ul&gt;
          &lt;li&gt;What events are — a signal fired by the browser when something significant happens, which the developer can run some code in response to.&lt;/li&gt;
          &lt;li&gt;Setting up event handlers using &lt;code&gt;addEventListener()&lt;/code&gt; (and &lt;code&gt;removeEventListener()&lt;/code&gt;) and event handler properties.&lt;/li&gt;
          &lt;li&gt;Inline event handler attributes, and why you shouldn't use them.&lt;/li&gt;
          &lt;li&gt;Event objects.&lt;/li&gt;
        &lt;/ul&gt;
      &lt;/td&gt;
    &lt;/tr&gt;
  &lt;/tbody&gt;
&lt;/table&gt;

## What is an event?

Events are things that happen in the system you are programming — the system produces (or "fires") a signal of some kind when an event occurs, and provides a mechanism by which an action can be automatically taken (that is, some code running) when the event occurs.
Events are fired inside the browser window, and tend to be attached to a specific item that resides in it. This might be a single element, a set of elements, the HTML document loaded in the current tab, or the entire browser window.
There are many different types of events that can occur.

For example:

- The user selects, clicks, or hovers the cursor over a certain element.
- The user presses a key on the keyboard.
- The user resizes or closes the browser window.
- A web page finishes loading.
- A form is submitted.
- A video is played, paused, or ends.
- An error occurs.

You can gather from this (and from glancing at the [event index](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/Events#event_index)) that there are **a lot** of events that can be fired.

To react to an event, you attach an **event listener** to it. This is a code feature that listens out for the event firing. When the event fires, an **event handler** function (referenced by, or contained inside the event listener) is called to respond to the event firing. When such a block of code is set up to run in response to an event, we say we are **registering an event handler**.

### An example: handling a click event

In the following example, we have a single `<button>` in the page:

```html
<button>Change color</button>
```

```css hidden
button {
  margin: 10px;
}
```

Then we have some JavaScript. We'll look at this in more detail in the next section, but for now we can just say: it adds an event listener to the button's `"click"` event, and the contained handler function reacts to the event by setting the page background to a random color:

```js
const btn = document.querySelector("button");

function random(number) {
  return Math.floor(Math.random() * (number + 1));
}

btn.addEventListener("click", () => {
  const rndCol = `rgb(${random(255)} ${random(255)} ${random(255)})`;
  document.body.style.backgroundColor = rndCol;
});
```

The example output is as follows. Try clicking the button:



## Using addEventListener()

As we saw in the last example, objects that can fire events have an `addEventListener()` method, and this is the recommended mechanism for adding event listeners.

Let's take a closer look at the code from the last example:

```js
const btn = document.querySelector("button");

function random(number) {
  return Math.floor(Math.random() * (number + 1));
}

btn.addEventListener("click", () => {
  const rndCol = `rgb(${random(255)} ${random(255)} ${random(255)})`;
  document.body.style.backgroundColor = rndCol;
});
```

The HTML `<button>` element will fire a `click` event when the user clicks it. We call the `addEventListener()` method on it to add an event listener; this takes two parameters:

- the string `"click"`, to indicate that we want to listen to the `click` event. Buttons can fire lots of other events, such as [`"mouseover"`](https://developer.mozilla.org/en-US/docs/Web/API/Element/mouseover_event) when the user moves their mouse over the button, or [`"keydown"`](https://developer.mozilla.org/en-US/docs/Web/API/Element/keydown_event) when the user presses a key and the button is focused.
- a function to call when the event happens. In our case, the defined anonymous function generates a random RGB color and sets the `background-color` of the page [`<body>`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/body) to that color.

You could also create a separate named function, and reference that in the second parameter of `addEventListener()`, like this:

```js
const btn = document.querySelector("button");

function random(number) {
  return Math.floor(Math.random() * (number + 1));
}

function changeBackground() {
  const rndCol = `rgb(${random(255)} ${random(255)} ${random(255)})`;
  document.body.style.backgroundColor = rndCol;
}

btn.addEventListener("click", changeBackground);
```

### Listening for other events

There are many different events that can be fired by a `<button>` element. Let's experiment.

First, create a new HTML file on your local file system, and add the following code to it:

```html
<!doctype html>
<html lang="en-US">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width" />
    <title>Random color example — addEventListener()</title>
    <style>
      button {
        margin: 10px;
      }
    </style>
  </head>
  <body>
    <button>Change color</button>
    <script>
      const btn = document.querySelector("button");

      function random(number) {
        return Math.floor(Math.random() * (number + 1));
      }

      btn.addEventListener("click", () => {
        const rndCol = `rgb(${random(255)}, ${random(255)}, ${random(255)})`;
        document.body.style.backgroundColor = rndCol;
      });
    </script>
  </body>
</html>
```

Open it in your browser and play around with it. It's just a copy of the simple random color example you've played with already.

Now try changing `click` to the following different values in turn, and observing the results in the browser:

- [`focus`](https://developer.mozilla.org/en-US/docs/Web/API/Element/focus_event) and [`blur`](https://developer.mozilla.org/en-US/docs/Web/API/Element/blur_event) — The color changes when the button is focused and unfocused; try pressing the tab to focus on the button and press the tab again to focus away from the button.
  These are often used to display information about filling in form fields when they are focused, or to display an error message if a form field is filled with an incorrect value.
- [`dblclick`](https://developer.mozilla.org/en-US/docs/Web/API/Element/dblclick_event) — The color changes only when the button is double-clicked.
- [`mouseover`](https://developer.mozilla.org/en-US/docs/Web/API/Element/mouseover_event) and [`mouseout`](https://developer.mozilla.org/en-US/docs/Web/API/Element/mouseout_event) — The color changes when the mouse pointer hovers over the button, or when the pointer moves off the button, respectively.

Some events, such as `click`, are available on nearly any element. Others are more specific and only useful in certain situations: for example, the [`play`](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/play_event) event is only available on elements that have play functionality, such as `<video>`.

### Removing listeners

If you've added an event listener using `addEventListener()`, you can remove it again if desired. The most common way to do this is by using the [`removeEventListener()`](https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/removeEventListener) method. For example, the following line would remove the `click` event handler we saw previously:

```js
btn.removeEventListener("click", changeBackground);
```

For simple, small programs, cleaning up old, unused event handlers isn't necessary, but for larger, more complex programs, it can improve efficiency.
Also, the ability to remove event handlers allows you to have the same button performing different actions in different circumstances: all you have to do is add or remove handlers.

### Adding multiple listeners for a single event

By making more than one call to `addEventListener()`, providing different handlers, you can have multiple handler functions running in response to a single event:

```js
myElement.addEventListener("click", functionA);
myElement.addEventListener("click", functionB);
```

Both functions would now run when the element is clicked.

## Other event listener mechanisms

We recommend that you use `addEventListener()` to register event handlers. It's the most powerful method and scales best with more complex programs. However, there are two other ways of registering event handlers that you might see: _event handler properties_ and _inline event handlers_.

### Event handler properties

Objects (such as buttons) that can fire events also usually have properties whose name is `on` followed by the name of an event. For example, elements have a property `onclick`.
This is called an **event handler property**. To listen for the event, you can assign the handler function to the property.

For example, we could rewrite the random color example like this:

```js
const btn = document.querySelector("button");

function random(number) {
  return Math.floor(Math.random() * (number + 1));
}

btn.onclick = () => {
  const rndCol = `rgb(${random(255)} ${random(255)} ${random(255)})`;
  document.body.style.backgroundColor = rndCol;
};
```

You can also set the handler property to a named function:

```js
const btn = document.querySelector("button");

function random(number) {
  return Math.floor(Math.random() * (number + 1));
}

function bgChange() {
  const rndCol = `rgb(${random(255)} ${random(255)} ${random(255)})`;
  document.body.style.backgroundColor = rndCol;
}

btn.onclick = bgChange;
```

Event handler properties have disadvantages compared to `addEventListener()`. One of the most significant is that you can't [add more than one listener for a single event](https://developer.mozilla.org/en-US/docs/learn_web_development/core/scripting/events#adding_multiple_listeners_for_a_single_event). The following pattern doesn't work, because any subsequent attempts to set the property value will overwrite earlier ones:


## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Introduction to events](https://developer.mozilla.org/en-US/docs/learn_web_development/core/scripting/events), source lines 20–240, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "Introduction to events" by Mozilla Contributors, licensed under CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Restore MDN macro reference labels from the exact pinned source excerpt; preserve safe Markdown/code and original attribution. Pinned source bytes and original attribution are retained.
