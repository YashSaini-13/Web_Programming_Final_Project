// Upgrade older PitchWire databases for API Ninjas string IDs and player profile fields.
module.exports = async function ensureApiColumns(conn) {
  for (const table of ['teams', 'players', 'matches']) {
    const [found] = await conn.query(
      `SELECT COLUMN_NAME, DATA_TYPE FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = 'api_id'`,
      [table]
    );
    if (found.length === 0) {
      await conn.query('ALTER TABLE `' + table + '` ADD COLUMN api_id VARCHAR(100) NULL, ADD UNIQUE KEY uq_' + table + '_api_id (api_id)');
    } else if (found[0].DATA_TYPE !== 'varchar') {
      await conn.query('ALTER TABLE `' + table + '` MODIFY api_id VARCHAR(100) NULL');
    }
  }
  const [jersey] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'players' AND COLUMN_NAME = 'jersey_number'`
  );
  if (!jersey.length) await conn.query("ALTER TABLE players ADD COLUMN jersey_number VARCHAR(10) NULL");
  const [status] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'players' AND COLUMN_NAME = 'roster_status'`
  );
  if (!status.length) await conn.query("ALTER TABLE players ADD COLUMN roster_status VARCHAR(20) NULL");
};
