import React from 'react';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CDBBF5] bg-[#FAF9F6] px-6 py-12 text-center">
      {icon && <div className="mb-3 text-[#6D6482]">{icon}</div>}
      <h3 className="font-serif text-lg font-bold text-[#0B0A0F]">{title}</h3>
      {description && <p className="mt-1 max-w-md text-xs text-[#4A435C]">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
