import { TipCalculator } from "@/components/tip-calculator";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ crash?: string }>;
}) {
  // Test-only crash trigger for the e2e error-boundary spec; never active in production.
  if (process.env.NODE_ENV !== "production") {
    const params = await searchParams;
    if (params.crash === "1") throw new Error("Test crash");
  }

  return (
    <main className="page">
      <h1>Tip splitter</h1>
      <p className="lead">Enter the bill, pick a tip, and see what each person pays.</p>
      <TipCalculator />
    </main>
  );
}
