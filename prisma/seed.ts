/**
 * Seed do banco — popula os 30 alunos REAIS (lidos do arquivo local
 * `prisma/students.local.json`, fora do repositório)
 * + 10 alunos de TESTE (alunoTEST01..alunoTEST10) com senhas aleatórias.
 *
 * Idempotente: usa upsert por username. Re-rodar não duplica nem
 * sobrescreve hashes existentes (preserva senhas se já populadas).
 *
 * Rode com: `npm run db:seed`
 *
 * IMPORTANTE: ao rodar pela primeira vez, este script IMPRIME as 10
 * senhas dos alunos de teste no terminal. Copie e guarde — depois disso
 * elas só vivem hasheadas no banco.
 */
import { PrismaClient } from '@prisma/client';
import { randomInt } from 'crypto';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { hashPassword } from '../src/lib/passwords';

const prisma = new PrismaClient();

// ─── 30 alunos REAIS ─────────────────────────────────────────────
// As credenciais dos alunos reais NÃO ficam no repositório. O seed lê
// o arquivo local `prisma/students.local.json` (ignorado pelo git), no
// formato [{ "username": "...", "password": "..." }]. Sem o arquivo,
// apenas os alunos de teste são criados.
const REAL_STUDENTS_FILE = path.join(process.cwd(), 'prisma', 'students.local.json');

function loadRealStudents(): Array<{ username: string; password: string }> {
  if (!existsSync(REAL_STUDENTS_FILE)) {
    console.log(`[seed] ${REAL_STUDENTS_FILE} não encontrado — alunos REAIS não serão criados.`);
    return [];
  }
  return JSON.parse(readFileSync(REAL_STUDENTS_FILE, 'utf8')) as Array<{ username: string; password: string }>;
}

const REAL_STUDENTS = loadRealStudents();

// Gera 6 dígitos aleatórios (mesmo formato dos cartões reais).
function randomPassword6(): string {
  return String(randomInt(100_000, 1_000_000));
}

async function main() {
  // ─── REAIS: upsert ────────────────────────────────────────────
  let realInserted = 0;
  let realSkipped = 0;
  for (const s of REAL_STUDENTS) {
    const existing = await prisma.user.findUnique({ where: { username: s.username } });
    if (existing) {
      realSkipped += 1;
      continue;
    }
    await prisma.user.create({
      data: {
        username: s.username,
        passwordHash: await hashPassword(s.password),
        isTest: false,
      },
    });
    realInserted += 1;
  }
  console.log(`[seed] Alunos REAIS: ${realInserted} inseridos, ${realSkipped} já existiam.`);

  // ─── TESTE: gera ou recupera 10 ───────────────────────────────
  const testCredentials: Array<{ username: string; password: string }> = [];
  for (let i = 1; i <= 10; i++) {
    const username = `alunoTEST${String(i).padStart(2, '0')}`;
    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      testCredentials.push({ username, password: '(já existia — senha original preservada, não exibida)' });
      continue;
    }
    const password = randomPassword6();
    await prisma.user.create({
      data: {
        username,
        passwordHash: await hashPassword(password),
        isTest: true,
      },
    });
    testCredentials.push({ username, password });
  }

  console.log('\n╔════════════════════════════════════════════════════╗');
  console.log('║          CREDENCIAIS DE TESTE (anote agora!)         ║');
  console.log('╚════════════════════════════════════════════════════╝');
  for (const c of testCredentials) {
    console.log(`  ${c.username}  →  senha: ${c.password}`);
  }
  console.log('\n  As senhas só são exibidas nesta execução do seed.');
  console.log('  Depois disso, só ficam hasheadas no banco.\n');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
