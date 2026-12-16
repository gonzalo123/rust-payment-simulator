WITH series AS (
    SELECT tick, count(*) AS total,
           count(*) FILTER (WHERE approved) AS approved,
           coalesce(sum(cents) FILTER (WHERE approved),0) AS volume,
           count(*) FILTER (WHERE method='Card') AS card,
           count(*) FILTER (WHERE method='Wallet') AS wallet
    FROM payments
    WHERE tick > $1 - 60 AND tick <= $1
    GROUP BY tick
)
SELECT json_build_object(
    'rate', $2::integer,
    'series', (SELECT coalesce(json_agg(series ORDER BY tick), '[]'::json) FROM series),
    'payments', (SELECT coalesce(json_agg(p ORDER BY id DESC), '[]'::json) FROM
        (SELECT * FROM payments ORDER BY id DESC LIMIT 50) p)
)
