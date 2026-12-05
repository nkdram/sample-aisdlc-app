"use client";

import { useState } from "react";
import { BillInput } from "@/components/tip/BillInput";
import { CopySummary } from "@/components/tip/CopySummary";
import { CurrencySelect } from "@/components/tip/CurrencySelect";
import { ErrorMessage } from "@/components/tip/ErrorMessage";
import { PeopleInput } from "@/components/tip/PeopleInput";
import { ResultList } from "@/components/tip/ResultList";
import { ServiceChargeInput } from "@/components/tip/ServiceChargeInput";
import { TipPresets } from "@/components/tip/TipPresets";
import { useCopySummary } from "@/components/tip/useCopySummary";
import { useTipCalculation } from "@/components/tip/useTipCalculation";
import type { Currency } from "@/lib/currency";

export function TipCalculator() {
  const [currency, setCurrency] = useState<Currency>("USD");
  const [bill, setBill] = useState("");
  const [serviceCharge, setServiceCharge] = useState("0");
  const [tipPercent, setTipPercent] = useState<number>(15);
  const [people, setPeople] = useState("1");
  const serviceChargePercent = serviceCharge === "" ? 0 : Number(serviceCharge);
  const { result, error, summary, canCopy } = useTipCalculation(bill, tipPercent, people, currency, serviceChargePercent);
  const { copied, clipboardError, handleCopy } = useCopySummary(canCopy, summary);

  return (
    <section className="card" aria-label="Tip calculator">
      <CurrencySelect currency={currency} onChange={setCurrency} />
      <BillInput bill={bill} onChange={setBill} />
      <ServiceChargeInput serviceCharge={serviceCharge} onChange={setServiceCharge} />
      <TipPresets tipPercent={tipPercent} onSelect={setTipPercent} />
      <PeopleInput people={people} onChange={setPeople} />
      {error ? <ErrorMessage message={error} /> : null}
      <ResultList result={result} currency={currency} />
      <CopySummary copied={copied} clipboardError={clipboardError} summary={summary} canCopy={canCopy} onCopy={handleCopy} />
    </section>
  );
}
