DROP TABLE IF EXISTS users;

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

INSERT INTO users (id, name, email, role, status) VALUES
  (1, 'Ada Lovelace', 'ada@example.test', 'admin', 'active'),
  (2, 'Grace Hopper', 'grace@example.test', 'developer', 'active'),
  (3, 'Katherine Johnson', 'katherine@example.test', 'analyst', 'inactive'),
  (4, 'Margaret Hamilton', 'margaret@example.test', 'developer', 'active');
