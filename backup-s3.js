require('dotenv').config();
const AWS = require('aws-sdk');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');

console.log('AWS Config:', {
  key: process.env.AWS_ACCESS_KEY_ID ? 'SET' : 'MISSING',
  secret: process.env.AWS_SECRET_ACCESS_KEY ? 'SET' : 'MISSING',
  bucket: process.env.AWS_BUCKET,
  region: process.env.AWS_REGION
});

// Configurar S3
const s3 = new AWS.S3({
  accessKeyId: process.env.AWS_ACCESS_KEY_ID,
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  region: process.env.AWS_REGION || 'us-east-1'
});

async function backupToS3() {
  try {
    console.log('Iniciando backup...');
    
    // Validar variáveis
    if (!process.env.AWS_BUCKET) {
      throw new Error('AWS_BUCKET não está configurado');
    }
    
    // Nome do arquivo com data
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `backup_${timestamp}.sql.gz`;
    const filepath = path.join('/tmp', filename);
    
    // Executar pg_dump
    return new Promise((resolve, reject) => {
      const dumpCommand = `pg_dump ${process.env.DATABASE_URL} | gzip > ${filepath}`;
      
      exec(dumpCommand, (error) => {
        if (error) {
          console.error('Erro ao fazer dump:', error);
          reject(error);
          return;
        }
        
        // Ler arquivo
        const fileStream = fs.createReadStream(filepath);
        
        // Upload para S3
        const uploadParams = {
          Bucket: process.env.AWS_BUCKET,
          Key: `backups/${filename}`,
          Body: fileStream,
          ContentType: 'application/gzip'
        };
        
        console.log('Enviando para S3:', uploadParams.Bucket);
        
        s3.upload(uploadParams, (err, data) => {
          // Deletar arquivo local
          fs.unlinkSync(filepath);
          
          if (err) {
            console.error('Erro ao fazer upload S3:', err);
            reject(err);
          } else {
            console.log('✅ Backup realizado com sucesso:', data.Location);
            resolve(data);
          }
        });
      });
    });
  } catch (error) {
    console.error('Erro geral:', error);
    throw error;
  }
}

// Se executado diretamente
if (require.main === module) {
  backupToS3()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
}

module.exports = backupToS3;
