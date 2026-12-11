import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import messages from "@/i18n/messages/en.json";

import { ItemContextLine } from "./ItemContextLine";

vi.mock("@/components/ui/Tooltip", () => ({ Tooltip: ({ children }: { children: ReactNode }) => children }));

function renderLine(props: Parameters<typeof ItemContextLine>[0]) {
  return render(
    <NextIntlClientProvider locale="en" messages={messages}>
      <ItemContextLine {...props} />
    </NextIntlClientProvider>,
  );
}

describe("ItemContextLine", () => {
  afterEach(cleanup);

  it("names the category and each series/collection, labelled for screen readers", () => {
    renderLine({
      category: { name: "Aerodynamics" },
      collections: [
        { id: "1", title: "Wing Sizing", mode: "SERIES" },
        { id: "2", title: "Field kit", mode: "FOLDER" },
      ],
    });
    expect(screen.getByText("Aerodynamics").parentElement).toHaveTextContent("Category: Aerodynamics");
    expect(screen.getByText("Wing Sizing").parentElement).toHaveTextContent("Series: Wing Sizing");
    expect(screen.getByText("Field kit").parentElement).toHaveTextContent("Collection: Field kit");
  });

  it("renders nothing without a category or collections", () => {
    const { container } = renderLine({ category: null, collections: [] });
    expect(container).toBeEmptyDOMElement();
  });
});
