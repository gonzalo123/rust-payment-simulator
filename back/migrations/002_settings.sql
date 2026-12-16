CREATE TABLE settings (
    singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
    rate integer NOT NULL CHECK (rate IN (0, 10, 100, 1000))
);
INSERT INTO settings (rate) VALUES (100);
