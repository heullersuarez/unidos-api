require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  if (process.env.NODE_ENV === 'production') {
    console.error('❌ Seed bloqueada em produção. Use scripts/create-hidden-admin.js para criar usuários.');
    process.exit(1);
  }

  console.log('Dropping all data...');

  // Delete in dependency order
  await prisma.quizAnswer.deleteMany();
  await prisma.quiz.deleteMany();
  await prisma.monthlyPayment.deleteMany();
  await prisma.playerTrophy.deleteMany();
  await prisma.trophy.deleteMany();
  await prisma.suspension.deleteMany();
  await prisma.matchPlayer.deleteMany();
  await prisma.match.deleteMany();
  await prisma.financialTransaction.deleteMany();
  await prisma.player.deleteMany();
  await prisma.settings.deleteMany();

  console.log('Creating settings...');
  await prisma.settings.create({
    data: {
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

  const hash = await bcrypt.hash('123456', 10);

  console.log('Creating admin...');
  await prisma.player.create({
    data: {
      cpf: '09069266610',
      fullName: 'Nival Martins',
      nickname: null,
      birthDate: new Date('1991-01-01'),
      admissionDate: new Date('2020-01-01'),
      category: 'veteranos',
      jerseyNumber: 999,
      position: 'Zagueiro',
      phoneNumber: '35988181487',
      passwordHash: hash,
      mustChangePassword: true,
      isAdmin: true,
    },
  });

  const hiddenHash = await bcrypt.hash('913611', 10);

  console.log('Creating hidden admin...');
  await prisma.player.create({
    data: {
      cpf: '00000000000',
      fullName: 'Admin',
      birthDate: new Date('1990-01-01'),
      admissionDate: new Date('2020-01-01'),
      category: 'novos',
      jerseyNumber: 0,
      passwordHash: hiddenHash,
      mustChangePassword: false,
      isAdmin: true,
      adminType: 'principal',
      isHidden: true,
    },
  });

  console.log('Seed completed: 1 admin + 1 hidden admin');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
