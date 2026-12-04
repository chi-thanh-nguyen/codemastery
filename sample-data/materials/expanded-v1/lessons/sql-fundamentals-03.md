# Inserting and loading rows

Study inserting and loading rows in the context of SQL and Relational Database Fundamentals. Trace the worked examples and identify the assumptions that make each operation valid. Code fragments may depend on declarations from the linked tutorial; a fragment is not necessarily a complete standalone program.

## Populating a Table With Rows

INSERT  

The `INSERT` statement is used to populate a table with rows: 

```sql

INSERT INTO weather VALUES ('San Francisco', 46, 50, 0.25, '1994-11-27');

```

Note that all data types use rather obvious input formats. Constants that are not simple numeric values usually must be surrounded by single quotes (`'`), as in the example. The date type is actually quite flexible in what it accepts, but for this tutorial we will stick to the unambiguous format shown here. 



The point type requires a coordinate pair as input, as shown here: 

```sql

INSERT INTO cities VALUES ('San Francisco', '(-194.0, 53.0)');

```





The syntax used so far requires you to remember the order of the columns. An alternative syntax allows you to list the columns explicitly: 

```sql

INSERT INTO weather (city, temp_lo, temp_hi, prcp, date)
VALUES ('San Francisco', 43, 57, 0.0, '1994-11-29');

```

You can list the columns in a different order if you wish or even omit some columns, e.g., if the precipitation is unknown: 

```sql

INSERT INTO weather (date, city, temp_hi, temp_lo)
VALUES ('1994-11-29', 'Hayward', 54, 37);

```

Many developers consider explicitly listing the columns better style than relying on the order implicitly. 



Please enter all the commands shown above so you have some data to work with in the following sections. 



COPY  You could also have used `COPY` to load large amounts of data from flat-text files. This is usually faster because the `COPY` command is optimized for this application while allowing less flexibility than `INSERT`. An example would be: 

```sql

COPY weather FROM '/home/user/weather.txt';

```

where the file name for the source file must be available on the machine running the backend process, not the client, since the backend process reads the file directly. The data inserted above into the weather table could also be inserted from a file containing (values are separated by a tab character): 

```sql

San Francisco	46	50	0.25	1994-11-27
San Francisco	43	57	0.0	1994-11-29
Hayward	37	54	\N	1994-11-29

```

You can read more about the `COPY` command in [sql copy](https://www.postgresql.org/docs/17/sql-copy.html).



## Practice and reflection

Explain the key operation in your own words. Change one input or precondition and predict the result before trying the example. Describe an edge case where the same operation needs a check or a different approach.

## Source and license

Adapted excerpt from [PostgreSQL 17.7 Tutorial: The SQL Language](https://raw.githubusercontent.com/postgres/postgres/fbb530a3dff569222bea7098ad4de3d8bde97740/doc/src/sgml/query.sgml), retained SGML source lines 196–277 (converted Markdown excerpt lines 111–186), revision `fbb530a3dff569222bea7098ad4de3d8bde97740`. Portions Copyright (c) 1996–2025 PostgreSQL Global Development Group; Portions Copyright (c) 1994 The Regents of the University of California. [License: PostgreSQL](https://github.com/postgres/postgres/blob/fbb530a3dff569222bea7098ad4de3d8bde97740/COPYRIGHT). Selection, headings, framing and identified factual corrections modified by CodeMastery; original authors do not endorse CodeMastery. The adapted lesson retains its source license and is excluded from the repository MIT license.

Targeted errata (5 December 2026): Use the default COPY text delimiter, actual tabs. Correct SGML source coordinates; keep converted Markdown excerpt coordinates distinct. Repair section-page anchors where applicable. Pinned source bytes and original attribution are retained.
