export type Sample = {
  tick: number;
  total: number;
  approved: number;
  volume: number;
  card: number;
  wallet: number;
};
export type Payment = {
  id: number;
  merchant: string;
  cents: number;
  approved: boolean;
  method: string;
  tick: number;
};
export type Feed = { rate: number; series: Sample[]; payments: Payment[] };
export const fmt = (n: number) => n.toLocaleString("en-US");
export const money = (n: number) =>
  "€" +
  (n / 100).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
export const time = (t: number) =>
  new Date(t * 1000).toTimeString().slice(0, 8);
