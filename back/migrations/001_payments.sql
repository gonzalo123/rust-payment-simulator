CREATE TABLE payments (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tick bigint NOT NULL,
    merchant text NOT NULL,
    method text NOT NULL,
    cents integer NOT NULL CHECK (cents > 0),
    approved boolean NOT NULL
);
CREATE INDEX payments_tick ON payments(tick);
