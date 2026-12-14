# Aliases and derived relations

Study aliases and derived relations in the context of SQL Joins and Advanced Queries. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

#### Table and Column Aliases

alias in the FROM clause   label alias  

A temporary name can be given to tables and complex table references to be used for references to the derived table in the rest of the query. This is called a table alias. 



To create a table alias, write  FROM table_reference AS alias  or  FROM table_reference alias  The `AS` key word is optional noise. alias can be any identifier. 



A typical application of table aliases is to assign short identifiers to long table names to keep the join clauses readable. For example: 

```sql

SELECT * FROM some_very_long_table_name s JOIN another_fairly_long_name a ON s.id = a.num;

```





The alias becomes the new name of the table reference so far as the current query is concerned — it is not allowed to refer to the table by the original name elsewhere in the query. Thus, this is not valid: 

```sql

SELECT * FROM my_table AS m WHERE my_table.a > 5;    -- wrong

```





Table aliases are mainly for notational convenience, but it is necessary to use them when joining a table to itself, e.g.: 

```sql

SELECT * FROM people AS mother JOIN people AS child ON mother.id = child.mother_id;

```





Parentheses are used to resolve ambiguities. In the following example, the first statement assigns the alias `b` to the second instance of `my_table`, but the second statement assigns the alias to the result of the join: 

```sql

SELECT * FROM my_table AS a CROSS JOIN my_table AS b ...
SELECT * FROM (my_table AS a CROSS JOIN my_table) AS b ...

```





Another form of table aliasing gives temporary names to the columns of the table, as well as the table itself:  FROM table_reference AS alias ( column1 , column2 , ... )  If fewer column aliases are specified than the actual table has columns, the remaining columns are not renamed. This syntax is especially useful for self-joins or subqueries. 



When an alias is applied to the output of a `JOIN` clause, the alias hides the original name(s) within the `JOIN`. For example: 

```sql

SELECT a.* FROM my_table AS a JOIN your_table AS b ON ...

```

is valid SQL, but: 

```sql

SELECT a.* FROM (my_table AS a JOIN your_table AS b ON ...) AS c

```

is not valid; the table alias `a` is not visible outside the alias `c`.



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [PostgreSQL 17.7: Table expressions: joins, derived tables and subqueries](https://raw.githubusercontent.com/postgres/postgres/fbb530a3dff569222bea7098ad4de3d8bde97740/doc/src/sgml/queries.sgml), retained SGML source lines 534–627 (converted Markdown excerpt lines 265–349), revision `fbb530a3dff569222bea7098ad4de3d8bde97740`. Portions Copyright (c) 1996–2025 PostgreSQL Global Development Group; Portions Copyright (c) 1994 The Regents of the University of California. [License: PostgreSQL](https://github.com/postgres/postgres/blob/fbb530a3dff569222bea7098ad4de3d8bde97740/COPYRIGHT). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Correct SGML source coordinates; keep converted Markdown excerpt coordinates distinct. Repair section-page anchors where applicable. Pinned source bytes and original attribution are retained.
