// Connectivity + round-trip check for the business-ops tables on the ISOLATED
// dev database (127.0.0.1:5433). Dev-only; creates and deletes a throwaway row.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient({
  datasources: { db: { url: "postgresql://postgres:postgres@127.0.0.1:5433/postgres" } },
});

try {
  const cat = await db.expenseCategory.create({ data: { name: "__conn_check__", color: "#2563eb" } });
  const read = await db.expenseCategory.findUnique({ where: { id: cat.id } });
  console.log("OK — wrote + read ExpenseCategory:", read?.id, read?.name);
  const counts = {
    expenses: await db.expense.count(),
    categories: await db.expenseCategory.count(),
    objectives: await db.objective.count(),
    initiatives: await db.roadmapInitiative.count(),
    scenarios: await db.forecastScenario.count(),
  };
  console.log("counts:", JSON.stringify(counts));
  await db.expenseCategory.delete({ where: { id: cat.id } });
  console.log("cleaned up. Dev DB round-trip works.");
} catch (e) {
  console.error("FAIL:", e.message);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
