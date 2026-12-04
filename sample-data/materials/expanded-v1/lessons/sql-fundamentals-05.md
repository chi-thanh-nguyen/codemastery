# Filtering and deterministic ordering

Study filtering and deterministic ordering in the context of SQL and Relational Database Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

```sql
San Francisco |      46 |      50 | 0.25 | 1994-11-27
(1 row)

```





ORDER BY You can request that the results of a query be returned in sorted order: 

```sql

SELECT * FROM weather
ORDER BY city;

```



```sql

city      | temp_lo | temp_hi | prcp |    date
---------------+---------+---------+------+------------
Hayward       |      37 |      54 |      | 1994-11-29
San Francisco |      43 |      57 |    0 | 1994-11-29
San Francisco |      46 |      50 | 0.25 | 1994-11-27

```

In this example, the sort order isn't fully specified, and so you might get the San Francisco rows in either order. But you'd always get the results shown above if you do: 

```sql

SELECT * FROM weather
ORDER BY city, temp_lo;

```





DISTINCT duplicate You can request that duplicate rows be removed from the result of a query: 

```sql

SELECT DISTINCT city
FROM weather;

```



```sql

city
---------------
Hayward
San Francisco
(2 rows)

```

Here again, the result row ordering might vary. You can ensure consistent results by using `DISTINCT` and `ORDER BY` together:  

In some database systems, including older versions of PostgreSQL, the implementation of `DISTINCT` automatically orders the rows and so `ORDER BY` is unnecessary. But this is not required by the SQL standard, and current PostgreSQL does not guarantee that `DISTINCT` causes the rows to be ordered. 



```sql

SELECT DISTINCT city
FROM weather
ORDER BY city;

```



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [PostgreSQL 17.7 Tutorial: The SQL Language](https://raw.githubusercontent.com/postgres/postgres/fbb530a3dff569222bea7098ad4de3d8bde97740/doc/src/sgml/query.sgml), retained SGML source lines 364–436 (converted Markdown excerpt lines 268–349), revision `fbb530a3dff569222bea7098ad4de3d8bde97740`. Portions Copyright (c) 1996–2025 PostgreSQL Global Development Group; Portions Copyright (c) 1994 The Regents of the University of California. [License: PostgreSQL](https://github.com/postgres/postgres/blob/fbb530a3dff569222bea7098ad4de3d8bde97740/COPYRIGHT). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Correct SGML source coordinates; keep converted Markdown excerpt coordinates distinct. Repair section-page anchors where applicable. Pinned source bytes and original attribution are retained.
