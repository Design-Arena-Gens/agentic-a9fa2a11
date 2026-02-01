import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminPassword = process.env.DEFAULT_ADMIN_PASSWORD ?? "Admin@123";
  const technicianPassword = process.env.DEFAULT_TECH_PASSWORD ?? "Tech@123";

  const adminHash = await hash(adminPassword, 10);
  const techHash = await hash(technicianPassword, 10);

  await prisma.user.upsert({
    where: { email: "admin@fireguard.io" },
    update: {},
    create: {
      email: "admin@fireguard.io",
      name: "System Admin",
      passwordHash: adminHash,
      role: "ADMIN",
    },
  });

  await prisma.user.upsert({
    where: { email: "tech@fireguard.io" },
    update: {},
    create: {
      email: "tech@fireguard.io",
      phone: "9999999999",
      name: "Field Technician",
      passwordHash: techHash,
      role: "TECHNICIAN",
    },
  });

  console.log("Seed complete.");
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
