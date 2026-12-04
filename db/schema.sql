-- PitchWire database schema.
-- "npm run setup" creates the database and runs this file for you.
-- (To run it by hand instead: CREATE DATABASE pitchwire; USE pitchwire; then run this file.)

-- Registered users. Passwords are never stored: only a salted PBKDF2 hash.
CREATE TABLE IF NOT EXISTS users (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  first_name    VARCHAR(50)  NOT NULL,
  last_name     VARCHAR(50)  NOT NULL,
  username      VARCHAR(20)  NOT NULL UNIQUE,
  email         VARCHAR(100) NOT NULL UNIQUE,
  password_hash CHAR(128)    NOT NULL,
  salt          CHAR(32)     NOT NULL,
  created_at    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4;

-- api_id is the external ID from API Ninjas. It is NULL for built-in sample rows.
CREATE TABLE IF NOT EXISTS teams (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  api_id     VARCHAR(100) NULL UNIQUE,
  name       VARCHAR(60) NOT NULL UNIQUE,
  league     VARCHAR(40) NOT NULL,
  country    VARCHAR(40) NOT NULL
) CHARACTER SET utf8mb4;

CREATE TABLE IF NOT EXISTS players (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  api_id      VARCHAR(100) NULL UNIQUE,
  name        VARCHAR(60) NOT NULL,
  team_id     INT NOT NULL,
  position    VARCHAR(20) NOT NULL,
  nationality VARCHAR(40) NOT NULL,
  jersey_number VARCHAR(10) NULL,
  roster_status VARCHAR(20) NULL,
  appearances INT NOT NULL DEFAULT 0,
  goals       INT NOT NULL DEFAULT 0,
  assists     INT NOT NULL DEFAULT 0,
  FOREIGN KEY (team_id) REFERENCES teams(id)
) CHARACTER SET utf8mb4;

-- Kickoff times are stored in UTC. A match with scores filled in is a result.
CREATE TABLE IF NOT EXISTS matches (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  api_id       VARCHAR(100) NULL UNIQUE,
  home_team_id INT NOT NULL,
  away_team_id INT NOT NULL,
  kickoff      DATETIME NOT NULL,
  home_score   INT NULL,
  away_score   INT NULL,
  FOREIGN KEY (home_team_id) REFERENCES teams(id),
  FOREIGN KEY (away_team_id) REFERENCES teams(id),
  INDEX (kickoff)
) CHARACTER SET utf8mb4;

-- The CRUD table: each row is one team OR one player a user follows,
-- with a personal note and a priority (1 = high, 2 = medium, 3 = low).
CREATE TABLE IF NOT EXISTS favorites (
  id         INT AUTO_INCREMENT PRIMARY KEY,
  user_id    INT NOT NULL,
  team_id    INT NULL,
  player_id  INT NULL,
  note       VARCHAR(255) NOT NULL DEFAULT '',
  priority   TINYINT NOT NULL DEFAULT 2,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE CASCADE,
  FOREIGN KEY (team_id)   REFERENCES teams(id)   ON DELETE CASCADE,
  FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  UNIQUE KEY one_team_per_user   (user_id, team_id),
  UNIQUE KEY one_player_per_user (user_id, player_id)
) CHARACTER SET utf8mb4;
