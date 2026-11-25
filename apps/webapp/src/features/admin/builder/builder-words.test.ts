import { describe, expect, it } from "vitest";

import { categoryOptions } from "@/features/admin/builder/category-options";
import { newUnitTitle } from "@/features/admin/builder/unit-icons";

/** QA findings #5 and #28: the words the builder offers an author. */

describe("newUnitTitle", () => {
  it("lower-cases the kind after New, except an abbreviation", () => {
    expect(newUnitTitle("TEXT")).toBe("New reading");
    expect(newUnitTitle("VIDEO")).toBe("New video");
    expect(newUnitTitle("PDF")).toBe("New PDF");
  });
});

describe("categoryOptions", () => {
  it("offers every suggestion to an organisation with no categories yet", () => {
    const options = categoryOptions([]);
    expect(options).toContain("Health and safety");
    expect(options).toContain("Onboarding");
  });

  it("leaves out a suggestion about something the organisation already names", () => {
    const options = categoryOptions(["Safety", "Customer care"]);
    expect(options).toContain("Safety");
    expect(options).not.toContain("Health and safety");
    expect(options).not.toContain("Customer service");
    expect(options).toContain("Onboarding");
  });

  it("does not take a shared everyday word for the same subject", () => {
    expect(categoryOptions(["Soft skills"])).toContain("Technical skills");
  });

  it("keeps the organisation's own spelling, once, in order", () => {
    const options = categoryOptions(["sales", " sales ", "Onboarding"]);
    expect(options.filter((name) => name.toLowerCase() === "sales")).toEqual(["sales"]);
    expect(options.filter((name) => name === "Onboarding")).toHaveLength(1);
    expect(options).toEqual([...options].sort((a, b) => a.localeCompare(b)));
  });
});
