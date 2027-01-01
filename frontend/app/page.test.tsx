import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "./page";

describe("Home page", () => {
  it("renders the application name in the main landmark", () => {
    const markup = renderToStaticMarkup(<Home />);

    expect(markup).toContain("<main");
    expect(markup).toContain("LessTaxi HR &amp; Attendance");
  });
});
