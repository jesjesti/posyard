-- liquibase formatted sql
-- PosYard Global Application Settings

-- changeset posyard:013-create-app-settings
-- comment: Global application settings shared across all tenants and logins (default business_name = Default)
CREATE TABLE IF NOT EXISTS app_settings (
  id INT UNSIGNED NOT NULL PRIMARY KEY,
  business_name VARCHAR(150) NOT NULL DEFAULT 'Default',
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO app_settings (id, business_name) VALUES (1, 'Default');
