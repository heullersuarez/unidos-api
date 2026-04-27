require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const bcrypt = require('bcrypt');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const positions = [
  'Goleiro', 'Zagueiro', 'Zagueiro', 'Lateral esquerdo', 'Lateral direito',
  'Volante', 'Volante', 'Meio-campo', 'Meio-campo', 'Atacante', 'Atacante',
];

// 22 jogadores novos (camisas 1-22)
const novosPlayers = [
  { cpf: '11111111101', fullName: 'Gabriel Silva',    nickname: 'Gabu',     birthDate: '2001-03-15', jerseyNumber: 1,  position: 'Goleiro',          phone: '35991110001' },
  { cpf: '11111111102', fullName: 'Lucas Oliveira',   nickname: 'Lulinha',  birthDate: '2002-07-22', jerseyNumber: 2,  position: 'Zagueiro',         phone: '35991110002' },
  { cpf: '11111111103', fullName: 'Matheus Costa',    nickname: 'Matheuzin',birthDate: '2000-11-05', jerseyNumber: 3,  position: 'Zagueiro',         phone: '35991110003' },
  { cpf: '11111111104', fullName: 'Pedro Souza',      nickname: null,       birthDate: '2003-01-18', jerseyNumber: 4,  position: 'Lateral esquerdo', phone: '35991110004' },
  { cpf: '11111111105', fullName: 'Henrique Lima',    nickname: 'Kiko',     birthDate: '2001-09-30', jerseyNumber: 5,  position: 'Lateral direito',  phone: '35991110005' },
  { cpf: '11111111106', fullName: 'Felipe Martins',   nickname: 'Fê',       birthDate: '2002-04-12', jerseyNumber: 6,  position: 'Volante',          phone: '35991110006' },
  { cpf: '11111111107', fullName: 'Vinicius Rocha',   nickname: 'Vini',     birthDate: '2000-06-25', jerseyNumber: 7,  position: 'Volante',          phone: '35991110007' },
  { cpf: '11111111108', fullName: 'Bruno Ferreira',   nickname: null,       birthDate: '2003-08-14', jerseyNumber: 8,  position: 'Meio-campo',       phone: '35991110008' },
  { cpf: '11111111109', fullName: 'Diego Alves',      nickname: 'Diegão',   birthDate: '2001-12-03', jerseyNumber: 9,  position: 'Meio-campo',       phone: '35991110009' },
  { cpf: '11111111110', fullName: 'Rafael Mendes',    nickname: 'Rafa',     birthDate: '2002-02-28', jerseyNumber: 10, position: 'Atacante',         phone: '35991110010' },
  { cpf: '11111111111', fullName: 'Gustavo Pereira',  nickname: 'Guga',     birthDate: '2000-10-07', jerseyNumber: 11, position: 'Atacante',         phone: '35991110011' },
  { cpf: '11111111112', fullName: 'André Santos',     nickname: 'Andrézin', birthDate: '2003-05-19', jerseyNumber: 12, position: 'Goleiro',          phone: '35991110012' },
  { cpf: '11111111113', fullName: 'Caio Ribeiro',     nickname: null,       birthDate: '2001-07-08', jerseyNumber: 13, position: 'Zagueiro',         phone: '35991110013' },
  { cpf: '11111111114', fullName: 'Igor Nascimento',  nickname: 'Igão',     birthDate: '2002-09-16', jerseyNumber: 14, position: 'Lateral esquerdo', phone: '35991110014' },
  { cpf: '11111111115', fullName: 'Thiago Cardoso',   nickname: 'Thiagão',  birthDate: '2000-03-27', jerseyNumber: 15, position: 'Lateral direito',  phone: '35991110015' },
  { cpf: '11111111116', fullName: 'Marcos Vieira',    nickname: null,       birthDate: '2003-11-11', jerseyNumber: 16, position: 'Volante',          phone: '35991110016' },
  { cpf: '11111111117', fullName: 'Leandro Gomes',    nickname: 'Leo',      birthDate: '2001-01-29', jerseyNumber: 17, position: 'Meio-campo',       phone: '35991110017' },
  { cpf: '11111111118', fullName: 'Rodrigo Teixeira', nickname: 'Rod',      birthDate: '2002-06-04', jerseyNumber: 18, position: 'Atacante',         phone: '35991110018' },
  { cpf: '11111111119', fullName: 'Samuel Barbosa',   nickname: 'Sam',      birthDate: '2000-08-21', jerseyNumber: 19, position: 'Atacante',         phone: '35991110019' },
  { cpf: '11111111120', fullName: 'Eduardo Pinto',    nickname: 'Edu',      birthDate: '2003-04-09', jerseyNumber: 20, position: 'Zagueiro',         phone: '35991110020' },
  { cpf: '11111111121', fullName: 'Fábio Correia',    nickname: null,       birthDate: '2001-10-17', jerseyNumber: 21, position: 'Volante',          phone: '35991110021' },
  { cpf: '11111111122', fullName: 'Natan Carvalho',   nickname: 'Natanzin', birthDate: '2002-12-31', jerseyNumber: 22, position: 'Meio-campo',       phone: '35991110022' },
];

