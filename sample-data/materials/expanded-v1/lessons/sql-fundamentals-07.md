# Updating and deleting selected rows

Study updating and deleting selected rows in the context of SQL and Relational Database Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

## Updates

UPDATE  

You can update existing rows using the `UPDATE` command. Suppose you discover the temperature readings are all off by 2 degrees after November 28. You can correct the data as follows: 

```sql

UPDATE weather
SET temp_hi = temp_hi - 2,  temp_lo = temp_lo - 2
WHERE date > '1994-11-28';

```





Look at the new state of the data: 

```sql

SELECT * FROM weather;

city      | temp_lo | temp_hi | prcp |    date
---------------+---------+---------+------+------------
San Francisco |      46 |      50 | 0.25 | 1994-11-27
San Francisco |      41 |      55 |    0 | 1994-11-29
Hayward       |      35 |      52 |      | 1994-11-29
(3 rows)

```





## Deletions

DELETE  

Rows can be removed from a table using the `DELETE` command. Suppose you are no longer interested in the weather of Hayward. Then you can do the following to delete those rows from the table: 

```sql

DELETE FROM weather WHERE city = 'Hayward';

```

All weather records belonging to Hayward are removed. 

```sql

SELECT * FROM weather;

```



```sql

city      | temp_lo | temp_hi | prcp |    date
---------------+---------+---------+------+------------
San Francisco |      46 |      50 | 0.25 | 1994-11-27
San Francisco |      41 |      55 |    0 | 1994-11-29
(2 rows)

```





One should be wary of statements of the form  DELETE FROM tablename;  Without a qualification, `DELETE` will remove all rows from the given table, leaving it empty. The system will not request confirmation before doing this!



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [PostgreSQL 17.7 Tutorial: The SQL Language](https://raw.githubusercontent.com/postgres/postgres/fbb530a3dff569222bea7098ad4de3d8bde97740/doc/src/sgml/query.sgml), retained SGML source lines 841–916 (converted Markdown excerpt lines 682–756), revision `fbb530a3dff569222bea7098ad4de3d8bde97740`. Portions Copyright (c) 1996–2025 PostgreSQL Global Development Group; Portions Copyright (c) 1994 The Regents of the University of California. [License: PostgreSQL](https://github.com/postgres/postgres/blob/fbb530a3dff569222bea7098ad4de3d8bde97740/COPYRIGHT). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Correct SGML source coordinates; keep converted Markdown excerpt coordinates distinct. Repair section-page anchors where applicable. Pinned source bytes and original attribution are retained.
