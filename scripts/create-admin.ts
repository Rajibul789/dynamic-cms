/**
 * Creates an admin user in MySQL (server mode).
 *
 * Usage:
 *   npx tsx scripts/create-admin.ts
 *
 * For Firebase mode, create the user via:
 *   1. Firebase Console → Authentication → Add user
 *   2. Firestore → admins/{uid} → create document with
 *      { email, name, role, createdAt }
 */

import * as readline from "readline";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { v4 as uuidv4 } from "uuid";

if (
  !process.env.DATABASE_URL &&
  process.env.NEXT_PUBLIC_BACKEND_MODE !== "server"
) {
  console.error(
    "\n❌  This script is for server mode only.\n" +
      "    Set NEXT_PUBLIC_BACKEND_MODE=server and DATABASE_URL in your environment.\n"
  );
  process.exit(1);
}

const prisma = new PrismaClient();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

function prompt(question: string): Promise<string> {
  return new Promise((resolve) => rl.question(question, resolve));
}

function promptSecret(question: string): Promise<string> {
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode?.(true);
    stdin.resume();
    stdin.setEncoding("utf-8");
    let secret = "";

    stdin.on("data", function handler(char: string) {
      if (char === "\r" || char === "\n") {
        stdin.setRawMode?.(false);
        stdin.removeListener("data", handler);
        process.stdout.write("\n");
        resolve(secret);
      } else if (char === "\u0003") {
        process.exit();
      } else if (char === "\u007f") {
        if (secret.length > 0) {
          secret = secret.slice(0, -1);
          process.stdout.clearLine(0);
          process.stdout.cursorTo(0);
          process.stdout.write(question + "•".repeat(secret.length));
        }
      } else {
        secret += char;
        process.stdout.write("•");
      }
    });
  });
}

async function main() {
  console.log("\n🔐  Dynamic CMS — Create Admin User\n");

  const name = (await prompt("  Full name:  ")).trim();
  if (!name) {
    console.error("\n  ❌  Name cannot be empty.");
    process.exit(1);
  }

  const email = (await prompt("  Email:      ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("\n  ❌  Invalid email address.");
    process.exit(1);
  }

  const password = await promptSecret("  Password:   ");
  if (password.length < 8) {
    console.error("\n  ❌  Password must be at least 8 characters.");
    process.exit(1);
  }

  const confirm = await promptSecret("  Confirm:    ");
  if (password !== confirm) {
    console.error("\n  ❌  Passwords do not match.");
    process.exit(1);
  }

  const roleInput = (
    await prompt("  Role (superadmin / editor) [superadmin]: ")
  )
    .trim()
    .toLowerCase();
  const role: "superadmin" | "editor" =
    roleInput === "editor" ? "editor" : "superadmin";

  rl.close();

  // Duplicate check
  const existing = await prisma.admin.findUnique({ where: { email } });
  if (existing) {
    console.error(`\n  ❌  An admin with email "${email}" already exists.\n`);
    await prisma.$disconnect();
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const id = uuidv4();

  const admin = await prisma.admin.create({
    data: { id, email, name, passwordHash, role },
  });

  console.log(`\n  ✅  Admin created successfully!`);
  console.log(`      ID:    ${admin.id}`);
  console.log(`      Name:  ${admin.name}`);
  console.log(`      Email: ${admin.email}`);
  console.log(`      Role:  ${admin.role}\n`);

  await prisma.$disconnect();
}

main().catch(async (error) => {
  rl.close();
  console.error("\n  ❌  Unexpected error:", error.message, "\n");
  await prisma.$disconnect();
  process.exit(1);
});
