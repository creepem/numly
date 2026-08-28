import { afterEach, describe, expect, it } from "vitest";
import numly, { format, unformat } from "../src/index";

afterEach(() => {
  numly.locale("en");
});

describe("basic formatting", () => {
  it("thousands separators", () => {
    expect(numly(1000).format("0,0")).toBe("1,000");
    expect(numly(1234567).format("0,0")).toBe("1,234,567");
    expect(numly(5).format("0,0")).toBe("5");
    expect(numly(-1000).format("0,0")).toBe("-1,000");
  });

  it("fixed decimals", () => {
    expect(numly(1234.567).format("0,0.00")).toBe("1,234.57");
    expect(numly(1000).format("0.0")).toBe("1000.0");
    expect(numly(1.005).format("0.00")).toBe("1.01");
  });

  it("optional decimals", () => {
    expect(numly(2.5).format("0.0[00]")).toBe("2.5");
    expect(numly(2.567).format("0.0[00]")).toBe("2.567");
    expect(numly(2.5678).format("0.0[00]")).toBe("2.568");
    expect(numly(1000.5).format("0,0[.]00")).toBe("1,000.5");
    expect(numly(1000).format("0,0[.]00")).toBe("1,000");
  });

  it("leading zero padding", () => {
    expect(numly(5).format("000")).toBe("005");
    expect(numly(123).format("00")).toBe("123");
  });

  it("forced plus and parentheses", () => {
    expect(numly(5).format("+0")).toBe("+5");
    expect(numly(-5).format("+0")).toBe("-5");
    expect(numly(-1000).format("(0,0)")).toBe("(1,000)");
    expect(numly(1000).format("(0,0)")).toBe("1,000");
  });

  it("default pattern", () => {
    expect(numly(1234.5).format()).toBe("1,235");
  });
});

describe("percentages", () => {
  it("multiplies by 100", () => {
    expect(numly(0.976).format("0.0%")).toBe("97.6%");
    expect(numly(1).format("0%")).toBe("100%");
    expect(numly(0.5).format("0 %")).toBe("50 %");
  });
});

describe("abbreviations", () => {
  it("abbreviates thousands/millions/billions/trillions", () => {
    expect(numly(1234567).format("0.0a")).toBe("1.2m");
    expect(numly(1500).format("0a")).toBe("2k");
    expect(numly(1500).format("0.0a")).toBe("1.5k");
    expect(numly(1.5e9).format("0.0a")).toBe("1.5b");
    expect(numly(2.5e12).format("0.0a")).toBe("2.5t");
    expect(numly(-1500).format("0.0a")).toBe("-1.5k");
    expect(numly(999).format("0a")).toBe("999");
    expect(numly(1234567).format("0.0 a")).toBe("1.2 m");
  });
});

describe("currency", () => {
  it("prefix symbol", () => {
    expect(numly(1000).format("$0,0.00")).toBe("$1,000.00");
    expect(numly(-1000).format("$0,0")).toBe("-$1,000");
    expect(numly(-1000).format("($0,0)")).toBe("($1,000)");
    expect(numly(1000).format("$ 0,0")).toBe("$ 1,000");
  });

  it("suffix symbol", () => {
    expect(numly(1000).format("0,0 $")).toBe("1,000 $");
  });
});

describe("bytes", () => {
  it("decimal bytes", () => {
    expect(numly(0).format("0b")).toBe("0B");
    expect(numly(1024).format("0b")).toBe("1KB");
    expect(numly(2000000).format("0.0b")).toBe("2.0MB");
  });

  it("binary bytes", () => {
    expect(numly(1024).format("0 ib")).toBe("1 KiB");
    expect(numly(1048576).format("0.0ib")).toBe("1.0MiB");
  });
});

describe("ordinals", () => {
  it("English ordinals", () => {
    expect(numly(1).format("0o")).toBe("1st");
    expect(numly(2).format("0o")).toBe("2nd");
    expect(numly(3).format("0o")).toBe("3rd");
    expect(numly(4).format("0o")).toBe("4th");
    expect(numly(11).format("0o")).toBe("11th");
    expect(numly(13).format("0o")).toBe("13th");
    expect(numly(22).format("0o")).toBe("22nd");
    expect(numly(101).format("0,0o")).toBe("101st");
  });
});

