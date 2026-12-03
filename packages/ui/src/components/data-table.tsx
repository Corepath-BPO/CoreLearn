"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFn_includesString,
  flexRender,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_datetime,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type RowData,
} from "@tanstack/react-table";
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  CaretUpDown,
  MagnifyingGlass,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { Button } from "@corelearn/ui/components/button";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { Input } from "@corelearn/ui/components/input";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@corelearn/ui/components/table";

/**
 * Room to the right of the 16px select boxes. They are under WCAG 2.5.8's
 * 24px, so they pass on spacing: nothing else may start within 12px of their
 * centre. The column asks for w-10, but a table short of room squeezes it to
 * its content (8px padding and the box), which puts the next header's sort
 * button 8px from the centre. Fonts that render a little wider, like CI's,
 * are enough to do that. The margin keeps the column at least 32px wide,
 * whatever the fonts, which leaves 16px.
 */
const SELECT_CLEARANCE = "mr-2";

/**
 * The feature set every CoreLearn table gets. Built once, outside the
 * component, as TanStack v9 recommends — it is static configuration, not
 * state, and rebuilding it per render would throw away memoisation.
 */
const FEATURES = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  filterFns: { includesString: filterFn_includesString },
  sortFns: {
    alphanumeric: sortFn_alphanumeric,
    basic: sortFn_basic,
    datetime: sortFn_datetime,
    text: sortFn_text,
  },
});

/**
 * A column definition for DataTable.
 *
 * Re-exported so callers do not need a direct @tanstack/react-table
 * dependency: v9 threads the feature set through ColumnDef's first type
 * parameter, and that set is owned here. Without this, every consuming app
 * would have to install the library purely to spell the type.
 */
export type DataTableColumn<TData extends RowData> = ColumnDef<
  typeof FEATURES,
  TData,
  unknown
>;

export type DataTableProps<TData extends RowData> = {
  columns: DataTableColumn<TData>[];
  data: readonly TData[];
  /** Stable row identity — required for selection to survive re-sorting. */
  getRowId: (row: TData, index: number) => string;

  /** Search box. Omit to hide it. */
  searchPlaceholder?: string;
  /** Filter controls that sit next to the search box. */
  toolbar?: ReactNode;
  /** Rendered in place of the toolbar while rows are selected. */
  bulkActions?: (selectedIds: string[], clearSelection: () => void) => ReactNode;
  /**
   * What a row's checkbox is called — "Select Fire Safety" — so a screen
   * reader hears which row, not "Select row" thirty times.
   */
  getRowLabel?: (row: TData) => string;

  /** The four states, per the non-negotiables. */
  loading?: boolean;
  error?: { readonly message: string; readonly retry?: () => void };
  emptyState?: ReactNode;
  /** Shown when a search or filter removed everything, which is not "empty". */
  noResultsState?: ReactNode;

  pageSize?: number;
  /** 44px rows for learner-facing tables, 36px for dense admin ones. */
  density?: "comfortable" | "compact";
  className?: string;
};

/**
 * The shared data table: toolbar, search, column visibility, selection with a
 * bulk-action bar, and pagination.
 *
 * "No rows at all" and "no rows matched your filter" are different states with
 * different next actions, so they are different props — collapsing them into
 * one message is a small thing that makes a table feel careless.
 */