// 22 jogadores veteranos (camisas 1-22)
const veteranosPlayers = [
  { cpf: '22222222201', fullName: 'Carlos Eduardo',   nickname: 'Carlão',   birthDate: '1985-03-10', jerseyNumber: 1,  position: 'Goleiro',          phone: '35992220001' },
  { cpf: '22222222202', fullName: 'Roberto Almeida',  nickname: 'Beto',     birthDate: '1983-07-18', jerseyNumber: 2,  position: 'Zagueiro',         phone: '35992220002' },
  { cpf: '22222222203', fullName: 'Anderson Moura',   nickname: null,       birthDate: '1987-11-25', jerseyNumber: 3,  position: 'Zagueiro',         phone: '35992220003' },
  { cpf: '22222222204', fullName: 'Marcelo Dias',     nickname: 'Marcão',   birthDate: '1984-01-04', jerseyNumber: 4,  position: 'Lateral esquerdo', phone: '35992220004' },
  { cpf: '22222222205', fullName: 'Fernando Lopes',   nickname: 'Nando',    birthDate: '1986-09-13', jerseyNumber: 5,  position: 'Lateral direito',  phone: '35992220005' },
  { cpf: '22222222206', fullName: 'Alexandre Cruz',   nickname: 'Xande',    birthDate: '1982-04-28', jerseyNumber: 6,  position: 'Volante',          phone: '35992220006' },
  { cpf: '22222222207', fullName: 'Sandro Mello',     nickname: null,       birthDate: '1988-06-07', jerseyNumber: 7,  position: 'Volante',          phone: '35992220007' },
  { cpf: '22222222208', fullName: 'Paulo Henrique',   nickname: 'PH',       birthDate: '1985-08-19', jerseyNumber: 8,  position: 'Meio-campo',       phone: '35992220008' },
  { cpf: '22222222209', fullName: 'Renato Fonseca',   nickname: 'Renatão',  birthDate: '1983-12-02', jerseyNumber: 9,  position: 'Meio-campo',       phone: '35992220009' },
  { cpf: '22222222210', fullName: 'Cláudio Ramos',    nickname: 'Claudão',  birthDate: '1987-02-14', jerseyNumber: 10, position: 'Atacante',         phone: '35992220010' },
  { cpf: '22222222211', fullName: 'Márcio Sousa',     nickname: 'Márciozin',birthDate: '1984-10-23', jerseyNumber: 11, position: 'Atacante',         phone: '35992220011' },
  { cpf: '22222222212', fullName: 'Júnior Borges',    nickname: 'Jun',      birthDate: '1986-05-06', jerseyNumber: 12, position: 'Goleiro',          phone: '35992220012' },
  { cpf: '22222222213', fullName: 'Adriano Lima',     nickname: null,       birthDate: '1982-07-29', jerseyNumber: 13, position: 'Zagueiro',         phone: '35992220013' },
  { cpf: '22222222214', fullName: 'Danilo Azevedo',   nickname: 'Dani',     birthDate: '1988-09-11', jerseyNumber: 14, position: 'Lateral esquerdo', phone: '35992220014' },
  { cpf: '22222222215', fullName: 'Érico Brandão',    nickname: 'Érico',    birthDate: '1985-03-24', jerseyNumber: 15, position: 'Lateral direito',  phone: '35992220015' },
  { cpf: '22222222216', fullName: 'Flávio Castro',    nickname: null,       birthDate: '1983-11-08', jerseyNumber: 16, position: 'Volante',          phone: '35992220016' },
  { cpf: '22222222217', fullName: 'Gilson Freitas',   nickname: 'Gil',      birthDate: '1987-01-17', jerseyNumber: 17, position: 'Meio-campo',       phone: '35992220017' },
  { cpf: '22222222218', fullName: 'Hudson Pires',     nickname: 'Hud',      birthDate: '1984-06-30', jerseyNumber: 18, position: 'Atacante',         phone: '35992220018' },
  { cpf: '22222222219', fullName: 'Ivan Macedo',      nickname: null,       birthDate: '1986-08-05', jerseyNumber: 19, position: 'Atacante',         phone: '35992220019' },
  { cpf: '22222222220', fullName: 'Jonatas Nunes',    nickname: 'Jona',     birthDate: '1982-04-22', jerseyNumber: 20, position: 'Zagueiro',         phone: '35992220020' },
  { cpf: '22222222221', fullName: 'Kleber Duarte',    nickname: 'Klebão',   birthDate: '1988-10-14', jerseyNumber: 21, position: 'Volante',          phone: '35992220021' },
  { cpf: '22222222222', fullName: 'Leandro Cunha',    nickname: 'Léo',      birthDate: '1985-12-27', jerseyNumber: 22, position: 'Meio-campo',       phone: '35992220022' },
];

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
      category: 'veteranos',
      jerseyNumber: 999,
      position: 'Zagueiro',
      phoneNumber: '35988181487',
      passwordHash: hash,
      mustChangePassword: true,
      isAdmin: true,
    },
  });

  console.log('Creating novos players...');
  for (const p of novosPlayers) {
    await prisma.player.create({
      data: {
        cpf: p.cpf,
        fullName: p.fullName,
        nickname: p.nickname,
        birthDate: new Date(p.birthDate),
        category: 'novos',
        jerseyNumber: p.jerseyNumber,
        position: p.position,
        phoneNumber: p.phone,
        passwordHash: hash,
        mustChangePassword: true,
        isAdmin: false,
      },
    });
  }

  console.log('Creating veteranos players...');
  for (const p of veteranosPlayers) {
    await prisma.player.create({
      data: {
        cpf: p.cpf,
        fullName: p.fullName,
        nickname: p.nickname,
        birthDate: new Date(p.birthDate),
        category: 'veteranos',
        jerseyNumber: p.jerseyNumber,
        position: p.position,
        phoneNumber: p.phone,
        passwordHash: hash,
        mustChangePassword: true,
        isAdmin: false,
      },
    });
  }

  console.log('Seed completed: 1 admin + 22 novos + 22 veteranos');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
