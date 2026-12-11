import React from 'react';

interface FormSectionProps {
  title: string;
  description?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}

export const FormSection: React.FC<FormSectionProps> = ({
  title,
  description,
  children,
  actions,
}) => {
  return (
    <section className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFECE6] pb-3">
        <div>
          <h2 className="font-serif text-lg font-bold text-[#0B0A0F]">{title}</h2>
          {description && <p className="text-xs text-[#4A435C]">{description}</p>}
        </div>
        {actions}
      </div>
      <div>{children}</div>
    </section>
  );
};
