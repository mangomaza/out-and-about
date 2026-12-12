-- deploy.yml supplies the release and moves the result into data only on success.
INSTALL httpfs;
LOAD httpfs;
SET s3_region = 'us-west-2';
SET VARIABLE places_path = 's3://overturemaps-us-west-2/release/' ||
    getvariable('overture_release') || '/theme=places/type=place/*';

COPY (
    -- Places are points. Their bounding boxes give the coordinates without
    -- loading the geometry column, and let Parquet skip distant row groups.
    WITH perth AS (
        SELECT id, names."primary" AS name, confidence, operating_status,
               list_distinct(list_transform(sources, source -> source.dataset)) AS datasets,
               bbox.xmin AS lon, bbox.ymin AS lat,
               COLUMNS('^(taxonomy|categories)$')
        FROM read_parquet(getvariable('places_path'))
        WHERE bbox.xmin BETWEEN 115.56 AND 116.2
          AND bbox.ymin BETWEEN -32.46 AND -31.45
    )
    -- COLUMNS selects whichever structs this release has. A direct reference
    -- to a missing struct fails at bind time, even inside coalesce.
    SELECT id, name, coalesce(
               json_extract_string(to_json(perth), '$.taxonomy.primary'),
               json_extract_string(to_json(perth), '$.categories.primary')
           ) AS category,
           confidence, operating_status, datasets, lon, lat
    FROM perth
    ORDER BY id
) TO 'overture-perth.json' (FORMAT JSON, ARRAY true);
