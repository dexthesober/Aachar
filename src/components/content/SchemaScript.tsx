import React from 'react';

interface SchemaScriptProps {
  schema: Record<string, unknown> | Array<Record<string, unknown>>;
}

export function serializeSafeJsonLd(
  schema: Record<string, unknown> | Array<Record<string, unknown>>
): string {
  return JSON.stringify(schema)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export const SchemaScript: React.FC<SchemaScriptProps> = ({ schema }) => {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeSafeJsonLd(schema) }}
    />
  );
};
