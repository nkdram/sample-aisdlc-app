interface ServiceChargeInputProps {
  serviceCharge: string;
  onChange: (value: string) => void;
}

/** Service charge % field (0-25, default 0): presentational only, the parent owns the value. */
export function ServiceChargeInput({ serviceCharge, onChange }: ServiceChargeInputProps) {
  return (
    <>
      <label htmlFor="service-charge">Service charge %</label>
      <input
        id="service-charge"
        inputMode="decimal"
        value={serviceCharge}
        onChange={(e) => onChange(e.target.value)}
        placeholder="0"
      />
    </>
  );
}
