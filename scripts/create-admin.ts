/**
 * Creates an admin user in MySQL (server mode).
 *
 * Usage:
 *   npx tsx scripts/create-admin.ts
 *
 * For Firebase mode, create the user in Firebase Console:
 *   1. Authentication → Add user (email + password)
 *   2. Firestore → admins/{uid} → add document:
 *      { email, name, role: "superadmin", createdAt: "<ISO string>" }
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
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;

    // setRawMode is only available on TTY streams (interactive terminal).
    // In non-TTY environments (e.g., piped input), fall back to readline.
    if (!stdin.isTTY || !stdin.setRawMode) {
      rl.question(question, resolve);
      return;
    }

    process.stdout.write(question);

    // FIX (Issue #6): The data event emits Buffer | string depending on whether
    // setEncoding was called. We type the parameter correctly and call toString()
    // to ensure we always work with a string regardless of the raw event type.
    // Without this, TypeScript strict mode reports:
    //   "Parameter 'char' implicitly has an 'any' type" or
    //   "Argument of type 'Buffer | string' is not assignable to parameter of type 'string'"
    let secret = "";

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf-8");

    const handler = (rawData: Buffer | string): void => {
      // Always convert to string — setEncoding("utf-8") makes this a no-op for
      // string inputs, but protects against environments that emit Buffer.
      const char = rawData.toString("utf-8");

      if (char === "\r" || char === "\n") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", handler);
        process.stdout.write("\n");
        resolve(secret);
      } else if (char === "\u0003") {
        // Ctrl+C
        stdin.setRawMode(false);
        stdin.removeListener("data", handler);
        process.stdout.write("\n");
        reject(new Error("Interrupted by user."));
      } else if (char === "\u007f" || char === "\b") {
        // Backspace
        if (secret.length > 0) {
          secret = secret.slice(0, -1);
          process.stdout.clearLine(0);
          process.stdout.cursorTo(0);
          process.stdout.write(question + "•".repeat(secret.length));
        }
      } else if (char.charCodeAt(0) >= 32) {
        // Printable character — ignore control characters other than the above
        secret += char;
        process.stdout.write("•");
      }
    };

    stdin.on("data", handler);
  });
}

async function main(): Promise<void> {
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

  let password: string;
  try {
    password = await promptSecret("  Password:   ");
  } catch (err) {
    console.error("\n  ❌ ", (err as Error).message);
    process.exit(1);
  }

  if (password.length < 8) {
    console.error("\n  ❌  Password must be at least 8 characters.");
    process.exit(1);
  }

  let confirm: string;
  try {
    confirm = await promptSecret("  Confirm:    ");
  } catch (err) {
    console.error("\n  ❌ ", (err as Error).message);
    process.exit(1);
  }

  if (password !== confirm) {
    console.error("\n  ❌  Passwords do not match.");
    process.exit(1);
  }

  const roleInput = (
    await prompt("  Role [superadmin / editor] (default: superadmin): ")
  )
    .trim()
    .toLowerCase();

  const role: "superadmin" | "editor" =
    roleInput === "editor" ? "editor" : "superadmin";

  rl.close();

  // Duplicate email check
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
    select: { id: true, email: true, name: true, role: true },
  });

  console.log("\n  ✅  Admin created successfully!");
  console.log(`      ID:    ${admin.id}`);
  console.log(`      Name:  ${admin.name}`);
  console.log(`      Email: ${admin.email}`);
  console.log(`      Role:  ${admin.role}\n`);

  await prisma.$disconnect();
}

main().catch(async (error: unknown) => {
  rl.close();
  console.error(
    "\n  ❌  Unexpected error:",
    (error as Error).message ?? error,
    "\n"
  );
  await prisma.$disconnect();
  process.exit(1);
});