export function DataTable<TData extends RowData>({
  columns,
  data,
  getRowId,
  searchPlaceholder,
  toolbar,
  bulkActions,
  getRowLabel,
  loading = false,
  error,
  emptyState,
  noResultsState,
  pageSize = 10,
  density = "comfortable",
  className,
}: DataTableProps<TData>) {
  const [globalFilter, setGlobalFilter] = useState("");

  // The table caches every row's column values until `data` changes. A column
  // that looks its value up elsewhere — a course title from a list that loads
  // after the rows — changes without the rows changing, and its first answer
  // ("Unknown course") would stick, in the cells, the sort and the search. A
  // fresh copy of the rows whenever the columns change makes it look again.
  const tableData = useMemo(() => {
    void columns; // a dependency on purpose: new columns, fresh rows
    return [...data];
  }, [data, columns]);

  const table = useTable({
    features: FEATURES,
    columns,
    data: tableData,
    getRowId,
    state: { globalFilter },
    onGlobalFilterChange: setGlobalFilter,
    initialState: { pagination: { pageIndex: 0, pageSize } },
    enableRowSelection: bulkActions !== undefined,
  });

  const rows = table.getPaginatedRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows;
  const selectedIds = selectedRows.map((row) => row.id);
  const hasSelection = selectedIds.length > 0;
  const filtered = globalFilter.trim().length > 0;
  const rowHeight = density === "compact" ? "h-9" : "h-11";

  return (
    <div className={cn("w-full", className)}>
      {/* Toolbar, or the bulk-action bar once rows are selected. */}
      <div className="flex flex-wrap items-center gap-2 pb-3">
        {hasSelection && bulkActions ? (
          <div
            className="flex w-full flex-wrap items-center gap-2 rounded-card border border-primary/40 bg-primary-soft px-3 py-2"
            role="status"
            aria-live="polite"
          >
            <span className="text-sm font-medium text-primary-soft-foreground tabular-nums">
              {selectedIds.length} selected
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {bulkActions(selectedIds, () => {
                table.resetRowSelection();
              })}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="ml-auto"
              onClick={() => {
                table.resetRowSelection();
              }}
            >
              <X />
              Clear
            </Button>
          </div>
        ) : (
          <>
            {searchPlaceholder ? (
              <div className="relative min-w-52 flex-1 sm:max-w-xs">
                <MagnifyingGlass
                  size={16}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  value={globalFilter}
                  onChange={(event) => {
                    setGlobalFilter(event.target.value);
                  }}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  className="pl-9"
                />
              </div>
            ) : null}

            {toolbar}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" className="ml-auto">
                  <SlidersHorizontal />
                  Columns
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Show columns</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {table
                  .getAllColumns()
                  .filter((column) => column.getCanHide())
                  .map((column) => (
                    <DropdownMenuCheckboxItem
                      key={column.id}
                      checked={column.getIsVisible()}
                      onCheckedChange={(value) => {
                        column.toggleVisibility(value);
                      }}
                    >
                      {column.id}
                    </DropdownMenuCheckboxItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </div>

      <div className="overflow-hidden rounded-card border border-border">
        <Table>
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id} className="hover:bg-transparent">
                {bulkActions ? (
                  <TableHead className="w-10">
                    <Checkbox
                      className={SELECT_CLEARANCE}
                      checked={table.getIsAllPageRowsSelected()}
                      onCheckedChange={(value) => {
                        table.toggleAllPageRowsSelected(Boolean(value));
                      }}
                      aria-label="Select all rows on this page"
                    />
                  </TableHead>
                ) : null}

                {headerGroup.headers.map((header) => {
                  const sortable = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const SortIcon =
                    sorted === "asc"
                      ? CaretUp
                      : sorted === "desc"
                        ? CaretDown
                        : CaretUpDown;

                  return (
                    <TableHead
                      key={header.id}
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : sortable
                              ? "none"
                              : undefined
                      }
                    >
                      {header.isPlaceholder ? null : sortable ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="-mx-2 inline-flex items-center gap-1.5 rounded-control px-2 py-1 font-medium transition-colors duration-150 hover:bg-background"
                        >
                          {flexRender(
                            header.column.columnDef.header,
                            header.getContext(),
                          )}
                          <SortIcon size={13} weight={ICON_WEIGHT} aria-hidden />
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody>
            {loading ? (
              Array.from({ length: Math.min(pageSize, 5) }, (_, index) => (
                <TableRow key={`skeleton-${String(index)}`} className={rowHeight}>
                  {bulkActions ? (
                    <TableCell>
                      <Skeleton
                        className={cn("size-4 rounded-control", SELECT_CLEARANCE)}
                      />
                    </TableCell>
                  ) : null}
                  {columns.map((_column, columnIndex) => (
                    <TableCell key={`skeleton-cell-${String(columnIndex)}`}>
                      <Skeleton className="h-4 w-full max-w-40" />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : error ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (bulkActions ? 1 : 0)}
                  className="py-12 text-center"
                >
                  <p className="text-sm font-medium">{error.message}</p>
                  {error.retry ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      onClick={error.retry}
                    >
                      Try again
                    </Button>
                  ) : null}
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={columns.length + (bulkActions ? 1 : 0)}
                  className="p-0"
                >
                  {filtered ? (noResultsState ?? emptyState) : emptyState}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  className={cn(rowHeight, row.getIsSelected() && "bg-primary-soft")}
                  data-state={row.getIsSelected() ? "selected" : undefined}
                >
                  {bulkActions ? (
                    <TableCell>
                      <Checkbox
                        className={SELECT_CLEARANCE}
                        checked={row.getIsSelected()}
                        onCheckedChange={(value) => {
                          row.toggleSelected(Boolean(value));
                        }}
                        aria-label={
                          getRowLabel
                            ? `Select ${getRowLabel(row.original)}`
                            : "Select row"
                        }
                      />
                    </TableCell>
                  ) : null}

                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>

      {!loading && !error && rows.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3">
          <p className="text-sm text-muted-foreground tabular-nums">
            Page {table.state.pagination.pageIndex + 1} of{" "}
            {Math.max(1, table.getPageCount())}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                table.previousPage();
              }}
              disabled={!table.getCanPreviousPage()}
            >
              <CaretLeft />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                table.nextPage();
              }}
              disabled={!table.getCanNextPage()}
            >
              Next
              <CaretRight />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
