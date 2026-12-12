"use client";

import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Inbox,
} from "lucide-react";
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from "@tanstack/react-table";

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
  columnFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
  columnMeta: {} as {
    align?: "left" | "center" | "right";
    filterOptions?: { label: string; value: string }[];
  },
});

export type AdminTableFeatures = typeof features;
export type AdminTableColumn<T extends RowData> = ColumnDef<
  AdminTableFeatures,
  T
>;

export interface AdminDataTableProps<T extends RowData> {
  data: T[];
  columns: AdminTableColumn<T>[];
  getRowId: (row: T) => string;
  emptyText?: string;
  loading?: boolean;
  rowHeight?: number;
  height?: number;
}

const SKELETON_ROWS = 6;

function alignClass(align?: "left" | "center" | "right"): string {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
}

export default function AdminDataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  emptyText = "Kayıt bulunamadı.",
  loading = false,
  rowHeight = 56,
  height = 560,
}: AdminDataTableProps<T>) {
  const table = useTable({
    key: "products-table",
    features,
    columns,
    data,
    getRowId,
  });

  const scrollRef = useRef<HTMLDivElement>(null);
  const rows = table.getRowModel().rows;
  const columnCount = table.getAllLeafColumns().length;

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => rowHeight,
    overscan: 8,
  });

  const virtualRows = virtualizer.getVirtualItems();

  return (
    <div
      ref={scrollRef}
      className="overflow-auto rounded-b-2xl"
      style={{ maxHeight: height }}
    >
      <table
        className={`w-full text-sm ${columnCount >= 7 ? "min-w-[1050px]" : "min-w-[760px]"}`}
        style={{ tableLayout: "fixed" }}
      >
        <thead className="sticky top-0 z-10 bg-slate-50 shadow-[0_1px_0_0_#e2e8f0]">
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => {
                const meta = header.column.columnDef.meta;
                const canSort = header.column.getCanSort();
                const sorted = header.column.getIsSorted();
                const filterValue = header.column.getFilterValue();
                const filterText =
                  typeof filterValue === "string" ? filterValue : "";
                const headerText =
                  typeof header.column.columnDef.header === "string"
                    ? header.column.columnDef.header
                    : header.column.id;

                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={
                      sorted === "asc"
                        ? "ascending"
                        : sorted === "desc"
                          ? "descending"
                          : undefined
                    }
                    className={`px-4 py-2.5 text-[11px] font-bold uppercase tracking-wide text-slate-500 ${alignClass(
                      meta?.align
                    )}`}
                  >
                    {header.isPlaceholder ? null : (
                      <>
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          disabled={!canSort}
                          className={`inline-flex w-full items-center gap-1.5 font-bold uppercase tracking-wide ${
                            canSort
                              ? "cursor-pointer text-slate-500 hover:text-navy-900"
                              : "cursor-default"
                          } ${meta?.align === "right" ? "justify-end" : meta?.align === "center" ? "justify-center" : "justify-start"}`}
                        >
                          <table.FlexRender header={header} />
                          {canSort &&
                            (sorted === "asc" ? (
                              <ArrowUp className="h-3.5 w-3.5 text-orange-600" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="h-3.5 w-3.5 text-orange-600" />
                            ) : (
                              <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
                            ))}
                        </button>

                        {header.column.getCanFilter() &&
                          (meta?.filterOptions ? (
                            <select
                              value={filterText}
                              onChange={(event) =>
                                header.column.setFilterValue(event.target.value)
                              }
                              aria-label={`${headerText} filtresi`}
                              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                            >
                              <option value="">Tümü</option>
                              {meta.filterOptions.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type="search"
                              value={filterText}
                              onChange={(event) =>
                                header.column.setFilterValue(event.target.value)
                              }
                              placeholder="Filtrele"
                              aria-label={`${headerText} filtrele`}
                              className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                            />
                          ))}
                      </>
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>

        <tbody style={{ position: "relative" }}>
          {loading ? (
            Array.from({ length: SKELETON_ROWS }).map((_, index) => (
              <tr
                key={`skeleton-${index}`}
                style={{ height: rowHeight }}
                className="border-b border-slate-100"
              >
                {Array.from({ length: columnCount || 1 }).map((__, cellIndex) => (
                  <td key={cellIndex} className="px-4 align-middle">
                    <div className="h-3 w-3/4 rounded-full bg-slate-100 motion-safe:animate-pulse" />
                  </td>
                ))}
              </tr>
            ))
          ) : rows.length === 0 ? (
            <tr>
              <td
                colSpan={columnCount || 1}
                className="py-14 text-center text-sm text-slate-500"
              >
                <Inbox className="mx-auto h-8 w-8 text-slate-300" />
                <span className="mt-2 block">{emptyText}</span>
              </td>
            </tr>
          ) : (
            <>
              <tr aria-hidden="true" style={{ height: virtualizer.getTotalSize() }}>
                <td colSpan={columnCount} style={{ padding: 0, border: 0 }} />
              </tr>
              {virtualRows.map((virtualRow) => {
                const row = rows[virtualRow.index];
                return (
                  <tr
                    key={row.id}
                    data-index={virtualRow.index}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: rowHeight,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className="border-b border-slate-100 hover:bg-slate-50/80"
                  >
                    {row.getAllCells().map((cell) => (
                      <td
                        key={cell.id}
                        style={{ height: rowHeight }}
                        className={`px-4 align-middle ${alignClass(
                          cell.column.columnDef.meta?.align
                        )}`}
                      >
                        <table.FlexRender cell={cell} />
                      </td>
                    ))}
                  </tr>
                );
              })}
            </>
          )}
        </tbody>
      </table>
    </div>
  );
}
