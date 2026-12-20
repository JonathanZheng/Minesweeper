export function dailyRun(instant: Date) {
  const dailyDate = instant.toISOString().slice(0, 10);
  return { dailyDate, seed: Number(dailyDate.replaceAll("-", "")) };
}
