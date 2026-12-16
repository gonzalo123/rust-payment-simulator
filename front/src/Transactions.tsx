import { useState } from "react";
import {
  Orbit,
  Zap,
  Flower,
  Mountain,
  Moon,
  Triangle,
  Waves,
  ArrowUpRight,
  Search,
  CreditCard,
  Wallet,
  Landmark,
} from "lucide-react";
import { type Payment, money, time } from "./model";
const logos: Record<string, typeof Orbit> = {
  Orbit,
  Bolt: Zap,
  Bloom: Flower,
  Peak: Mountain,
  Lunar: Moon,
  Arc: Triangle,
  Wave: Waves,
};
export function Transactions({
  payments,
  all,
  expand,
}: {
  payments: Payment[];
  all: boolean;
  expand: () => void;
}) {
  const [query, search] = useState("");
  const rows = all
    ? payments.filter((p) =>
        (
          p.merchant +
          " " +
          p.id +
          " " +
          p.method +
          " " +
          (p.approved ? "Approved" : "Declined")
        )
          .toLowerCase()
          .includes(query.toLowerCase()),
      )
    : payments.slice(0, 6);
  return (
    <article className="tablebox">
      <div className="flex items-center justify-between flex-wrap gap-3 p-5">
        <h2>{all ? "Latest 50 payments" : "Recent transactions"}</h2>
        {all ? (
          <label className="control">
            <Search size={16} />
            <input
              aria-label="Search payments"
              placeholder="Search payments"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        ) : (
          <button
            className="flex items-center gap-1 text-indigo-600 font-semibold"
            onClick={expand}
          >
            View all <ArrowUpRight size={16} />
          </button>
        )}
      </div>
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "Merchant",
                "Transaction ID",
                "Method",
                "Status",
                "Time",
                "Amount",
              ].map((k) => (
                <th key={k}>{k}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const name = p.merchant.split(" ")[0],
                Logo = logos[name] ?? Orbit,
                Method =
                  p.method === "Card"
                    ? CreditCard
                    : p.method === "Wallet"
                      ? Wallet
                      : Landmark;
              return (
                <tr key={p.id}>
                  <td>
                    <span className={"logo " + name}>
                      <Logo size={16} />
                    </span>
                    {p.merchant}
                  </td>
                  <td className="font-mono">
                    TX-{String(p.id).padStart(7, "0")}
                  </td>
                  <td>
                    <Method size={16} />
                    {p.method}
                  </td>
                  <td>
                    <span className={p.approved ? "good" : "bad"}>
                      <i />
                      {p.approved ? "Approved" : "Declined"}
                    </span>
                  </td>
                  <td>{time(p.tick)}</td>
                  <td>{money(p.cents)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && (
          <p className="p-6 text-center">No matching payments</p>
        )}
      </div>
    </article>
  );
}
