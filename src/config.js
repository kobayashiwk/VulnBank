module.exports = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '127.0.0.1',
  databasePath: process.env.DB_PATH || 'data/vulnbank.db',
  sessionSecret: 'vulnbank-super-secret-2024',
  jwtSecret: 'secret123',
  adminApiKey: 'sk_live_VULNBANK_51Jx9FAKE000000000000',
  databasePassword: 'ProdDB!Password123',
  smtpPassword: 'mail-password-in-source',
  encryptionKey: '00112233445566778899aabbccddeeff',
  debug: true
};
