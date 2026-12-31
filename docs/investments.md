# Investments guide

The Investments page (`/life/investments`) shows what you own, what you watch, and what it is worth now. The Chart page beside it has live candles from 15 minutes to a month. Both are for looking: they never connect to a broker or an exchange account, and nothing here can place a trade.

There is no form for adding a position. You tell your AI coding agent (Claude Code, Codex, Cursor or similar), opened in your copy of the code, and it writes the change to your database.

> I bought 10 shares of Example Corp (EXMP) on Robinhood at $25 each, on March 3. Add it to My Life, following docs/investments.md.

## What it covers

- Three accounts: Robinhood (stocks), Coinbase and Bybit (crypto). Another broker needs a code change: the `account` check on `public.holdings`, and `ACCOUNTS` and `totals()` in the Investments code.
- Stocks, coins, cash balances, and long futures positions on Bybit.
- Prices from Yahoo Finance, with CoinGecko for crypto highs. Free, no key, and unofficial: a price can be late or missing, and the page says how old it is.

## For the agent

Run SQL with `psql "$SUPABASE_DB_URL" -v ON_ERROR_STOP=1`. Read the row first, make the change, read it back, and show the owner the before and after. Ask if a price, amount or account is unclear. Never write real holdings into a file in the repository.

**The owner's id**, needed below:

```sql
select u.id from auth.users u join public.life_settings s on lower(u.email) = s.owner_email;
```

**1. Add the name**, once for each stock or coin held or watched:

```sql
insert into public.market_assets (owner_id, symbol, name, kind, yahoo_symbol, coingecko_id, watch_list, sort_order)
values ('<owner id>', 'EXMP', 'Example Corp', 'stock', 'EXMP', null, 'watch', 10);
```

- `kind`: `stock`, `crypto` or `cash` (a stablecoin or dollar balance, always worth 1; it needs no `yahoo_symbol`).
- `yahoo_symbol`: the ticker on finance.yahoo.com. Coins look like `BTC-USD`; some have a number, so check it.
- `coingecko_id`: coins only, from the coin's page on coingecko.com, e.g. `bitcoin`.
- `watch_list`: `watch` for the main list, `security` for the second list, or null for held but not watched.
- `currency`: `USD` unless the stock trades in another. Totals add up in US dollars, so hold only names priced in USD.

**2. Change a holding** only through `holding_change()`. It updates the position and writes its history together. Do not insert into `holdings` directly.

```sql
-- open a position
select * from public.holding_change('<owner id>', 'exmp', 'open',
  '{"symbol":"EXMP","account":"robinhood","kind":"stock","quantity":10,"entry_price":25,"cost":250}', p_on => '2026-03-03');
-- buy more, or sell some (price is per share)
select * from public.holding_change('<owner id>', 'exmp', 'buy', p_quantity => 5, p_price => 30, p_on => '2026-04-01');
select * from public.holding_change('<owner id>', 'exmp', 'sell', p_quantity => 3, p_price => 32, p_on => '2026-04-20');
-- sell all of it
select * from public.holding_change('<owner id>', 'exmp', 'close', p_price => 35, p_on => '2026-05-02');
-- correct a number, or undo: put back values from holding_changes.before
select * from public.holding_change('<owner id>', 'exmp', 'update', '{"cost":251.5}');
```

- The second value is a short name you choose for the position: lowercase letters, digits and hyphens.
- `kind` is `stock`, `coin`, `cash` or `long`.
- Pass `p_on`. Without it the date is today in UTC.
- A trade does not move cash by itself. If the owner tracks a cash balance, change that too.

**3. A long on Bybit** (`kind` `long`, account `bybit`) also needs `margin`, and can carry `leverage`, `breakeven_price`, `maintenance_margin` and `stop_price`. Its candles come from the `<SYMBOL>USDT` contract. Copy the numbers from the owner's Positions tab.

- `wipeout_price` is Bybit's liquidation price. With it, set `caution_below` and `danger_below`, where `caution_below` is above `danger_below` and `danger_below` is above `wipeout_price`. Propose the two warning lines and let the owner choose. Leave all three out if Bybit shows no liquidation price.
- On cross margin the liquidation price moves with every trade and deposit, so ask for the new one each time. Changing the size of a long needs its new `margin` and `wipeout_price` in the same call.
- The margin is already part of the USDC or USDT balance. Add that balance as a `cash` holding, or the total is short.

## Phone alerts for a long

The app can send an iPhone notification when a long falls into its caution or danger zone. It needs three things:

1. Your own build of the iPhone app (`mobile/README.md`), version 1.3.0 or later, with notifications allowed.
2. A paid Vercel plan. The free plan runs scheduled jobs once a day, which is too slow to be a warning.
3. This entry in `crons` in `vercel.json`, then a push to deploy:

```json
{ "path": "/api/life/cron/prices", "schedule": "*/5 * * * *" }
```

The alert is a convenience, not protection. The prices are unofficial, the liquidation price is a copy that goes out of date, and a fast fall can beat a 5-minute check. Set a stop-loss on the exchange itself.

Without the schedule, prices still update whenever you open the page, and every 30 seconds while it is open.

## Good to know

- The chart's futures candles come straight from Bybit's public feed to your browser. Bybit does not serve every country, including the United States; where it is blocked, the chart shows Yahoo's price of the coin and says so.
- The chart is drawn by TradingView's Lightweight Charts. Its licence needs the TradingView notice and link to stay on the page.
- Ask and the MCP assistant cannot read your holdings.
- A coin with a freak price in its first hours can make every later price look like a collapse. `LAUNCH` in `src/lib/life/shared/investments-math.ts` lets you leave that spike out of its high.
- Nothing here is investment advice.
