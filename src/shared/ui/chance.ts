/** Easter egg zarı: testlerde hiç düşmez, böylece metin denetimleri rastgele bozulmaz. */
export function chance(p: number): boolean {
  return process.env.NODE_ENV !== "test" && Math.random() < p;
}
