const DEFAULT_BUSINESS_NAME = 'Default';

async function getGlobalBusinessName(pool) {
  try {
    const [rows] = await pool.query(
      `SELECT business_name FROM app_settings WHERE id = 1 LIMIT 1`
    );
    if (rows.length && rows[0].business_name) {
      return String(rows[0].business_name).trim();
    }
  } catch {
    // Fallback cleanly if table hasn't been created yet
  }
  return DEFAULT_BUSINESS_NAME;
}

function formatBusinessWithTenant(globalBusinessName, tenantName) {
  const g = String(globalBusinessName || '').trim();
  const t = String(tenantName || '').trim();
  if (g && t) {
    if (g.toLowerCase() === t.toLowerCase()) return g;
    return `${g} - ${t}`;
  }
  return g || t || DEFAULT_BUSINESS_NAME;
}

module.exports = {
  DEFAULT_BUSINESS_NAME,
  getGlobalBusinessName,
  formatBusinessWithTenant,
};
