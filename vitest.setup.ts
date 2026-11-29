import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Her testten sonra render edilen bileşenleri temizle (testler birbirini etkilemesin).
afterEach(() => cleanup());
