import { seedDatabase } from "../lib/seed-service";
import { prisma } from "../lib/prisma";

async function main() {
  const result = await seedDatabase({ reset: true });
  console.log("FinWise AI seed completed:", result);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
