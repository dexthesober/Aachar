import React from 'react';
import { PageContainer, Skeleton } from '../ui/index';

export const HomeSectionSkeleton: React.FC<{ variant?: 'grid' | 'band' | 'split' }> = ({
  variant = 'grid',
}) => {
  if (variant === 'band') {
    return (
      <div className="border-y border-[#D8C7FA] bg-[#F4F1EB]/40 py-12">
        <PageContainer>
          <Skeleton className="h-36 w-full rounded-xl" />
        </PageContainer>
      </div>
    );
  }

  if (variant === 'split') {
    return (
      <div className="py-12">
        <PageContainer>
          <div className="grid gap-8 lg:grid-cols-12">
            <Skeleton className="h-72 rounded-xl lg:col-span-5" />
            <div className="space-y-4 lg:col-span-7">
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-12 w-48" />
            </div>
          </div>
        </PageContainer>
      </div>
    );
  }

  return (
    <div className="py-10">
      <PageContainer>
        <Skeleton className="mb-6 h-8 w-64" />
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-80 rounded-lg" />
          ))}
        </div>
      </PageContainer>
    </div>
  );
};
