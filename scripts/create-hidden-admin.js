require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  const password = process.argv[2];
  if (!password) {
    console.error('Uso: node scripts/create-hidden-admin.js <senha>');
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const player = await prisma.player.upsert({
    where: { cpf: '00000000000' },
    update: { passwordHash, isAdmin: true, adminType: 'principal', isHidden: true, mustChangePassword: false },
    create: {
      cpf: '00000000000',
      fullName: 'Admin',
      birthDate: new Date('1990-01-01'),
      admissionDate: new Date('2020-01-01'),
      category: 'novos',
      jerseyNumber: 0,
      passwordHash,
      isAdmin: true,
      adminType: 'principal',
      isHidden: true,
      mustChangePassword: false,
    },
  });

  console.log(`Jogador hidden criado/atualizado: ${player.id} (CPF: ${player.cpf})`);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
