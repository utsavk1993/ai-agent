-- Runs once, the first time the database volume is created.
-- A separate database for automated tests, so tests never touch your chats.
CREATE DATABASE agent_test OWNER agent;
-- And one for the browser (Playwright) tests.
CREATE DATABASE agent_e2e OWNER agent;
