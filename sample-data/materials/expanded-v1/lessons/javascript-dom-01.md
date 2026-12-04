# DOM nodes and element trees

Study dom nodes and element trees in the context of JavaScript DOM and Events. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

- Nodes that share the same parent are called _siblings_. Siblings belong to the same child node list of their parent, so they have a well-defined order.
- If we can go from node A to node B by repeatedly following parent links, then A is a _descendant_ of B, and B is an _ancestor_ of A.
- Nodes in a tree are listed in _tree order_ by first listing the node itself, then recursively listing each of its child nodes in order (preorder, depth-first traversal).

And here are a few important properties of trees:

- Every node is associated with a unique root node.
- If node A is the parent of node B, then node B is a child of node A.
- Cycles are not allowed: no node can be an ancestor or descendant of itself.

## The Node interface and its subclasses

All nodes in the DOM are represented by objects that implement the  interface. The `Node` interface embodies many of the previously defined concepts:

- The  property returns the parent node, or `null` if the node has no parent.
- The  property returns a  of the child nodes. The  and  properties return the first and last elements of this list, respectively, or `null` if there are no children.
- The  method returns the root of the tree that contains the node, by repeatedly following parent links.
- The  method returns `true` if it has any child nodes, i.e., it is not a leaf.
- The  and  properties return the previous and next sibling nodes, respectively, or `null` if there is no such sibling.
- The  method returns `true` if a given node is a descendant of the node.
- The  method compares two nodes by tree order. The [Comparing nodes](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#comparing_nodes) section discusses this method in more detail.

You rarely work with plain `Node` objects—instead, all objects in the DOM implement one of the interfaces that inherit from `Node`, which represent additional semantics in the document. The node types restrict what data they contain, and what children types are valid. Consider how the following HTML document is represented in the DOM:

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width" />
    <title>Document</title>
  </head>
  <body>
    <h1>Hello, world!</h1>
    <p>This is a paragraph.</p>
  </body>
</html>
```

It produces the following DOM tree:

Illustration: The DOM tree of the previous HTML document.

The root of this DOM tree is a  node, which represents the entire document. This node is exposed globally as the  variable. This node has two important child nodes:

- An optional  node representing the  declaration. In our case, there is one. This node is also accessible via the  property of the `Document` node.
- An optional  node representing the root element. For HTML documents (such as our case), this is typically the . For SVG documents, this is typically the . This node is also accessible via the  property of the `Document` node.

The `DocumentType` node is always a leaf node. The `Element` node is where most of the document content is represented. Each element under it, such as , , and , is also represented by an `Element` node. In fact, each is a subclass of `Element` specific to that tag name, defined in the HTML specification, such as  and , with additional properties and methods to represent the semantics of that element, but here we focus on the common behaviors of the DOM. The `Element` nodes can have other `Element` nodes as children, representing nested elements. For example, the  element has three children: two  elements and a  element. Additionally, elements can also have  nodes and  nodes as children, representing text content. For example, the  element has a single child, a `Text` node containing the string "This is a paragraph.". `Text` nodes and `CDATASection` nodes are always leaf nodes.

All nodes that can have children (, , and ) allow two types of children:  and  nodes. These nodes are always leaf nodes.

Each element, in addition to having child nodes, can also have attributes, represented as  nodes. `Attr` extend the `Node` interface, but they are not part of the main tree structure, because they are not the child of any node and their parent node is `null`. Instead, they are stored in a separate named node map, accessible via the  property of the `Element` node.

The `Node` interface defines a  property that indicates the type of the node. To summarize, we introduced the following node types:

| Node type                            | `nodeType` value                       | Valid children (besides `Comment` and `ProcessingInstruction`)           |
| ------------------------------------ | -------------------------------------- | ------------------------------------------------------------------------ |
|               | `Node.DOCUMENT_NODE` (9)               | ,                       |
|           | `Node.DOCUMENT_TYPE_NODE` (10)         | None                                                                     |
|                | `Node.ELEMENT_NODE` (1)                | , ,  |
|                   | `Node.TEXT_NODE` (3)                   | None                                                                     |
|           | `Node.CDATA_SECTION_NODE` (4)          | None                                                                     |
|                | `Node.COMMENT_NODE` (8)                | None                                                                     |
|  | `Node.PROCESSING_INSTRUCTION_NODE` (7) | None                                                                     |
|                   | `Node.ATTRIBUTE_NODE` (2)              | None                                                                     |

&gt; [!NOTE]
&gt; You may notice we skipped some node types here. The `Node.ENTITY_REFERENCE_NODE` (5), `Node.ENTITY_NODE` (6), and `Node.NOTATION_NODE` (12) values are no longer used, while the `Node.DOCUMENT_FRAGMENT_NODE` (11) value will be introduced in [Building and updating the DOM tree](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/Building_and_updating_the_DOM_tree).

## Data of each node

Each node type has its own way of representing the data it holds. The `Node` interface itself defines three properties related to data, summarized in the following table:

| Node type                            |              |  |                |
| ------------------------------------ | ---------------------------------------------------- | ------------------------------------------ | ------------------------------------------------------------ |
|               | `"#document"`                                        | `null`                                     | `null`                                                       |
|           | Its [`name`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#documenttype) (e.g., `"html"`)         | `null`                                     | `null`                                                       |
|                | Its [`tagName`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#element) (e.g., `"HTML"`, `"BODY"`) | `null`                                     | Concatenation of all its text node descendants in tree order |
|                   | `"#text"`                                            | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)               | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)                                 |
|           | `"#cdata-section"`                                   | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)               | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)                                 |
|                | `"#comment"`                                         | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)               | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)                                 |
|  | Its [`target`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)                       | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)               | Its [`data`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#characterdata)                                 |
|                   | Its [`name`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#attr)                                  | Its [`value`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#attr)                       | Its [`value`](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#attr)                                         |

### Document

The `Document` node does not hold any data itself, so its `nodeValue` and `textContent` are always `null`. Its `nodeName` is always `"#document"`.

The `Document` does define some metadata about the document, coming from the environment (for example, the HTTP response that served the document):

- The  and  properties return the document's URL.
- The  property returns the character encoding used by the document, such as `"UTF-8"`.
- The  property returns the rendering mode of the document, either `"CSS1Compat"` (standards mode) or `"BackCompat"` (quirks mode).
- The  property returns the [media type](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/MIME_types) of the document, such as `"text/html"` for HTML documents.

### DocumentType

A `DocumentType` in the document looks like this:

```xml
<!doctype name PUBLIC "publicId" "systemId">
```

There are three parts you can specify, which correspond to the three properties of the `DocumentType` node: , , and . For HTML documents, the doctype is always `&lt;!doctype html&gt;`, so the `name` is `"html"` and both `publicId` and `systemId` are empty strings.

### Element

An `Element` in the document looks like this:

```html
<p class="note" id="intro">This is a paragraph.</p>
```

In addition to the contents, there are two parts you can specify: the tag name and the attributes. The tag name corresponds to the  property of the `Element` node, which is `"P"` in this case (note that it is always in uppercase for HTML elements). The attributes correspond to the `Attr` nodes stored in the  property of the `Element` node. We will discuss attributes in more detail in the [Element and its attributes](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#element_and_its_attributes) section.

The `Element` node does not hold any data itself, so its `nodeValue` is always `null`. Its `textContent` is the concatenation of all its text node descendants in tree order, which is `"This is a paragraph."` in this case. For the following element:

```html
<div>Hello, <span>world</span>!</div>
```

The `textContent` is `"Hello, world!"`, concatenating the text node `"Hello, "`, the text node `"world"` inside the  element, and the text node `"!"`.

### CharacterData

, , , and  all inherit from the  interface, which is a subclass of `Node`. The `CharacterData` interface defines a single property, , which holds the text content of the node. The `data` property is also used to implement the `nodeValue` and `textContent` properties of these nodes.

For `Text` and `CDATASection`, the `data` property holds the text content of the node. In the following document (note that we use an SVG document, because HTML does not allow CDATA sections):

```svg
<text>Some text</text>
<style><![CDATA[h1 { color: red; }]]></style>
```

The text node inside the  element has `"Some text"` as `data`, and the CDATA section inside the  element has `"h1 { color: red; }"` as `data`.

For `Comment`, the `data` property holds the content of the comment, starting after the `&lt;!--` and ending before the `--&gt;`. For example, in the following document:

```html
<!-- This is a comment -->
```

The comment node has `" This is a comment "` as `data`.

For `ProcessingInstruction`, the `data` property holds the content of the processing instruction, starting after the target and ending before the `?&gt;`. For example, in the following document:

```xml
<?xml-stylesheet type="text/xsl" href="style.xsl"?>
```

The processing instruction node has `'type="text/xsl" href="style.xsl"'` as `data`, and `"xml-stylesheet"` as its .

In addition, the `CharacterData` interface defines the  property, which returns the length of the `data` string, and the  method, which returns a substring of the `data`.

### Attr

For the following element:

```html
<p class="note" id="intro">This is a paragraph.</p>
```

The `&lt;p&gt;` element has two attributes, represented by two `Attr` nodes. Each attribute consists of a name and a value, corresponding to the  and  properties. The first attribute has `"class"` as `name` and `"note"` as `value`, while the second attribute has `"id"` as `name` and `"intro"` as `value`.

## Element and its attributes

As previously mentioned, the attributes of an `Element` node are represented by `Attr` nodes, which are stored in a separate named node map, accessible via the  property of the `Element` node. This  interface defines three important properties:

- , which returns the number of attributes.
-  method, which returns the `Attr` at a given index.
-  method, which returns the `Attr` with a given name.

The `Element` interface also defines several methods to work with attributes directly, without needing to access the named node map:

-  is equivalent to `element.attributes.getNamedItem(name).value`, if the attribute exists.
-  is equivalent to `element.attributes.getNamedItem(name)`.
-  is equivalent to `element.attributes.getNamedItem(name) !== null`.
-  returns an array of all attribute names.
-  is equivalent to `element.attributes.length &gt; 0`.

You can also access the owner element of an attribute via the  property of the `Attr` node.

There are two special attributes, `id` and `class`, which have their own properties on the `Element` interface:  and , that [reflect](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/Reflected_attributes) the value of the corresponding attribute. In addition, the  property returns a  representing the list of classes in the `class` attribute.

## Working with the element tree

Because `Element` nodes form the backbone of the document structure, you can specifically traverse the element nodes, skipping other nodes (such as `Text` and `Comment`).

- For all nodes, the  property returns the parent node if it is an `Element`, or `null` if the parent is not an `Element` (for example, if the parent is a `Document`). This is in contrast to , which returns the parent node regardless of its type.
- For `Document`, `DocumentFragment`, and `Element`, the  property returns an  of only the child `Element` nodes. This is in contrast to , which returns all child nodes. The  and  properties return the first and last elements of this collection, respectively, or `null` if there are no child elements. The  property returns the number of child elements.
- For `Element` and `CharacterData`, the  and  properties return the previous and next sibling node that is an `Element`, or `null` if there is no such sibling. This is in contrast to  and , which may return any type of sibling node.

## Comparing nodes

There are three important methods that compare nodes: , , .

The `isSameNode()` method is legacy. Now, it behaves like the [strict equality operator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Strict_equality) (`===`), returning `true` if and only if the two nodes are the same object.

The `isEqualNode()` method compares two nodes structurally. Two nodes are considered equal if they have the same type, the same data, and their child nodes are also equal at each index. In the [Data of each node](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom#data_of_each_node) section, we already defined the data relevant for each node type:

- For `Document`, there is no data, so only the child nodes need to be compared.
- For `DocumentType`, the `name`, `publicId`, and `systemId` properties need to be compared.
- For `Element`, the `tagName` (more accurately, the `namespaceURI`, `prefix`, and `localName`; we will introduce these in the [XML namespaces](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/XML_namespaces) guide) and the attributes need to be compared.
- For `Attr`, the `name` (more accurately, the `namespaceURI`, `prefix`, and `localName`; we will introduce these in the [XML namespaces](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/XML_namespaces) guide) and `value` properties need to be compared.
- For all `CharacterData` nodes (`Text`, `CDATASection`, `Comment`, and `ProcessingInstruction`), the `data` property needs to be compared. For `ProcessingInstruction`, the `target` property also needs to be compared.

The `a.compareDocumentPosition(b)` method compares two nodes by tree order. It returns a bitmask indicating their relative positions. The possible cases are:

- Returns `0` if `a` and `b` are the same node.
- If the two nodes are both attributes of the same element node, returns `Node.DOCUMENT_POSITION_PRECEDING | Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC` (34) if `a` precedes `b` in the attribute list, or `Node.DOCUMENT_POSITION_FOLLOWING | Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC` (36) if `a` follows `b`. If either node is an attribute, the owner element is used for further comparisons.
- If the two nodes don't have the same root node, returns either `Node.DOCUMENT_POSITION_DISCONNECTED | Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC | Node.DOCUMENT_POSITION_PRECEDING` (35) or `Node.DOCUMENT_POSITION_DISCONNECTED | Node.DOCUMENT_POSITION_IMPLEMENTATION_SPECIFIC | Node.DOCUMENT_POSITION_FOLLOWING` (37). Which one is returned is implementation-specific.
- If `a` is an ancestor of `b` (including when `b` is an attribute of `a`), returns `Node.DOCUMENT_POSITION_CONTAINS | Node.DOCUMENT_POSITION_PRECEDING` (10).
- If `a` is a descendant of `b` (including when `a` is an attribute of `b`), returns `Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_FOLLOWING` (20).
- If `a` precedes `b` in tree order, returns `Node.DOCUMENT_POSITION_PRECEDING` (2).
- If `a` follows `b` in tree order, returns `Node.DOCUMENT_POSITION_FOLLOWING` (4).

Bitmask values are used, so you can use a bitwise AND operation to check for specific relationships. For example, to check if `a` precedes `b`, you can do:

```js
if (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING) {
  // a precedes b
}
```

Which accounts for the cases of `a` and `b` being attributes of the same element, `a` being an ancestor of `b`, and `a` preceding `b` in tree order.



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [Anatomy of the DOM](https://developer.mozilla.org/en-US/docs/Web/API/Document_Object_Model/anatomy_of_the_dom), source lines 15–241, revision `85ffac2213eec89f9f45c66a1669902465a25441`. "Anatomy of the DOM" by Mozilla Contributors, CC BY-SA 2.5; source-native document unchanged. [License: CC-BY-SA-2.5 prose; CC0/MIT code as documented](https://github.com/mdn/content/blob/85ffac2213eec89f9f45c66a1669902465a25441/LICENSE.md). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

