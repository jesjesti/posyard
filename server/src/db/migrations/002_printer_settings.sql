-- liquibase formatted sql
-- PosYard Thermal Printer Settings & Gate Pass Configuration

-- changeset posyard:012-create-printer-settings
-- comment: Per-yard local print agent configuration and customizable thermal gate pass template
CREATE TABLE IF NOT EXISTS printer_settings (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tenant_id BIGINT UNSIGNED NOT NULL,
  agent_host VARCHAR(120) NOT NULL DEFAULT 'localhost',
  agent_port INT UNSIGNED NOT NULL DEFAULT 8000,
  printer_name VARCHAR(255) NULL,
  paper_width VARCHAR(10) NOT NULL DEFAULT '58mm',
  auto_print_on_sale TINYINT(1) NOT NULL DEFAULT 1,
  require_agent_for_sales TINYINT(1) NOT NULL DEFAULT 1,
  print_config_json TEXT NULL,
  updated_by BIGINT UNSIGNED NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_printer_settings_tenant (tenant_id),
  CONSTRAINT fk_printer_settings_tenant FOREIGN KEY (tenant_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
