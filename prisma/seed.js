require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const POSITIONS = ['Goleiro', 'Zagueiro', 'Lateral', 'Volante', 'Meia', 'Atacante'];

function buildCPF(baseNineDigits) {
  const digits = baseNineDigits.split('').map(Number);

  let sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += digits[i] * (10 - i);
  }

  let first = (sum * 10) % 11;
  if (first === 10) first = 0;

  sum = 0;
  for (let i = 0; i < 9; i += 1) {
    sum += digits[i] * (11 - i);
  }
  sum += first * 2;

  let second = (sum * 10) % 11;
  if (second === 10) second = 0;

  return `${baseNineDigits}${first}${second}`;
}

function generatePlayers(category, count, startBase, startJersey) {
  return Array.from({ length: count }, (_item, index) => {
    const playerIndex = index + 1;
    const baseNineDigits = String(startBase + index).padStart(9, '0');

    return {
      cpf: buildCPF(baseNineDigits),
      fullName: `Jogador ${category === 'novos' ? 'Novo' : 'Veterano'} ${String(playerIndex).padStart(2, '0')}`,
      nickname: `J${String(playerIndex).padStart(2, '0')}`,
      birthDate: new Date(
        category === 'novos'
          ? `200${(playerIndex % 10) + 1}-0${(playerIndex % 9) + 1}-15`
          : `198${(playerIndex % 10)}-0${(playerIndex % 9) + 1}-10`
      ),
      admissionDate: new Date('2026-01-01'),
      category,
      jerseyNumber: startJersey + index,
      position: POSITIONS[index % POSITIONS.length],
      phoneNumber: `3598${String(1000000 + playerIndex).slice(-7)}`,
      mustChangePassword: true,
      isAdmin: false,
    };
  });
}

async function main() {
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
      admissionDate: new Date('2026-01-01'),
      category: 'veteranos',
      jerseyNumber: 999,
      position: 'Zagueiro',
      phoneNumber: '35988181487',
      passwordHash: hash,
      mustChangePassword: true,
      isAdmin: true,
      adminType: 'principal',
    },
  });

  console.log('Creating 15 +novos and 15 veteranos users...');
  const novosPlayers = generatePlayers('novos', 15, 200000000, 1);
  const veteranosPlayers = generatePlayers('veteranos', 15, 300000000, 1);

  await prisma.player.createMany({
    data: [...novosPlayers, ...veteranosPlayers].map(player => ({
      ...player,
      passwordHash: hash,
    })),
  });

  console.log('Seed completed: 31 users (1 admin, 15 +novos, 15 veteranos)');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
