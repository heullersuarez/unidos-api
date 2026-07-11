require('dotenv').config();
const app = require('./app');
const cron = require('node-cron');
const backupToS3 = require('../backup-s3');

const PORT = process.env.PORT || 3000;

// Agendar backup diariamente às 2 da manhã UTC (somente em produção)
if (process.env.NODE_ENV === 'production') {
  cron.schedule('0 2 * * *', async () => {
    console.log('⏰ Iniciando backup agendado (diario)...');
    try {
      await backupToS3();
    } catch (error) {
      console.error('❌ Erro no backup agendado:', error);
    }
  });

  console.log('✅ Agendamento de backups iniciado (diariamente às 02:00 UTC)');
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Unidos API running on http://0.0.0.0:${PORT}`);
});