describe("time and exponential", () => {
  it("formats seconds as durations", () => {
    expect(numly(63846).format("00:00:00")).toBe("17:44:06");
    expect(numly(90).format("00:00:00")).toBe("00:01:30");
  });

  it("exponential notation", () => {
    expect(numly(1234).format("0.0e+0")).toBe("1.2e+3");
    expect(numly(0.00123).format("0.00e+0")).toBe("1.23e-3");
  });
});

describe("unformat", () => {
  it("parses formatted strings", () => {
    expect(numly("1,000.50").value()).toBe(1000.5);
    expect(numly("-1,000").value()).toBe(-1000);
    expect(numly("($1.23)").value()).toBe(-1.23);
    expect(numly("$1,000.00").value()).toBe(1000);
    expect(numly("1.2m").value()).toBe(1200000);
    expect(numly("2k").value()).toBe(2000);
    expect(numly("97.6%").value()).toBeCloseTo(0.976, 10);
    expect(numly("17:44:06").value()).toBe(63846);
    expect(numly("1st").value()).toBe(1);
    expect(numly("2 KiB").value()).toBe(2048);
    expect(numly("1KB").value()).toBe(1000);
  });

  it("handles junk gracefully", () => {
    expect(numly("abc").value()).toBe(0);
    expect(numly("").value()).toBe(0);
    expect(numly(null).value()).toBe(0);
    expect(numly(undefined).value()).toBe(0);
  });
});

describe("arithmetic (float-safe)", () => {
  it("add / subtract avoid float artifacts", () => {
    expect(numly(0.1).add(0.2).value()).toBe(0.3);
    expect(numly(0.3).subtract(0.1).value()).toBe(0.2);
    expect(numly(1000).add("1,500").value()).toBe(2500);
  });

  it("multiply / divide / difference", () => {
    expect(numly(0.1).multiply(0.2).value()).toBe(0.02);
    expect(numly(10).divide(4).value()).toBe(2.5);
    expect(numly(5).difference(8)).toBe(3);
  });

  it("clone and set", () => {
    const a = numly(100);
    const b = a.clone().add(1);
    expect(a.value()).toBe(100);
    expect(b.value()).toBe(101);
    expect(a.set("2k").value()).toBe(2000);
  });
});

describe("locales", () => {
  it("switches to Korean", () => {
    numly.locale("ko");
    expect(numly.locale()).toBe("ko");
    expect(numly(1000).format("$0,0")).toBe("₩1,000");
    expect(numly(1500).format("0.0a")).toBe("1.5천");
    expect(numly(3).format("0o")).toBe("3번째");
    expect(numly("₩1,000").value()).toBe(1000);
  });

  it("supports custom locales", () => {
    numly.register("test", {
      delimiters: { thousands: ".", decimal: "," },
      abbreviations: { thousand: "k", million: "M", billion: "G", trillion: "T" },
      ordinal: () => ".",
      currency: { symbol: "€" },
    });
    numly.locale("test");
    expect(numly(1234.5).format("0,0.00")).toBe("1.234,50");
    expect(numly("1.234,50").value()).toBe(1234.5);
  });

  it("throws on unknown locale", () => {
    expect(() => numly.locale("nope")).toThrow(/unknown locale/);
  });
});

describe("functional API and rounding", () => {
  it("exposes format/unformat directly", () => {
    expect(format(1000, "0,0")).toBe("1,000");
    expect(unformat("1,000")).toBe(1000);
  });

  it("supports custom rounding functions", () => {
    expect(numly(1.7).format("0", Math.floor)).toBe("1");
    expect(numly(1.2).format("0", Math.ceil)).toBe("2");
  });

  it("valueOf enables numeric coercion", () => {
    expect(Number(numly(42)) + 1).toBe(43);
  });
});
