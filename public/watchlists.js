// The example symbols shown on the home page. Edit this file to change them.
// Each symbol is [ticker, company name]. Use a bare ticker for US shares (AAPL)
// and EXCHANGE:TICKER for other markets (ASX:BHP). These are starting points for
// research, not recommendations. Company size changes over time, so check that
// each name still fits its group before you publish.
window.TC_LISTS = {
  tiers: [
    {
      id: "small",
      name: "Small",
      dots: 1,
      tagline: "Usually smaller companies and lower-priced shares.",
      expect: [
        "Prices can move a lot in a single day.",
        "Fewer people may trade them, so getting out can cost more.",
        "One piece of news can change the whole story.",
      ],
      symbols: [
        ["SOFI", "SoFi Technologies"],
        ["HIMS", "Hims & Hers Health"],
        ["RKLB", "Rocket Lab"],
        ["JOBY", "Joby Aviation"],
        ["PLUG", "Plug Power"],
        ["OPEN", "Opendoor"],
      ],
    },
    {
      id: "medium",
      name: "Medium",
      dots: 2,
      tagline: "Usually mid-sized companies.",
      expect: [
        "Often easier to buy and sell than small companies.",
        "Can still jump or drop sharply around earnings reports.",
        "Often more public information to read than for small companies.",
      ],
      symbols: [
        ["DDOG", "Datadog"],
        ["ETSY", "Etsy"],
        ["ROKU", "Roku"],
        ["CHWY", "Chewy"],
        ["ZS", "Zscaler"],
        ["TTD", "The Trade Desk"],
      ],
    },
    {
      id: "large",
      name: "Large",
      dots: 3,
      tagline: "Usually large, widely held companies.",
      expect: [
        "Often easy to buy and sell, though prices still move.",
        "Usually move less day to day, but can still fall hard.",
        "Widely covered, so there is plenty to read.",
      ],
      symbols: [
        ["AAPL", "Apple"],
        ["MSFT", "Microsoft"],
        ["NVDA", "NVIDIA"],
        ["JPM", "JPMorgan Chase"],
        ["ASX:BHP", "BHP Group"],
        ["ASX:CBA", "Commonwealth Bank"],
      ],
    },
  ],
};
