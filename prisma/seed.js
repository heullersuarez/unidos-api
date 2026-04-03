require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  // Create default settings
  await prisma.settings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      monthlyFeeAmount: 30.0,
      cardYellow: 2.0,
      cardSecondYellow: 5.0,
      cardRed: 10.0,
      pointsPresence: 3,
      pointsWin: 3,
      pointsDraw: 1,
      pointsGoal: 1,
      pointsOwnGoal: -1,
      pointsYellowCard: -1,
      pointsSecondYellow: -3,
      pointsRedCard: -2,
      pointsManOfMatch: 5,
      pointsMonthlyPayment: 5,
    },
  });

  // Create admin player
  const adminCpf = '09069266610';
  const hash = await bcrypt.hash('123456', 10);

  await prisma.player.upsert({
    where: { cpf: adminCpf },
    update: {
      mustChangePassword: true,
      isAdmin: true,
    },
    create: {
      cpf: adminCpf,
      fullName: 'Nival Martins',
      nickname: null,
      birthDate: new Date('1991-01-01'),
      category: 'veteranos',
      jerseyNumber: 999,
      position: 'Zagueiro',
      phoneNumber: '35988181487',
      passwordHash: hash,
      mustChangePassword: true,
      isAdmin: true,
    },
  });

  console.log('Seed completed');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
