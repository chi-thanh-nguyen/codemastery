# Aggregates, grouping and HAVING

Study aggregates, grouping and having in the context of SQL and Relational Database Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

## Aggregate Functions

aggregate function  

Like most other relational database products, PostgreSQL supports aggregate functions. An aggregate function computes a single result from multiple input rows. For example, there are aggregates to compute the count, sum, avg (average), max (maximum) and min (minimum) over a set of rows. 



As an example, we can find the highest low-temperature reading anywhere with: 

```sql

SELECT max(temp_lo) FROM weather;

```



```sql

max
-----
46
(1 row)

```





subquery If we wanted to know what city (or cities) that reading occurred in, we might try: 

```sql

SELECT city FROM weather WHERE temp_lo = max(temp_lo);     WRONG

```

but this will not work since the aggregate max cannot be used in the `WHERE` clause. (This restriction exists because the `WHERE` clause determines which rows will be included in the aggregate calculation; so obviously it has to be evaluated before aggregate functions are computed.) However, as is often the case the query can be restated to accomplish the desired result, here by using a subquery: 

```sql

SELECT city FROM weather
WHERE temp_lo = (SELECT max(temp_lo) FROM weather);

```



```sql

city
---------------
San Francisco
(1 row)

```

This is OK because the subquery is an independent computation that computes its own aggregate separately from what is happening in the outer query. 



GROUP BY HAVING Aggregates are also very useful in combination with `GROUP BY` clauses. For example, we can get the number of readings and the maximum low temperature observed in each city with: 

```sql

SELECT city, count(*), max(temp_lo)
FROM weather
GROUP BY city;

```



```sql

city      | count | max
---------------+-------+-----
Hayward       |     1 |  37
San Francisco |     2 |  46
(2 rows)

```

which gives us one output row per city. Each aggregate result is computed over the table rows matching that city. We can filter these grouped rows using `HAVING`: 

```sql

SELECT city, count(*), max(temp_lo)
FROM weather
GROUP BY city
HAVING max(temp_lo) < 40;

```



```sql

city   | count | max
---------+-------+-----
Hayward |     1 |  37
(1 row)

```

which gives us the same results for only the cities whose non-NULL temp_lo readings have a maximum below 40 (max ignores NULL readings). Finally, if we only care about cities whose names begin with `S`, we might do:

```sql

SELECT city, count(*), max(temp_lo)
FROM weather
WHERE city LIKE 'S%'            -- 
GROUP BY city;

```



```sql

city      | count | max
---------------+-------+-----
San Francisco |     2 |  46
(1 row)

```



The `LIKE` operator does pattern matching and is explained in [functions matching](https://www.postgresql.org/docs/17/functions-matching.html). 





It is important to understand the interaction between aggregates and SQL's `WHERE` and `HAVING` clauses. The fundamental difference between `WHERE` and `HAVING` is this: `WHERE` selects input rows before groups and aggregates are computed (thus, it controls which rows go into the aggregate computation), whereas `HAVING` selects group rows after groups and aggregates are computed. Thus, the `WHERE` clause must not contain aggregate functions; it makes no sense to try to use an aggregate to determine which rows will be inputs to the aggregates. On the other hand, the `HAVING` clause always contains aggregate functions. (Strictly speaking, you are allowed to write a `HAVING` clause that doesn't use aggregates, but it's seldom useful. The same condition could be used more efficiently at the `WHERE` stage.) 



In the previous example, we can apply the city name restriction in `WHERE`, since it needs no aggregate. This is more efficient than adding the restriction to `HAVING`, because we avoid doing the grouping and aggregate calculations for all rows that fail the `WHERE` check. 



Another way to select the rows that go into an aggregate computation is to use `FILTER`, which is a per-aggregate option: 

```sql

SELECT city, count(*) FILTER (WHERE temp_lo < 45), max(temp_lo)
FROM weather
GROUP BY city;

```



```sql

city      | count | max
---------------+-------+-----
Hayward       |     1 |  37
San Francisco |     1 |  46
(2 rows)

```

`FILTER` is much like `WHERE`, except that it removes rows only from the input of the particular aggregate function that it is attached to. Here, the `count` aggregate counts only rows with `temp_lo` below 45; but the `max` aggregate is still applied to all rows, so it still finds the reading of 46.



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [PostgreSQL 17.7 Tutorial: The SQL Language](https://raw.githubusercontent.com/postgres/postgres/fbb530a3dff569222bea7098ad4de3d8bde97740/doc/src/sgml/query.sgml), retained SGML source lines 644–835 (converted Markdown excerpt lines 511–681), revision `fbb530a3dff569222bea7098ad4de3d8bde97740`. Portions Copyright (c) 1996–2025 PostgreSQL Global Development Group; Portions Copyright (c) 1994 The Regents of the University of California. [License: PostgreSQL](https://github.com/postgres/postgres/blob/fbb530a3dff569222bea7098ad4de3d8bde97740/COPYRIGHT). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Qualify aggregate NULL handling. Correct SGML source coordinates; keep converted Markdown excerpt coordinates distinct. Repair section-page anchors where applicable. Pinned source bytes and original attribution are retained.
