import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

// Testing Library only auto-cleans when Vitest globals are enabled. They are
// not, so unmounting between tests is wired up explicitly — without this,
// queries match leftover DOM from the previous test.
afterEach(cleanup);
