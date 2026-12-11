import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Search,
} from 'lucide-react';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  sortable?: boolean;
  align?: 'left' | 'right' | 'center';
  defaultHidden?: boolean;
  csvValue?: (row: T) => string | number | null | undefined;
  render: (row: T) => React.ReactNode;
}

export interface DataTablePagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  getRowId: (row: T) => string | number;
  loading?: boolean;
  emptyState?: React.ReactNode;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  filterSlot?: React.ReactNode;
  selectedIds?: Array<string | number>;
  onSelectedIdsChange?: (ids: Array<string | number>) => void;
  bulkActions?: React.ReactNode;
  sortBy?: string;
  sortDir?: 'asc' | 'desc';
  onSortChange?: (key: string, dir: 'asc' | 'desc') => void;
  pagination?: DataTablePagination;
  onPageChange?: (page: number) => void;
  onRowClick?: (row: T) => void;
  exportFilename?: string;
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  loading = false,
  emptyState,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  filterSlot,
  selectedIds,
  onSelectedIdsChange,
  bulkActions,
  sortBy,
  sortDir = 'asc',
  onSortChange,
  pagination,
  onPageChange,
  onRowClick,
  exportFilename,
}: DataTableProps<T>) {
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const c of columns) {
      if (c.defaultHidden) init[c.key] = true;
    }
    return init;
  });
  const [colMenuOpen, setColMenuOpen] = useState(false);

  const visibleColumns = useMemo(
    () => columns.filter((c) => !hiddenCols[c.key]),
    [columns, hiddenCols]
  );

  const selectable = Boolean(selectedIds && onSelectedIdsChange);
  const allVisibleIds = useMemo(() => rows.map(getRowId), [rows, getRowId]);
  const allChecked =
    selectable &&
    allVisibleIds.length > 0 &&
    allVisibleIds.every((id) => selectedIds!.includes(id));

  const toggleAll = () => {
    if (!onSelectedIdsChange) return;
    if (allChecked) {
      onSelectedIdsChange(selectedIds!.filter((id) => !allVisibleIds.includes(id)));
    } else {
      const merged = Array.from(new Set([...(selectedIds || []), ...allVisibleIds]));
      onSelectedIdsChange(merged);
    }
  };

  const toggleOne = (id: string | number) => {
    if (!onSelectedIdsChange || !selectedIds) return;
    if (selectedIds.includes(id)) {
      onSelectedIdsChange(selectedIds.filter((x) => x !== id));
    } else {
      onSelectedIdsChange([...selectedIds, id]);
    }
  };

  const handleExportCsv = () => {
    const csvCols = visibleColumns.filter((c) => c.csvValue);
    const colsToUse = csvCols.length > 0 ? csvCols : visibleColumns;
    const esc = (raw: unknown) => {
      const s = String(raw ?? '');
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = colsToUse.map((c) => esc(c.header)).join(',');
    const body = rows.map((r) =>
      colsToUse
        .map((c) => {
          if (c.csvValue) return esc(c.csvValue(r));
          const raw = (r as Record<string, unknown>)[c.key];
          return esc(raw);
        })
        .join(',')
    );
    const blob = new Blob([[header, ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = exportFilename || 'rana-aachar-export.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-1 flex-wrap items-center gap-2">
          {onSearchChange && (
            <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#6D6482]" />
              <input
                type="search"
                value={searchValue || ''}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full rounded-lg border border-[#D8C7FA] bg-white py-2 pl-8 pr-3 text-xs text-[#0B0A0F] focus:border-[#6C42B8] focus:outline-none"
              />
            </div>
          )}
          {filterSlot}
        </div>

        <div className="relative flex items-center gap-2">
          {exportFilename && rows.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setColMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8C7FA] bg-white px-3 py-2 text-xs font-semibold text-[#4A435C] hover:bg-[#F4F1EB]"
            >
              <Columns3 className="h-3.5 w-3.5" />
              <span>Columns</span>
            </button>
            {colMenuOpen && (
              <div className="absolute right-0 z-30 mt-1 w-48 rounded-lg border border-[#D8C7FA] bg-white p-2 shadow-lg">
                {columns.map((c) => (
                  <label
                    key={c.key}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs text-[#0B0A0F] hover:bg-[#FAF9F6]"
                  >
                    <input
                      type="checkbox"
                      checked={!hiddenCols[c.key]}
                      onChange={() =>
                        setHiddenCols((prev) => ({ ...prev, [c.key]: !prev[c.key] }))
                      }
                    />
                    <span>{c.header}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bulk actions bar */}
      {selectable && selectedIds && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#B896FA]/40 bg-amber-50/70 px-3.5 py-2 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[#0B0A0F]">
              {selectedIds.length} row(s) selected
            </span>
            <button
              type="button"
              onClick={() => onSelectedIdsChange!([])}
              className="text-[11px] font-semibold text-[#6C42B8] hover:underline"
            >
              Clear selection
            </button>
          </div>
          {bulkActions && <div className="flex flex-wrap items-center gap-2">{bulkActions}</div>}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D8C7FA] bg-[#FAF9F6] text-[11px] font-semibold uppercase tracking-wider text-[#4A435C]">
                {selectable && (
                  <th className="w-10 px-3 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all rows"
                      checked={allChecked}
                      onChange={toggleAll}
                    />
                  </th>
                )}
                {visibleColumns.map((col) => {
                  const isSorted = sortBy === col.key;
                  return (
                    <th
                      key={col.key}
                      className={`px-3.5 py-3 ${
                        col.align === 'right'
                          ? 'text-right'
                          : col.align === 'center'
                            ? 'text-center'
                            : 'text-left'
                      }`}
                    >
                      {col.sortable && onSortChange ? (
                        <button
                          type="button"
                          onClick={() =>
                            onSortChange(col.key, isSorted && sortDir === 'asc' ? 'desc' : 'asc')
                          }
                          className="inline-flex items-center gap-1 hover:text-[#0B0A0F]"
                        >
                          <span>{col.header}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <ArrowUp className="h-3 w-3 text-[#6C42B8]" />
                            ) : (
                              <ArrowDown className="h-3 w-3 text-[#6C42B8]" />
                            )
                          ) : (
                            <ArrowUpDown className="h-3 w-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        col.header
                      )}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE6]">
              {loading ? (
                Array.from({ length: 5 }).map((_, rIdx) => (
                  <tr key={rIdx}>
                    {selectable && (
                      <td className="px-3 py-3.5">
                        <div className="h-3.5 w-3.5 animate-pulse rounded bg-[#EFECE6]" />
                      </td>
                    )}
                    {visibleColumns.map((c) => (
                      <td key={c.key} className="px-3.5 py-3.5">
                        <div className="h-4 w-24 animate-pulse rounded bg-[#F4F1EB]" />
                      </td>
                    ))}
                  </tr>
                ))
              ) : rows.length === 0 ? (
                <tr>
                  <td
                    colSpan={visibleColumns.length + (selectable ? 1 : 0)}
                    className="p-6 text-center"
                  >
                    {emptyState || <p className="text-xs text-[#6D6482]">No records found.</p>}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const id = getRowId(row);
                  const checked = selectable && selectedIds!.includes(id);
                  return (
                    <tr
                      key={String(id)}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      className={`transition-colors hover:bg-[#FAF9F6]/80 ${
                        onRowClick ? 'cursor-pointer' : ''
                      } ${checked ? 'bg-amber-50/40' : ''}`}
                    >
                      {selectable && (
                        <td
                          className="px-3 py-3"
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                        >
                          <input
                            type="checkbox"
                            aria-label={`Select row ${id}`}
                            checked={checked}
                            onChange={() => toggleOne(id)}
                          />
                        </td>
                      )}
                      {visibleColumns.map((col) => (
                        <td
                          key={col.key}
                          className={`px-3.5 py-3 text-[#0B0A0F] ${
                            col.align === 'right'
                              ? 'text-right'
                              : col.align === 'center'
                                ? 'text-center'
                                : 'text-left'
                          }`}
                        >
                          {col.render(row)}
                        </td>
                      ))}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && onPageChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A435C]">
          <span>
            Showing page <strong>{pagination.page}</strong> of{' '}
            <strong>{pagination.totalPages}</strong> ({pagination.total} total)
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-2.5 py-1.5 font-semibold hover:bg-[#F4F1EB] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] bg-white px-2.5 py-1.5 font-semibold hover:bg-[#F4F1EB] disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
