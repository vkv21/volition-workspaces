import type { InputHTMLAttributes, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

interface Base {
  id: string;
  label: string;
}

function Wrap({ id, label, children }: Base & { children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children}
    </div>
  );
}

export function FormField({ id, label, ...input }: Base & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Wrap id={id} label={label}>
      <input id={id} className="input-field" {...input} />
    </Wrap>
  );
}

export function TextArea({ id, label, ...ta }: Base & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <Wrap id={id} label={label}>
      <textarea id={id} rows={4} className="input-field h-auto py-3" {...ta} />
    </Wrap>
  );
}

export function Select({
  id,
  label,
  children,
  ...sel
}: Base & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Wrap id={id} label={label}>
      <select id={id} className="input-field" {...sel}>
        {children}
      </select>
    </Wrap>
  );
}
