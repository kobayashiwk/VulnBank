const { resetDatabase, dbPath } = require('../src/db');

resetDatabase();
console.log(`VulnBank demo database reset: ${dbPath}`);
