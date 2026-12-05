export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.DATABASE_URL) {
    const { purgeExpiredTrash } = await import("@/lib/trash");
    const { ensureAssistantTables } = await import("@/lib/assistantStore");
    const purge = () =>
      void Promise.all([purgeExpiredTrash(), ensureAssistantTables()]).catch((error) =>
        console.error("Trash cleanup failed", error),
      );
    const timer = setInterval(purge, 60 * 60 * 1000);
    timer.unref();
  }
}
