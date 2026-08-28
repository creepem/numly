import { Bench } from "tinybench";
import numeral from "numeral";
import numly from "../dist/index.js";

const values = Array.from({ length: 1000 }, (_, i) => (i * 997.13) % 1e7);

const bench = new Bench({ time: 500 });

bench
  .add("numeral: format 0,0.00", () => {
    for (const v of values) numeral(v).format("0,0.00");
  })
  .add("numly: format 0,0.00", () => {
    for (const v of values) numly(v).format("0,0.00");
  })
  .add("numeral: format 0.0a", () => {
    for (const v of values) numeral(v).format("0.0a");
  })
  .add("numly: format 0.0a", () => {
    for (const v of values) numly(v).format("0.0a");
  })
  .add("numeral: unformat", () => {
    numeral("1,234,567.89").value();
  })
  .add("numly: unformat", () => {
    numly("1,234,567.89").value();
  });

await bench.run();
console.table(
  bench.tasks.map(({ name, result }) => ({
    name,
    "ops/sec": Math.round(result.hz).toLocaleString(),
  })),
);
