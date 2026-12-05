"use client";
import { useId } from "react";
import type { Board } from "@/types/board";
import CustomSelect from "@/components/CustomSelect";

export default function PartnerFields({
  boards,
  name,
  type,
  onName,
  onType,
  className,
}: {
  boards: Board[];
  name: string;
  type: "company" | "individual";
  onName: (value: string) => void;
  onType: (value: "company" | "individual") => void;
  className: string;
}) {
  const id = useId();
  const names = [
    ...new Set(
      boards
        .filter((b) => b.partnerName && (b.partnerType ?? "company") === type)
        .map((b) => b.partnerName!),
    ),
  ];
  return (
    <>
      <div className="grid gap-1 text-[12px]">
        <span>Loại đối tác</span>
        <CustomSelect
          title="Loại đối tác"
          value={type}
          searchable={false}
          onChange={(value) => {
            onType(value as typeof type);
            onName("");
          }}
          className={className}
          options={[{value:"company",label:"Công ty"},{value:"individual",label:"Cá nhân"}]}
        />
      </div>
      <label className="grid min-w-0 gap-1 text-[12px]">
        Đối tác
        <input
          required
          maxLength={200}
          name="partnerName"
          aria-label="Tên đối tác"
          list={id}
          value={name}
          onChange={(event) => onName(event.target.value)}
          placeholder="Chọn hoặc nhập tên đối tác…"
          className={className}
        />
        <datalist id={id}>
          {names.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </label>
    </>
  );
}
