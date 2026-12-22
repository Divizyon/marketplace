import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PanelSwitchLink } from "./PanelSwitchLink";

const nav = vi.hoisted(() => ({ pathname: "/review" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.pathname }));

const filled = () => screen.getByRole("link").querySelector("[data-on]") !== null;

beforeEach(() => {
  nav.pathname = "/review";
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("sayfa hemen gelse de dolgu tamamlanır, sonra boşalır; geri dönünce kendiliğinden dolmaz", () => {
  const { rerender } = render(<PanelSwitchLink to="showcase" />);
  const link = screen.getByRole("link", { name: "Marketplace'i keşfet" });
  expect(link).toHaveAttribute("href", "/");
  expect(filled()).toBe(false);
  fireEvent.click(link);
  expect(filled()).toBe(true);

  nav.pathname = "/";
  rerender(<PanelSwitchLink to="review" />);
  // Bağlantı hemen yeni hedefe geçer, görünen yazı dolguyla birlikte değişir.
  expect(link).toHaveAttribute("href", "/review");
  expect(filled()).toBe(true);
  expect(link).toHaveTextContent("Marketplace'i keşfet");
  act(() => vi.advanceTimersByTime(240));
  expect(filled()).toBe(false);
  expect(link).toHaveTextContent("İnceleme paneline dön");

  nav.pathname = "/review";
  rerender(<PanelSwitchLink to="showcase" />);
  expect(filled()).toBe(false);
});

it("sayfa geç gelirse dolgu bekler", () => {
  const { rerender } = render(<PanelSwitchLink to="showcase" />);
  fireEvent.click(screen.getByRole("link"));
  act(() => vi.advanceTimersByTime(2000));
  expect(filled()).toBe(true);
  nav.pathname = "/";
  rerender(<PanelSwitchLink to="review" />);
  expect(filled()).toBe(false);
});

it("yeni sekmede açılırken dolmaz", () => {
  render(<PanelSwitchLink to="showcase" />);
  fireEvent.click(screen.getByRole("link"), { ctrlKey: true });
  expect(filled()).toBe(false);
});
